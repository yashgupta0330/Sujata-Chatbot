import { ICRMProvider } from "../../interfaces/ICRMProvider";
import { WhatsAppService } from "../whatsapp/WhatsAppService";
import { LanguageService } from "../language/LanguageService";
import { logger } from "../../utils/logger";
import { prisma } from "../../lib/prisma";
import { findOrCreateUser } from "../user.service";

import fs from "fs";
import path from "path";
import os from "os";

// State Interfaces
interface UserState {
  step: string;
  contactId?: string;
  category?: string;
  productId?: string;
  productName?: string;
  lastInteraction?: number;
  timeoutSent?: boolean;
}

// File-based state store in temp dir to prevent Next.js Fast Refresh loops
const STATE_FILE = path.join(os.tmpdir(), "whatsapp_poc_userStates.json");

const globalForStates = global as unknown as { userStates?: Record<string, UserState> };

function loadStates(): Record<string, UserState> {
  if (globalForStates.userStates) {
    return globalForStates.userStates;
  }
  let states: Record<string, UserState> = {};
  try {
    if (fs.existsSync(STATE_FILE)) {
      const data = fs.readFileSync(STATE_FILE, "utf-8");
      if (data.trim()) {
        states = JSON.parse(data);
      }
    }
  } catch (error) {
    logger.error("Error reading state file", error);
  }
  globalForStates.userStates = states;
  return states;
}

function saveStates(states: Record<string, UserState>) {
  globalForStates.userStates = states;
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(states, null, 2));
  } catch (error) {
    logger.error("Error writing state file", error);
  }
}

export const userStates = {
  get: (sender: string): UserState | undefined => {
    const states = loadStates();
    return states[sender];
  },
  set: (sender: string, state: UserState) => {
    const states = loadStates();
    const existing = states[sender] || {};

    if (!state.contactId && existing.contactId) {
      state.contactId = existing.contactId;
    }
    state.lastInteraction = state.lastInteraction ?? Date.now();
    state.timeoutSent = state.timeoutSent ?? false;

    states[sender] = state;
    saveStates(states);
  },
};

// Active timeouts for pushing 120s messages
const activeTimeouts: Record<string, NodeJS.Timeout> = {};

export interface IncomingData {
  senderPhoneNumber: string;
  senderName: string;
  messageText?: string | null;
  buttonReplyId?: string | null;
  buttonReplyTitle?: string | null;
  listReplyId?: string | null;
  listReplyTitle?: string | null;
  listReplyDescription?: string | null;
  messageType: string;
}

export class ConversationService {
  constructor(
    private readonly crmProvider: ICRMProvider,
    private readonly whatsappService: WhatsAppService,
    private readonly languageService: LanguageService,
  ) {}

  // --- Translation Helpers ---
  private async sendTranslatedText(sender: string, text: string, lang: string) {
    const translated = await this.languageService.translate(text, lang, "text");
    await this.logMessageToDb(sender, "bot", text);
    await this.logToCRM(sender, "bot", text);
    return this.whatsappService.sendTextMessage(sender, translated);
  }

  private async sendTranslatedInteractiveButtons(
    sender: string,
    text: string,
    buttons: { id: string; title: string }[],
    lang: string,
  ) {
    const translatedText = await this.languageService.translate(
      text,
      lang,
      "text",
    );
    const translatedButtons = await Promise.all(
      buttons.map(async (b) => ({
        id: b.id,
        title: await this.languageService.translate(b.title, lang, "button"),
      })),
    );
    await this.logMessageToDb(sender, "bot", text);
    await this.logToCRM(sender, "bot", text);
    return this.whatsappService.sendInteractiveButtons(
      sender,
      translatedText,
      translatedButtons,
    );
  }

  private async sendTranslatedInteractiveList(
    sender: string,
    bodyText: string,
    buttonText: string,
    sections: {
      title: string;
      rows: { id: string; title: string; description?: string }[];
    }[],
    lang: string,
  ) {
    const translatedBody = await this.languageService.translate(
      bodyText,
      lang,
      "text",
    );
    const translatedButtonText = await this.languageService.translate(
      buttonText,
      lang,
      "button",
    );

    const translatedSections = await Promise.all(
      sections.map(async (section) => ({
        title: await this.languageService.translate(
          section.title,
          lang,
          "list",
        ),
        rows: await Promise.all(
          section.rows.map(async (row) => ({
            id: row.id,
            title: await this.languageService.translate(
              row.title,
              lang,
              "list",
            ),
            description: row.description
              ? await this.languageService.translate(
                  row.description,
                  lang,
                  "text",
                )
              : undefined,
          })),
        ),
      })),
    );

    await this.logMessageToDb(sender, "bot", bodyText);
    await this.logToCRM(sender, "bot", bodyText);
    return this.whatsappService.sendInteractiveList(
      sender,
      translatedBody,
      translatedButtonText,
      translatedSections,
    );
  }

  private async sendSessionTimeoutMessage(sender: string, contactId?: string) {
    userStates.set(sender, { step: "IDLE", contactId, timeoutSent: true });
    const timeoutMsg =
      "Your session has been timed out!\n\nPlease type Hi to start the conversation 👋🏻";
    await this.logMessageToDb(sender, "bot", timeoutMsg);
    await this.logToCRM(sender, "bot", timeoutMsg);
    await this.whatsappService.sendTextMessage(sender, timeoutMsg);
  }

  private scheduleSessionTimeout(
    sender: string,
    expectedLastInteraction: number,
  ) {
    const SESSION_TIMEOUT_MS = 120000;

    if (activeTimeouts[sender]) {
      clearTimeout(activeTimeouts[sender]);
      delete activeTimeouts[sender];
    }

    activeTimeouts[sender] = setTimeout(async () => {
      try {
        const currentState = userStates.get(sender);

        if (
          currentState?.lastInteraction === expectedLastInteraction &&
          !currentState.timeoutSent &&
          Date.now() - currentState.lastInteraction >= SESSION_TIMEOUT_MS - 2000
        ) {
          await this.sendSessionTimeoutMessage(sender, currentState.contactId);
        }
      } catch (e) {
        logger.error("Error in active session timeout", e);
      } finally {
        delete activeTimeouts[sender];
      }
    }, SESSION_TIMEOUT_MS);
  }
  // ---------------------------

  public async handleIncomingMessage(incomingData: IncomingData) {
    const sender = incomingData.senderPhoneNumber;
    const senderName = incomingData.senderName;
    const text = incomingData.messageText?.trim();
    const buttonReplyId = incomingData.buttonReplyId;
    const listReplyId = incomingData.listReplyId;
    const listReplyTitle = incomingData.listReplyTitle;
    const messageType = incomingData.messageType;

    let userContent =
      text || listReplyTitle || buttonReplyId || messageType || "Unknown";

    const currentLang = this.languageService.hasLanguage(sender)
      ? this.languageService.getLanguage(sender)
      : "en";

    // Translate user text or list title back to English for DB logging
    if (currentLang !== "en" && (text || listReplyTitle)) {
      const textToTranslate = text || listReplyTitle || "";
      const englishContent = await this.languageService.translateToEnglish(
        textToTranslate,
        currentLang
      );
      userContent = englishContent;
    }

    await this.logMessageToDb(sender, "user", userContent, senderName);

    try {
      await this.logToCRM(sender, "user", userContent);
    } catch (crmError) {
      logger.error("Failed to save user message to CRM", crmError);
    }

    let state = userStates.get(sender) || { step: "IDLE" };
    logger.info(`Handling message from ${sender}`, { state, messageType });

    const now = Date.now();
    const SESSION_TIMEOUT_MS = 120000; // 120 seconds

    if (
      state.lastInteraction &&
      now - state.lastInteraction > SESSION_TIMEOUT_MS
    ) {
      state = {
        step: "IDLE",
        contactId: state.contactId,
        lastInteraction: now,
      };
      userStates.set(sender, state);

      const incomingText = text?.toLowerCase().trim();
      if (incomingText !== "hi" && incomingText !== "hello") {
        const timeoutMsg =
          "Your session has been timed out!\n\nPlease type Hi to start the conversation 👋🏻";
        await this.logMessageToDb(sender, "bot", timeoutMsg);
        await this.logToCRM(sender, "bot", timeoutMsg);
        userStates.set(sender, {
          step: "IDLE",
          contactId: state.contactId,
          lastInteraction: now,
          timeoutSent: true,
        });
        return this.whatsappService.sendTextMessage(sender, timeoutMsg);
      }
    }

    userStates.set(sender, {
      ...state,
      lastInteraction: now,
      timeoutSent: false,
    });
    state = userStates.get(sender) || { step: "IDLE" };
    this.scheduleSessionTimeout(sender, state.lastInteraction!);

    try {
      // Handle Language Selection Reply
      if (messageType === "interactive" && listReplyId?.startsWith("LANG_")) {
        const selectedLang = listReplyId.replace("LANG_", "");
        this.languageService.saveLanguage(sender, selectedLang);

        const contact = await this.crmProvider.searchContactByPhone(sender);
        if (contact) {
          state.contactId = contact.id;
          await this.sendMainMenu(sender, contact.firstName, selectedLang);
          userStates.set(sender, { ...state, step: "MAIN_MENU" });
        } else {
          await this.sendTranslatedText(
            sender,
            "Hello! We couldn't find your number in our system. Please reply with your First Name to register.",
            selectedLang,
          );
          userStates.set(sender, { step: "ONBOARDING_NAME" });
        }
        return;
      }

      // Check for "Language" or "Change Language" command
      if (
        messageType === "text" &&
        (text?.toLowerCase() === "language" ||
          text?.toLowerCase() === "change language" ||
          text?.toLowerCase() === "l")
      ) {
        this.languageService.changeLanguage(sender);
      }

      // Intercept if no language selected
      if (!this.languageService.hasLanguage(sender)) {
        await this.sendLanguageSelector(sender, senderName);
        return;
      }

      const userLang = this.languageService.getLanguage(sender);

      // 1. Global Interruption: Go Back
      if (messageType === "text" && text === "0") {
        state = { step: "IDLE" };
        userStates.set(sender, state);
      }

      // 2. Stateless Interactive Routing (Bypass IDLE check if button clicked)
      if (messageType === "interactive") {
        if (buttonReplyId === "SERVICE_REQUEST") {
          await this.sendProductsList(sender, "", userLang);
          userStates.set(sender, {
            ...state,
            step: "WAITING_FOR_PRODUCT",
            category: "HubSpot",
          });
          return;
        }

        if (buttonReplyId === "TRACK_TICKET") {
          await this.sendTranslatedText(
            sender,
            "Please enter your Ticket Number to check its status:",
            userLang,
          );
          userStates.set(sender, {
            ...state,
            step: "WAITING_FOR_TICKET_NUMBER",
          });
          return;
        }

        if (buttonReplyId === "ENQUIRY") {
          await this.sendProductsList(sender, "HubSpot", userLang);
          userStates.set(sender, {
            ...state,
            step: "WAITING_FOR_ENQUIRY_PRODUCT",
            category: "HubSpot",
          });
          return;
        }

        if (listReplyId?.startsWith("CAT_")) {
          const categoryId = listReplyId.replace("CAT_", "");
          state.category = listReplyTitle || undefined;
          await this.sendTranslatedText(
            sender,
            "Enter 0 to go back to previous menu",
            userLang,
          );
          await this.sendProductsList(sender, categoryId, userLang);
          userStates.set(sender, { ...state, step: "WAITING_FOR_PRODUCT" });
          return;
        }

        if (listReplyId?.startsWith("PROD_")) {
          const productId = listReplyId.replace("PROD_", "");
          state.productId = productId;
          state.productName = listReplyTitle || undefined;

          if (state.step === "WAITING_FOR_ENQUIRY_PRODUCT") {
            const productDetails =
              await this.crmProvider.getProductDetails(productId);

            let pText = `📦 *${productDetails?.name || state.productName || "Product"}*\n\n`;
            pText += `*Description:* ${productDetails?.description || "N/A"}\n`;
            pText += `*Price:* $${productDetails?.price?.toString() || "0"}\n\n`;
            pText += `Type 0 to go back to the main menu.`;

            await this.sendTranslatedText(sender, pText, userLang);
            userStates.set(sender, { ...state, step: "IDLE" });
            return;
          } else {
            const dText = `Please describe the issue you are facing with your ${listReplyTitle || "Product"} in detail.`;
            await this.sendTranslatedText(sender, dText, userLang);
            userStates.set(sender, {
              ...state,
              step: "WAITING_FOR_DESCRIPTION",
            });
            return;
          }
        }
      }

      // 3. Initial Routing & Contact Lookup
      if (state.step === "IDLE" || !state.contactId) {
        const contact = await this.crmProvider.searchContactByPhone(sender);

        if (!contact) {
          if (state.step !== "ONBOARDING_NAME") {
            await this.sendTranslatedText(
              sender,
              "Hello! We couldn't find your number in our system. Please reply with your First Name to register.",
              userLang,
            );
            userStates.set(sender, { step: "ONBOARDING_NAME" });
            return;
          }
        } else {
          state.contactId = contact.id;
          if (state.step === "IDLE") {
            await this.sendMainMenu(sender, contact.firstName, userLang);
            userStates.set(sender, { ...state, step: "MAIN_MENU" });
            return;
          }
        }
      }

      // 4. State Machine processing (Text inputs)
      if (state.step === "ONBOARDING_NAME" && messageType === "text") {
        const newContact = await this.crmProvider.createContact(text!, sender);
        state.contactId = newContact.id;

        await this.sendTranslatedText(
          sender,
          `Thank you, ${newContact.firstName}. Your profile has been created.`,
          userLang,
        );

        await this.sendMainMenu(sender, newContact.firstName, userLang);
        userStates.set(sender, { ...state, step: "MAIN_MENU" });
        return;
      }

      if (state.step === "WAITING_FOR_DESCRIPTION" && messageType === "text") {
        await this.sendTranslatedText(
          sender,
          "Creating your service request. Please wait...",
          userLang,
        );

        try {
          const ticket = await this.crmProvider.createTicket({
            contactId: state.contactId!,
            category: state.category!,
            productId: state.productId!,
            productName: state.productName!,
            issueDescription: userContent as string,
          });

          const replyText = `✅ Your service request has been created successfully.\n\nTicket Number: #${ticket.id}\n\nOur support team will contact you shortly.`;
          await this.sendTranslatedText(sender, replyText, userLang);
          userStates.set(sender, { step: "IDLE", contactId: state.contactId });
        } catch (error) {
          await this.sendTranslatedText(
            sender,
            "Sorry, our system is temporarily unavailable. Please try again later.",
            userLang,
          );
          userStates.set(sender, { step: "IDLE", contactId: state.contactId });
        }
        return;
      }

      if (
        state.step === "WAITING_FOR_TICKET_NUMBER" &&
        messageType === "text"
      ) {
        await this.sendTranslatedText(
          sender,
          "Checking ticket status. Please wait...",
          userLang,
        );
        const ticket = await this.crmProvider.getTicketStatus(text!);

        if (ticket) {
          const sText = `🎫 *Ticket Details*\n\n*ID:* #${ticket.id}\n*Subject:* ${ticket.subject || "N/A"}\n*Status:* ${ticket.status}\n\nType 0 to go back to the main menu.`;
          await this.sendTranslatedText(sender, sText, userLang);
        } else {
          await this.sendTranslatedText(
            sender,
            "Sorry, we couldn't find a ticket with that number. Please check the number and try again, or type 0 to go to the main menu.",
            userLang,
          );
        }
        return;
      }

      if (state.step === "WAITING_FOR_ENQUIRY" && messageType === "text") {
        await this.sendTranslatedText(
          sender,
          "Submitting your enquiry. Please wait...",
          userLang,
        );

        try {
          const ticket = await this.crmProvider.createTicket({
            contactId: state.contactId!,
            category: "Enquiry",
            productId: "General",
            productName: "General Enquiry",
            issueDescription: userContent as string,
          });

          const replyText = `✅ Your enquiry has been received successfully.\n\nTicket Number: #${ticket.id}\n\nOur support team will review it and contact you shortly.`;
          await this.sendTranslatedText(sender, replyText, userLang);
          userStates.set(sender, { step: "IDLE", contactId: state.contactId });
        } catch (error) {
          await this.sendTranslatedText(
            sender,
            "Sorry, our system is temporarily unavailable. Please try again later.",
            userLang,
          );
          userStates.set(sender, { step: "IDLE", contactId: state.contactId });
        }
        return;
      }

      // Fallback
      if (state.contactId) {
        await this.sendMainMenu(sender, senderName, userLang);
        userStates.set(sender, { ...state, step: "MAIN_MENU" });
      } else {
        await this.sendTranslatedText(
          sender,
          "Sorry, I didn't understand that.",
          userLang,
        );
      }
    } catch (error) {
      logger.error("Error in handleIncomingMessage", error);
      const userLang = this.languageService.hasLanguage(sender)
        ? this.languageService.getLanguage(sender)
        : "en";
      await this.sendTranslatedText(
        sender,
        "Sorry, our system is temporarily unavailable. Please try again later.",
        userLang,
      );
    }
  }

  private async sendLanguageSelector(sender: string, name: string) {
    const text = `Hi ${name} 👋\nI can chat in multiple languages.\nPlease select your preferred language.`;
    const buttonText = "Choose";

    await this.logMessageToDb(sender, "bot", text);
    await this.logToCRM(sender, "bot", text);

    // We intentionally DO NOT translate the language selector itself,
    // because the user hasn't selected a language yet!
    const rows = [
      { id: "LANG_en", title: "🇬🇧 English" },
      { id: "LANG_hi", title: "🇮🇳 हिन्दी" },
      { id: "LANG_gu", title: "🇮🇳 ગુજરાતી" },
      { id: "LANG_mr", title: "🇮🇳 मराठी" },
    ];

    await this.whatsappService.sendInteractiveList(sender, text, buttonText, [
      { title: "Select Language", rows },
    ]);
  }

  private async sendMainMenu(sender: string, name: string, lang: string) {
    const text = `Dear Customer, Welcome to Sujata Customer Care. Kindly choose the option from the given menu that you would like assistance with\n\nType "L" to change language`;
    const buttons = [
      { id: "SERVICE_REQUEST", title: "Service Request" },
      { id: "TRACK_TICKET", title: "Track Ticket" },
      { id: "ENQUIRY", title: "Enquiry" },
    ];
    await this.sendTranslatedInteractiveButtons(sender, text, buttons, lang);
  }

  private async sendCategoriesList(sender: string, lang: string) {
    const categories = await this.crmProvider.getServiceCategories();
    const rows = categories.slice(0, 10).map((cat) => ({
      id: `CAT_${cat.id}`,
      title: cat.name.substring(0, 24),
    }));

    await this.sendTranslatedInteractiveList(
      sender,
      "Please select a service category",
      "Categories",
      [{ title: "Categories", rows }],
      lang,
    );
  }

  private async sendProductsList(
    sender: string,
    categoryId: string,
    lang: string,
  ) {
    const products = await this.crmProvider.getProducts(categoryId);

    if (products.length === 0) {
      await this.sendTranslatedText(
        sender,
        "No products found in this category.",
        lang,
      );
      return;
    }

    const rows = products.slice(0, 10).map((prod) => ({
      id: `PROD_${prod.id}`,
      title: prod.name.substring(0, 24),
    }));

    await this.sendTranslatedInteractiveList(
      sender,
      "Please select the product",
      "Products",
      [{ title: "Products", rows }],
      lang,
    );
  }

  private async logToCRM(sender: string, role: "user" | "bot", text: string) {
    if (!this.crmProvider.logMessage) return;
    try {
      let contactId = userStates.get(sender)?.contactId;
      if (!contactId) {
        const contact = await this.crmProvider.searchContactByPhone(sender);
        if (contact) contactId = contact.id;
      }
      if (contactId) {
        await this.crmProvider.logMessage(contactId, role, text);
      }
    } catch (e) {
      logger.error("Failed to log to CRM", e);
    }
  }

  private async logMessageToDb(
    sender: string,
    role: "user" | "bot",
    content: string,
    senderName?: string,
  ) {
    try {
      const user = await findOrCreateUser(sender, senderName);

      let conversation = await prisma.conversation.findFirst({
        where: { userId: user.id, status: "active" },
      });

      const istDate = new Date(Date.now() + 5.5 * 60 * 60 * 1000);

      if (!conversation) {
        conversation = await prisma.conversation.create({
          data: { 
            userId: user.id, 
            status: "active", 
            language: "en",
            createdAt: istDate,
            startedAt: istDate,
            lastMessageAt: istDate,
          },
        });
      }

      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          senderType: role,
          content: content,
          createdAt: istDate,
        },
      });
    } catch (error) {
      logger.error("Failed to log message to DB", error);
    }
  }

  public async checkTimeouts() {
    console.log("[CRON] checkTimeouts started. Reading states from disk...");
    const states = loadStates();
    const now = Date.now();
    const SESSION_TIMEOUT_MS = 120000;

    console.log(`[CRON] Total users in state: ${Object.keys(states).length}`);

    for (const sender in states) {
      const state = states[sender];
      console.log(
        `[CRON] Checking user ${sender} | Step: ${state.step} | lastInteraction: ${state.lastInteraction}`,
      );

      if (!state.lastInteraction) {
        console.log(
          `[CRON] User ${sender} has no lastInteraction timestamp. Skipping.`,
        );
        continue;
      }

      const diff = now - state.lastInteraction;
      console.log(`[CRON] User ${sender} diff: ${diff}ms (needs >= 120000ms)`);

      if (state.timeoutSent) {
        console.log(
          `[CRON] User ${sender} already received timeout message. Skipping.`,
        );
        continue;
      }

      if (diff >= SESSION_TIMEOUT_MS - 2000) {
        // If they are already IDLE, they might be waiting at Language Selector.
        // Or they might have been reset.
        if (state.step === "IDLE") {
          console.log(
            `[CRON] User ${sender} is already IDLE but timed out. Sending timeout message anyway so they know to type Hi.`,
          );
        }

        console.log(`[CRON] FIRING TIMEOUT FOR ${sender}!`);
        try {
          userStates.set(sender, {
            step: "IDLE",
            contactId: state.contactId,
            lastInteraction: now,
            timeoutSent: true,
          });
          const timeoutMsg =
            "Your session has been timed out!\n\nPlease type Hi to start the conversation 👋🏻";
          await this.logMessageToDb(sender, "bot", timeoutMsg);
          await this.logToCRM(sender, "bot", timeoutMsg);
          await this.whatsappService.sendTextMessage(sender, timeoutMsg);
          logger.info(`Processed CRON timeout for ${sender}`);
          console.log(`[CRON] Successfully sent timeout to ${sender}`);
        } catch (e) {
          logger.error(`Error in CRON session timeout for ${sender}`, e);
          console.error(`[CRON] Failed to send timeout to ${sender}`, e);
        }
      } else {
        console.log(`[CRON] User ${sender} has not timed out yet.`);
      }
    }
    console.log("[CRON] checkTimeouts finished.");
  }
}
