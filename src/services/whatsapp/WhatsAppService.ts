import { logger } from '../../utils/logger';

export class WhatsAppService {
  private readonly token: string;
  private readonly phoneNumberId: string;
  private readonly apiUrl: string;

  constructor() {
    this.token = process.env.WHATSAPP_TOKEN || process.env.WHATSAPP_ACCESS_TOKEN || '';
    this.phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
    
    if (!this.token || !this.phoneNumberId) {
      logger.warn('Missing WhatsApp environment variables (WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID).');
    }
    
    this.apiUrl = `https://graph.facebook.com/v21.0/${this.phoneNumberId}/messages`;
  }

  private async sendMessage(payload: any) {
    try {
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const responseData = await response.json();

      if (!response.ok) {
        logger.error(`Failed to send WhatsApp message. Status: ${response.status}`, responseData);
        const errorMessage = responseData?.error?.message || response.statusText;
        throw new Error(`Graph API error: ${errorMessage}`);
      }

      logger.info(`Successfully sent WhatsApp message to ${payload.to}`);
      return responseData;
    } catch (error) {
      logger.error('Error inside WhatsAppService.sendMessage:', error);
      throw error;
    }
  }

  async sendTextMessage(to: string, messageText: string) {
    const payload = {
      messaging_product: 'whatsapp',
      to: to,
      type: 'text',
      text: {
        body: messageText,
      },
    };
    return this.sendMessage(payload);
  }

  async sendInteractiveButtons(to: string, bodyText: string, buttons: { id: string; title: string }[]) {
    const payload = {
      messaging_product: 'whatsapp',
      to: to,
      type: 'interactive',
      interactive: {
        type: 'button',
        body: {
          text: bodyText,
        },
        action: {
          buttons: buttons.map(button => ({
            type: 'reply',
            reply: {
              id: button.id,
              title: button.title,
            },
          })),
        },
      },
    };
    return this.sendMessage(payload);
  }

  async sendInteractiveList(
    to: string, 
    bodyText: string, 
    buttonText: string, 
    sections: { title?: string; rows: { id: string; title: string; description?: string }[] }[]
  ) {
    const payload = {
      messaging_product: 'whatsapp',
      to: to,
      type: 'interactive',
      interactive: {
        type: 'list',
        body: {
          text: bodyText,
        },
        action: {
          button: buttonText,
          sections: sections.map(section => ({
            title: section.title,
            rows: section.rows.map(row => ({
              id: row.id,
              title: row.title,
              description: row.description,
            })),
          })),
        },
      },
    };
    return this.sendMessage(payload);
  }

  async sendTemplateMessage(to: string, templateName: string, languageCode: string = 'en', components: any[] = []) {
    const payload: any = {
      messaging_product: 'whatsapp',
      to: to,
      type: 'template',
      template: {
        name: templateName,
        language: {
          code: languageCode,
        },
      },
    };
    
    if (components && components.length > 0) {
      payload.template.components = components;
    }
    
    return this.sendMessage(payload);
  }
}
