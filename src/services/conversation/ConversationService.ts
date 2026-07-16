import { ICRMProvider } from '../../interfaces/ICRMProvider';
import { WhatsAppService } from '../whatsapp/WhatsAppService';
import { logger } from '../../utils/logger';

// State Interfaces
interface UserState {
  step: string;
  contactId?: string;
  category?: string;
  productId?: string;
  productName?: string;
}

import fs from 'fs';
import path from 'path';
import os from 'os';

// File-based state store in temp dir to prevent Next.js Fast Refresh loops
const STATE_FILE = path.join(os.tmpdir(), 'whatsapp_poc_userStates.json');

function loadStates(): Record<string, UserState> {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const data = fs.readFileSync(STATE_FILE, 'utf-8');
      return JSON.parse(data);
    }
  } catch (error) {
    logger.error('Error reading state file', error);
  }
  return {};
}

function saveStates(states: Record<string, UserState>) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(states, null, 2));
  } catch (error) {
    logger.error('Error writing state file', error);
  }
}

export const userStates = {
  get: (sender: string): UserState | undefined => {
    const states = loadStates();
    return states[sender];
  },
  set: (sender: string, state: UserState) => {
    const states = loadStates();
    states[sender] = state;
    saveStates(states);
  }
};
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
    private readonly whatsappService: WhatsAppService
  ) {}

  public async handleIncomingMessage(incomingData: IncomingData) {
    const sender = incomingData.senderPhoneNumber;
    const senderName = incomingData.senderName;
    const text = incomingData.messageText?.trim();
    const buttonReplyId = incomingData.buttonReplyId;
    const listReplyId = incomingData.listReplyId;
    const listReplyTitle = incomingData.listReplyTitle;
    const messageType = incomingData.messageType;

    let state = userStates.get(sender) || { step: 'IDLE' };
    logger.info(`Handling message from ${sender}`, { state, messageType });

    try {
      // 1. Global Interruption: Go Back
      if (messageType === 'text' && text === '0') {
        state = { step: 'IDLE' };
        userStates.set(sender, state);
      }

      // 2. Stateless Interactive Routing (Bypass IDLE check if button clicked)
      if (messageType === 'interactive') {
        if (buttonReplyId === 'SERVICE_REQUEST') {
          // Skip categories and show products directly
          await this.sendProductsList(sender, "");
          userStates.set(sender, { ...state, step: 'WAITING_FOR_PRODUCT', category: 'HubSpot' });
          return;
        }

        if (buttonReplyId === 'TRACK_TICKET') {
          await this.whatsappService.sendTextMessage(sender, "Please enter your Ticket Number to check its status:");
          userStates.set(sender, { ...state, step: 'WAITING_FOR_TICKET_NUMBER' });
          return;
        }

        if (buttonReplyId === 'ENQUIRY') {
          await this.sendProductsList(sender, "HubSpot");
          userStates.set(sender, { ...state, step: 'WAITING_FOR_ENQUIRY_PRODUCT', category: 'HubSpot' });
          return;
        }

        if (listReplyId?.startsWith('CAT_')) {
          const categoryId = listReplyId.replace('CAT_', '');
          state.category = listReplyTitle || undefined; // Store title or ID
          await this.whatsappService.sendTextMessage(sender, "Enter 0 to go back to previous menu");
          await this.sendProductsList(sender, categoryId);
          userStates.set(sender, { ...state, step: 'WAITING_FOR_PRODUCT' });
          return;
        }

        if (listReplyId?.startsWith('PROD_')) {
          const productId = listReplyId.replace('PROD_', '');
          state.productId = productId;
          state.productName = listReplyTitle || undefined;
          
          if (state.step === 'WAITING_FOR_ENQUIRY_PRODUCT') {
            const productDetails = await this.crmProvider.getProductDetails(productId);
            
            let text = `📦 *${productDetails?.name || state.productName}*\n\n`;
            text += `*Description:* ${productDetails?.description || 'N/A'}\n`;
            if (productDetails?.price) text += `*Price:* $${productDetails.price}\n`;
            text += `\nType 0 to go back to the main menu.`;

            await this.whatsappService.sendTextMessage(sender, text);
            userStates.set(sender, { ...state, step: 'IDLE' });
            return;
          } else {
            await this.whatsappService.sendTextMessage(sender, `Please describe the issue you are facing with your ${listReplyTitle} in detail.`);
            userStates.set(sender, { ...state, step: 'WAITING_FOR_DESCRIPTION' });
            return;
          }
        }
      }

      // 3. Initial Routing & Contact Lookup
      if (state.step === 'IDLE' || !state.contactId) {
        const contact = await this.crmProvider.searchContactByPhone(sender);
        
        if (!contact) {
          if (state.step !== 'ONBOARDING_NAME') {
            await this.whatsappService.sendTextMessage(sender, `Hello! We couldn't find your number in our system. Please reply with your First Name to register.`);
            userStates.set(sender, { step: 'ONBOARDING_NAME' });
            return;
          }
        } else {
          state.contactId = contact.id;
          if (state.step === 'IDLE') {
            await this.sendMainMenu(sender, contact.firstName);
            userStates.set(sender, { ...state, step: 'MAIN_MENU' });
            return;
          }
        }
      }

      // 4. State Machine processing (Text inputs)
      if (state.step === 'ONBOARDING_NAME' && messageType === 'text') {
        const newContact = await this.crmProvider.createContact(text!, sender);
        state.contactId = newContact.id;
        await this.whatsappService.sendTextMessage(sender, `Thank you, ${newContact.firstName}. Your profile has been created.`);
        await this.sendMainMenu(sender, newContact.firstName);
        userStates.set(sender, { ...state, step: 'MAIN_MENU' });
        return;
      }

      if (state.step === 'WAITING_FOR_DESCRIPTION' && messageType === 'text') {
        await this.whatsappService.sendTextMessage(sender, "Creating your service request. Please wait...");
        
        try {
          const ticket = await this.crmProvider.createTicket({
            contactId: state.contactId!,
            category: state.category!,
            productId: state.productId!,
            productName: state.productName!,
            issueDescription: text!
          });

          const replyText = `✅ Your service request has been created successfully.\n\nTicket Number: #${ticket.id}\n\nOur support team will contact you shortly.`;
          await this.whatsappService.sendTextMessage(sender, replyText);
          userStates.set(sender, { step: 'IDLE', contactId: state.contactId }); // Reset flow but keep contact ID
        } catch (error) {
          await this.whatsappService.sendTextMessage(sender, "Sorry, our support system is temporarily unavailable. Please try again later.");
          userStates.set(sender, { step: 'IDLE', contactId: state.contactId });
        }
        return;
      }

      if (state.step === 'WAITING_FOR_TICKET_NUMBER' && messageType === 'text') {
        await this.whatsappService.sendTextMessage(sender, "Checking ticket status. Please wait...");
        const ticket = await this.crmProvider.getTicketStatus(text!);

        if (ticket) {
          await this.whatsappService.sendTextMessage(sender, `🎫 *Ticket Details*\n\n*ID:* #${ticket.id}\n*Subject:* ${ticket.subject}\n*Status:* ${ticket.status}\n\nType 0 to go back to the main menu.`);
        } else {
          await this.whatsappService.sendTextMessage(sender, "Sorry, we couldn't find a ticket with that number. Please check the number and try again, or type 0 to go to the main menu.");
        }
        return;
      }

      if (state.step === 'WAITING_FOR_ENQUIRY' && messageType === 'text') {
        await this.whatsappService.sendTextMessage(sender, "Submitting your enquiry. Please wait...");
        
        try {
          const ticket = await this.crmProvider.createTicket({
            contactId: state.contactId!,
            category: "Enquiry",
            productId: "General",
            productName: "General Enquiry",
            issueDescription: text!
          });

          const replyText = `✅ Your enquiry has been received successfully.\n\nTicket Number: #${ticket.id}\n\nOur support team will review it and contact you shortly.`;
          await this.whatsappService.sendTextMessage(sender, replyText);
          userStates.set(sender, { step: 'IDLE', contactId: state.contactId });
        } catch (error) {
          await this.whatsappService.sendTextMessage(sender, "Sorry, our system is temporarily unavailable. Please try again later.");
          userStates.set(sender, { step: 'IDLE', contactId: state.contactId });
        }
        return;
      }

      // Fallback
      if (state.contactId) {
        await this.sendMainMenu(sender, senderName);
        userStates.set(sender, { ...state, step: 'MAIN_MENU' });
      } else {
        await this.whatsappService.sendTextMessage(sender, "Sorry, I didn't understand that.");
      }

    } catch (error) {
      logger.error('Error in handleIncomingMessage', error);
      await this.whatsappService.sendTextMessage(sender, "Sorry, our support system is temporarily unavailable. Please try again later.");
    }
  }

  private async sendMainMenu(sender: string, name: string) {
    const text = `Dear Customer, Welcome to Sujata Customer Care. Kindly choose the option from the given menu that you would like assistance with`;
    const buttons = [
      { id: "SERVICE_REQUEST", title: "Service Request" },
      { id: "TRACK_TICKET", title: "Track Ticket Status" },
      { id: "ENQUIRY", title: "Enquiry" }
    ];
    await this.whatsappService.sendInteractiveButtons(sender, text, buttons);
  }

  private async sendCategoriesList(sender: string) {
    const categories = await this.crmProvider.getServiceCategories();
    const rows = categories.slice(0, 10).map(cat => ({
      id: `CAT_${cat.id}`,
      title: cat.name.substring(0, 24)
    }));

    await this.whatsappService.sendInteractiveList(
      sender,
      "Please select a service category",
      "Categories",
      [{ title: "Categories", rows }]
    );
  }

  private async sendProductsList(sender: string, categoryId: string) {
    const products = await this.crmProvider.getProducts(categoryId);
    
    if (products.length === 0) {
      await this.whatsappService.sendTextMessage(sender, "No products found in this category.");
      return;
    }

    const rows = products.slice(0, 10).map(prod => ({
      id: `PROD_${prod.id}`,
      title: prod.name.substring(0, 24)
    }));

    await this.whatsappService.sendInteractiveList(
      sender,
      "Please select the product",
      "Products",
      [{ title: "Products", rows }]
    );
  }
}
