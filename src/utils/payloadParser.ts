import { WhatsAppWebhookPayload } from '../types/whatsapp';

/**
 * Extracts the sender's phone number and the text message from the webhook payload.
 * This avoids deeply nested code inside the route handler.
 */
export function extractIncomingMessage(payload: WhatsAppWebhookPayload) {
  try {
    const entry = payload.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;
    const message = value?.messages?.[0];

    if (!message) {
      return null;
    }

    const senderPhoneNumber = message.from;
    
    // Safely extract the sender's profile name from the contacts array
    const contact = value?.contacts?.[0];
    const senderName = contact?.profile?.name || "there";

    let messageText = null;
    let buttonReplyId = null;
    let buttonReplyTitle = null;

    if (message.type === 'text') {
      messageText = message.text?.body;
    } else if (message.type === 'interactive' && message.interactive?.type === 'button_reply') {
      buttonReplyId = message.interactive.button_reply?.id;
      buttonReplyTitle = message.interactive.button_reply?.title;
      messageText = buttonReplyTitle; // We can use the button title as text, or keep it separate
    }

    if (!senderPhoneNumber || (!messageText && !buttonReplyId)) {
      return null;
    }

    return {
      senderPhoneNumber,
      senderName,
      messageText,
      buttonReplyId,
      buttonReplyTitle,
      messageType: message.type,
    };
  } catch (error) {
    console.error('Error parsing webhook payload:', error);
    return null;
  }
}
