import { ICRMProvider } from "../../interfaces/ICRMProvider";
import { WhatsAppService } from "../whatsapp/WhatsAppService";
import { LanguageService } from "../language/LanguageService";
import { logger } from "../../utils/logger";
import { prisma } from "../../lib/prisma";
import { findOrCreateUser } from "../user.service";


// State Interfaces
interface UserState {
  step: string;
  contactId?: string;
  targetPhoneNumber?: string;
  firstName?: string;
  email?: string;
  address?: string;
  pincode?: string;
  brand?: string;
  category?: string;
  issue?: string;
  productId?: string;
  productName?: string;
  lastInteraction?: number;
  timeoutSent?: boolean;
}

import { redis } from "../../lib/redis";
import { qstash } from "../../lib/qstash";

export const userStates = {
  get: async (sender: string): Promise<UserState | undefined> => {
    try {
      const state = await redis.get<UserState>(`state:${sender}`);
      return state || undefined;
    } catch (e) {
      logger.error("Redis error in userStates.get", e);
      return undefined;
    }
  },
  set: async (sender: string, state: UserState) => {
    try {
      const existing = await await userStates.get(sender) || {};
      if (!state.contactId && (existing as Partial<UserState>).contactId) {
        state.contactId = (existing as Partial<UserState>).contactId;
      }
      state.lastInteraction = state.lastInteraction ?? Date.now();
      state.timeoutSent = state.timeoutSent ?? false;
      await redis.set(`state:${sender}`, state);
    } catch (e) {
      logger.error("Redis error in userStates.set", e);
    }
  },
};


export interface IncomingData {
  messageId?: string;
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
    const [sendResult] = await Promise.allSettled([
      this.whatsappService.sendTextMessage(sender, translated),
      this.logMessageToDb(sender, "bot", text),
      this.logToCRM(sender, "bot", text)
    ]);
    if (sendResult.status === 'fulfilled') {
      return sendResult.value;
    }
    throw sendResult.reason;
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
    const [sendResult] = await Promise.allSettled([
      this.whatsappService.sendInteractiveButtons(
        sender,
        translatedText,
        translatedButtons,
      ),
      this.logMessageToDb(sender, "bot", text),
      this.logToCRM(sender, "bot", text)
    ]);
    if (sendResult.status === 'fulfilled') {
      return sendResult.value;
    }
    throw sendResult.reason;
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

    const [sendResult] = await Promise.allSettled([
      this.whatsappService.sendInteractiveList(
        sender,
        translatedBody,
        translatedButtonText,
        translatedSections,
      ),
      this.logMessageToDb(sender, "bot", bodyText),
      this.logToCRM(sender, "bot", bodyText)
    ]);

    if (sendResult.status === 'fulfilled') {
      return sendResult.value;
    }
    throw sendResult.reason;
  }

  public async sendSessionTimeoutMessage(sender: string, contactId?: string) {
    await userStates.set(sender, { step: "IDLE", contactId, timeoutSent: true });
    const timeoutMsg =
      "Your session has been timed out!\n\nPlease type Hi to start the conversation 👋🏻";
    await this.logMessageToDb(sender, "bot", timeoutMsg);
    await this.logToCRM(sender, "bot", timeoutMsg);
    await this.whatsappService.sendTextMessage(sender, timeoutMsg);
  }

  private async scheduleSessionTimeout(
    sender: string,
    expectedLastInteraction: number,
  ) {
    try {
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;
      if (!baseUrl) {
        return;
      }
      await qstash.publishJSON({
        url: `${baseUrl}/api/queue/timeout`,
        body: {
          sender,
          expectedLastInteraction
        },
        delay: "120s"
      });
    } catch (e) {
      logger.error("Error scheduling session timeout with QStash", e);
    }
  }

  private async _triggerCRMLookupAndOnboarding(
    sender: string,
    senderName: string,
    targetPhone: string,
    state: UserState,
    lang: string
  ) {
    let contact = await this.crmProvider.searchContactByPhone(targetPhone);
    let currentContactId = contact?.id;
    const firstName = contact?.firstName || senderName || "Customer";
    
    if (!contact) {
        contact = await this.crmProvider.createContact(firstName, targetPhone);
        currentContactId = contact.id;
    }

    state.contactId = currentContactId;
    if (contact) {
      state.firstName = contact.firstName || firstName;
      state.email = contact.email;
      state.address = contact.address;
      state.pincode = contact.pincode;
    } else {
      state.firstName = firstName;
    }

    if (!state.email || !state.address || !state.pincode) {
      await this.sendTranslatedText(
        sender,
        "Dear Customer,\nI am your Customer care agent 👨💻 and it seems you are contacting me for the first time.\nI will help you, but I require a few details",
        lang,
      );
      await this.sendTranslatedText(
        sender,
        "Please enter your Name",
        lang,
      );
      await userStates.set(sender, {
        ...state,
        step: "ONBOARDING_NAME",
      });
      return;
    }

    await this.sendMainMenu(sender, firstName, lang);
    await userStates.set(sender, { ...state, step: "MAIN_MENU" });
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

    const userContent =
      text || listReplyTitle || buttonReplyId || messageType || "Unknown";

    const currentLang = await this.languageService.hasLanguage(sender)
      ? await this.languageService.getLanguage(sender)
      : "en";

    // Run translation and logging concurrently so we don't delay the bot's response
    const incomingLogPromise = (async () => {
      let finalContent = userContent;
      try {
        if (currentLang !== "en" && (text || listReplyTitle)) {
          const textToTranslate = text || listReplyTitle || "";
          finalContent = await this.languageService.translateToEnglish(textToTranslate, currentLang);
        }
        await this.logMessageToDb(sender, "user", finalContent, senderName);
        await this.logToCRM(sender, "user", finalContent);
      } catch (err) {
        logger.error("Failed to log incoming message", err);
      }
    })();

    try {
      await this._processIncomingMessage(incomingData, currentLang);
    } finally {
      await incomingLogPromise;
    }
  }

  private async _processIncomingMessage(incomingData: IncomingData, currentLang: string) {
    const sender = incomingData.senderPhoneNumber;
    const senderName = incomingData.senderName;
    const text = incomingData.messageText?.trim();
    const buttonReplyId = incomingData.buttonReplyId;
    const listReplyId = incomingData.listReplyId;
    const listReplyTitle = incomingData.listReplyTitle;
    const messageType = incomingData.messageType;

    const userContent =
      text || listReplyTitle || buttonReplyId || messageType || "Unknown";

    let state = await userStates.get(sender) || { step: "IDLE" };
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
      await userStates.set(sender, state);

      const incomingText = text?.toLowerCase().trim();
      if (incomingText !== "hi" && incomingText !== "hello") {
        const timeoutMsg =
          "Your session has been timed out!\n\nPlease type Hi to start the conversation 👋🏻";
        await this.logMessageToDb(sender, "bot", timeoutMsg);
        await this.logToCRM(sender, "bot", timeoutMsg);
        await userStates.set(sender, {
          step: "IDLE",
          contactId: state.contactId,
          lastInteraction: now,
          timeoutSent: true,
        });
        return this.whatsappService.sendTextMessage(sender, timeoutMsg);
      }
    }

    await userStates.set(sender, {
      ...state,
      lastInteraction: now,
      timeoutSent: false,
    });
    state = await userStates.get(sender) || { step: "IDLE" };
    this.scheduleSessionTimeout(sender, state.lastInteraction!);

    try {
      // Handle Language Selection Reply
      if (messageType === "interactive" && listReplyId?.startsWith("LANG_")) {
        const selectedLang = listReplyId.replace("LANG_", "");
        await this.languageService.saveLanguage(sender, selectedLang);

        const text = "Do you want to continue with the same number or change the number?";
        const buttons = [
          { id: "SAME_NUMBER", title: "Same Number" },
          { id: "CHANGE_NUMBER", title: "Change Number" }
        ];
        await this.sendTranslatedInteractiveButtons(sender, text, buttons, selectedLang);
        await userStates.set(sender, { ...state, step: "WAITING_FOR_NUMBER_PREFERENCE" });
        return;
      }

      // Check for greeting or language command
      const incomingTextLower = text?.toLowerCase().trim();
      const isGreeting = incomingTextLower === "hi" || incomingTextLower === "hello";
      const isLanguageCommand = incomingTextLower === "language" || incomingTextLower === "change language" || incomingTextLower === "l";

      if (messageType === "text" && (isGreeting || isLanguageCommand)) {
        if (isGreeting) {
          state = { step: "IDLE", contactId: state.contactId };
          await userStates.set(sender, state);
        }
        if (isLanguageCommand) {
          await this.languageService.changeLanguage(sender);
        }
      }

      // Intercept if no language selected
      if (!await this.languageService.hasLanguage(sender)) {
        await this.sendLanguageSelector(sender, senderName);
        return;
      }

      const userLang = await this.languageService.getLanguage(sender);

      // 0. Secret Reset Command for Testing
      if (messageType === "text" && text?.toLowerCase() === "reset") {
        await redis.del(`state:${sender}`);
        await this.sendTranslatedText(sender, "System reset. Type 'Hi' to start over as a completely new user.", userLang);
        return;
      }

      // 1. Global Interruption: Go Back / Exit
      if (messageType === "text" && (text === "0" || (text && text.toLowerCase() === "esc"))) {
        state = { step: "IDLE", contactId: state.contactId, targetPhoneNumber: state.targetPhoneNumber, firstName: state.firstName, email: state.email, address: state.address, pincode: state.pincode };
        await userStates.set(sender, state);
        if (text && text.toLowerCase() === "esc") {
          await this.sendTranslatedText(sender, "Chat exited. Type anything to start again.", userLang);
          return;
        }
      }

      // 2. Stateless Interactive Routing (Bypass IDLE check if button clicked)
      if (messageType === "interactive") {
        if (state.step === "WAITING_FOR_NUMBER_PREFERENCE") {
          if (buttonReplyId === "SAME_NUMBER") {
            state.targetPhoneNumber = sender;
            await this._triggerCRMLookupAndOnboarding(sender, senderName, sender, state, userLang);
            return;
          } else if (buttonReplyId === "CHANGE_NUMBER") {
            await this.sendTranslatedText(sender, "Please enter the 10-digit mobile number", userLang);
            await userStates.set(sender, { ...state, step: "WAITING_FOR_NEW_NUMBER" });
            return;
          }
        }
        if (buttonReplyId === "SERVICE_REQUEST") {
          // Check if user has all required onboarding data
          if (!state.email || !state.address || !state.pincode) {
            await this.sendTranslatedText(
              sender,
              "Dear Customer,\nI am your Customer care agent 👨💻 and it seems you are contacting me for the first time.\nI will help you, but I require a few details",
              userLang,
            );
            await this.sendTranslatedText(
              sender,
              "Please enter your valid Email",
              userLang,
            );
            await userStates.set(sender, {
              ...state,
              step: "ONBOARDING_EMAIL",
            });
            return;
          } else {
            // Already onboarded, ask for Brand
            await this.sendBrandsList(sender, userLang);
            await userStates.set(sender, {
              ...state,
              step: "WAITING_FOR_BRAND",
            });
            return;
          }
        }

        if (buttonReplyId === "TRACK_TICKET") {
          await this.sendTranslatedText(
            sender,
            "Please enter your Ticket Number to check its status:",
            userLang,
          );
          await userStates.set(sender, {
            ...state,
            step: "WAITING_FOR_TICKET_NUMBER",
          });
          return;
        }

        if (buttonReplyId === "ENQUIRY") {
          await this.sendProductsList(sender, "HubSpot", userLang);
          await userStates.set(sender, {
            ...state,
            step: "WAITING_FOR_ENQUIRY_PRODUCT",
            category: "HubSpot",
          });
          return;
        }

        if (listReplyId === "GO_MAIN") {
          await this.sendMainMenu(sender, state.contactId ? "Customer" : "", userLang);
          await userStates.set(sender, { ...state, step: "MAIN_MENU" });
          return;
        }

        if (listReplyId === "GO_PREVIOUS") {
          if (state.step === "WAITING_FOR_CATEGORY") {
            await this.sendBrandsList(sender, userLang);
            await userStates.set(sender, { ...state, step: "WAITING_FOR_BRAND" });
            return;
          } else if (state.step === "WAITING_FOR_ISSUE") {
            await this.sendTriageCategoryList(sender, userLang);
            await userStates.set(sender, { ...state, step: "WAITING_FOR_CATEGORY" });
            return;
          }
        }

        if (listReplyId?.startsWith("BRAND_")) {
          state.brand = listReplyTitle || undefined;
          await this.sendTriageCategoryList(sender, userLang);
          await userStates.set(sender, { ...state, step: "WAITING_FOR_CATEGORY" });
          return;
        }

        if (listReplyId?.startsWith("TCAT_")) {
          state.category = listReplyTitle || undefined;
          await this.sendIssueList(sender, userLang);
          await userStates.set(sender, { ...state, step: "WAITING_FOR_ISSUE" });
          return;
        }

        if (listReplyId?.startsWith("ISSUE_")) {
          state.issue = listReplyTitle || undefined;
          state.productName = state.brand; // Map for TicketCreationParams
          
          await this.sendTranslatedText(
            sender,
            "Creating your service request. Please wait...",
            userLang,
          );

          try {
            const ticket = await this.crmProvider.createTicket({
              contactId: state.contactId!,
              category: state.category!,
              brand: state.brand,
              issue: state.issue,
              productId: "", // we aren't using product ID anymore for triage
              productName: state.productName || "Unknown",
              issueDescription: `${state.brand} > ${state.category} > ${state.issue}`,
            });

            const replyText = `✅ Your service request has been created successfully.\n\nTicket Number: #${ticket.id}\n\nOur support team will contact you shortly.`;
            await this.sendTranslatedText(sender, replyText, userLang);
            await userStates.set(sender, { step: "IDLE", contactId: state.contactId, firstName: state.firstName, email: state.email, address: state.address, pincode: state.pincode });
          } catch (error) {
            await this.sendTranslatedText(
              sender,
              "Sorry, our system is temporarily unavailable. Please try again later.",
              userLang,
            );
            await userStates.set(sender, { step: "IDLE", contactId: state.contactId, firstName: state.firstName, email: state.email, address: state.address, pincode: state.pincode });
          }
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
          await userStates.set(sender, { ...state, step: "WAITING_FOR_PRODUCT" });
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
            await userStates.set(sender, { ...state, step: "IDLE" });
            return;
          } else {
            const dText = `Please describe the issue you are facing with your ${listReplyTitle || "Product"} in detail.`;
            await this.sendTranslatedText(sender, dText, userLang);
            await userStates.set(sender, {
              ...state,
              step: "WAITING_FOR_DESCRIPTION",
            });
            return;
          }
        }
      }

      // 3. Initial Routing & Contact Lookup
      if (state.step === "IDLE" || !state.contactId) {
        if (!state.targetPhoneNumber) {
            const text = "Do you want to continue with the same number or change the number?";
            const buttons = [
              { id: "SAME_NUMBER", title: "Same Number" },
              { id: "CHANGE_NUMBER", title: "Change Number" }
            ];
            await this.sendTranslatedInteractiveButtons(sender, text, buttons, userLang);
            await userStates.set(sender, { ...state, step: "WAITING_FOR_NUMBER_PREFERENCE" });
            return;
        } else {
            await this._triggerCRMLookupAndOnboarding(sender, senderName, state.targetPhoneNumber, state, userLang);
            return;
        }
      }

      // 4. State Machine processing (Text inputs)
      
      if (state.step === "WAITING_FOR_NEW_NUMBER" && messageType === "text") {
        const newNumber = text?.replace(/\D/g, "");
        if (newNumber && newNumber.length >= 10) {
          state.targetPhoneNumber = newNumber;
          await this._triggerCRMLookupAndOnboarding(sender, senderName, newNumber, state, userLang);
          return;
        } else {
          await this.sendTranslatedText(sender, "Invalid number. Please enter a valid 10-digit mobile number.", userLang);
          return;
        }
      }

      if (state.step === "ONBOARDING_NAME" && messageType === "text") {
        state.firstName = text!;
        await this.sendTranslatedText(sender, "Please enter your valid Email", userLang);
        await userStates.set(sender, { ...state, step: "ONBOARDING_EMAIL" });
        return;
      }

      if (state.step === "ONBOARDING_EMAIL" && messageType === "text") {
        state.email = text!;
        await this.sendTranslatedText(sender, "Please type your Full Address", userLang);
        await userStates.set(sender, { ...state, step: "ONBOARDING_ADDRESS" });
        return;
      }

      if (state.step === "ONBOARDING_ADDRESS" && messageType === "text") {
        state.address = text!;
        await this.sendTranslatedText(sender, "Please enter your PINCODE", userLang);
        await userStates.set(sender, { ...state, step: "ONBOARDING_PINCODE" });
        return;
      }

      if (state.step === "ONBOARDING_PINCODE" && messageType === "text") {
        state.pincode = text!;
        
        // Update CRM
        if (state.contactId && this.crmProvider.updateContact) {
          await this.crmProvider.updateContact(state.contactId, state.firstName, state.email, state.address, state.pincode);
        }

        await this.sendTranslatedText(sender, "customer registered successfully!📥", userLang);
        
        // Show Main Menu
        const nameToUse = state.firstName || senderName || "Customer";
        await this.sendMainMenu(sender, nameToUse, userLang);
        await userStates.set(sender, { ...state, step: "MAIN_MENU" });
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
          await userStates.set(sender, { step: "IDLE", contactId: state.contactId });
        } catch (error) {
          await this.sendTranslatedText(
            sender,
            "Sorry, our system is temporarily unavailable. Please try again later.",
            userLang,
          );
          await userStates.set(sender, { step: "IDLE", contactId: state.contactId });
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
          await userStates.set(sender, { step: "IDLE", contactId: state.contactId });
        } catch (error) {
          await this.sendTranslatedText(
            sender,
            "Sorry, our system is temporarily unavailable. Please try again later.",
            userLang,
          );
          await userStates.set(sender, { step: "IDLE", contactId: state.contactId });
        }
        return;
      }

      // Fallback
      if (state.contactId) {
        await this.sendMainMenu(sender, senderName, userLang);
        await userStates.set(sender, { ...state, step: "MAIN_MENU" });
      } else {
        await this.sendTranslatedText(
          sender,
          "Sorry, I didn't understand that.",
          userLang,
        );
      }
    } catch (error) {
      logger.error("Error in handleIncomingMessage", error);
      const userLang = await this.languageService.hasLanguage(sender)
        ? await this.languageService.getLanguage(sender)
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
      { id: "LANG_ta", title: "🇮🇳 தமிழ்" },
      { id: "LANG_te", title: "🇮🇳 తెలుగు" },
      { id: "LANG_ml", title: "🇮🇳 മലയാളം" },
      { id: "LANG_kn", title: "🇮🇳 ಕನ್ನಡ" },
      { id: "LANG_bn", title: "🇮🇳 বাংলা" },
      { id: "LANG_mr", title: "🇮🇳 मराठी" },
      { id: "LANG_gu", title: "🇮🇳 ગુજરાતી" },
    ];

    await this.whatsappService.sendInteractiveList(sender, text, buttonText, [
      { title: "Select Language", rows },
    ]);
  }

  private async sendMainMenu(sender: string, name: string, lang: string) {
    const text = `Dear Customer, Welcome to Hindware Customer Care. Kindly choose the option from the given menu that you would like assistance with\n\nType "L" to change language`;
    const buttons = [
      { id: "SERVICE_REQUEST", title: "Service Request" },
      { id: "TRACK_TICKET", title: "Track Ticket" },
      { id: "ENQUIRY", title: "Enquiry" },
    ];
    await this.sendTranslatedInteractiveButtons(sender, text, buttons, lang);
  }

  private async sendBrandsList(sender: string, lang: string) {
    const rows = [
      { id: "BRAND_Hindware", title: "Hindware" },
      { id: "BRAND_Benelave", title: "Benelave" },
      { id: "BRAND_Queo", title: "Queo" },
      { id: "BRAND_Alchymi", title: "Alchymi" },
      { id: "BRAND_Amore", title: "Amore" },
      { id: "BRAND_H Vitreous", title: "H Vitreous" },
      { id: "GO_PREVIOUS", title: "Previous Menu" },
      { id: "GO_MAIN", title: "Main Menu" }
    ];

    await this.sendTranslatedInteractiveList(
      sender,
      "Please help us to identify the Product Brand",
      "Please Select",
      [{ title: "Brands", rows }],
      lang,
    );
  }

  private async sendTriageCategoryList(sender: string, lang: string) {
    const rows = [
      { id: "TCAT_Faucets", title: "Faucets" },
      { id: "TCAT_Sanitaryware", title: "Sanitaryware" },
      { id: "TCAT_APD", title: "APD" },
      { id: "TCAT_Wellness", title: "Wellness" },
      { id: "TCAT_Tiles", title: "Tiles" },
      { id: "TCAT_Lifestyle", title: "Lifestyle" },
      { id: "GO_PREVIOUS", title: "Previous Menu" },
      { id: "GO_MAIN", title: "Main Menu" }
    ];

    await this.sendTranslatedInteractiveList(
      sender,
      "Please help us to identify the Product Category",
      "Please Select",
      [{ title: "Categories", rows }],
      lang,
    );
  }

  private async sendIssueList(sender: string, lang: string) {
    const rows = [
      { id: "ISSUE_Leakage", title: "Leakage Issue" },
      { id: "ISSUE_NonFunctioning", title: "Non Functioning" },
      { id: "ISSUE_Flushing", title: "Flushing Issue" },
      { id: "ISSUE_LowPressure", title: "Low Water Pressure" },
      { id: "ISSUE_Others", title: "Others" },
      { id: "GO_PREVIOUS", title: "Previous Menu" },
      { id: "GO_MAIN", title: "Main Menu" }
    ];

    await this.sendTranslatedInteractiveList(
      sender,
      "Please help us to identify the Issue in your product",
      "Please Select",
      [{ title: "Issues", rows }],
      lang,
    );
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
      let contactId = (await userStates.get(sender))?.contactId;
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

  
}
