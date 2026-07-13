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
    const messageText = message.text?.body;

    if (!senderPhoneNumber || !messageText) {
      return null;
    }

    return {
      senderPhoneNumber,
      messageText,
    };
  } catch (error) {
    console.error('Error parsing webhook payload:', error);
    return null;
  }
}
