import { NextResponse } from "next/server";
import { WhatsAppService } from "../../../services/whatsapp/WhatsAppService";
import { logger } from "../../../utils/logger";

const whatsappService = new WhatsAppService();

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { contacts, templateName, languageCode = 'en', components = [] } = body;

    if (!contacts || !Array.isArray(contacts) || contacts.length === 0) {
      return NextResponse.json({ error: "A list of contacts is required." }, { status: 400 });
    }

    if (!templateName) {
      return NextResponse.json({ error: "Template name is required." }, { status: 400 });
    }

    const results = [];

    // Send template message to each contact
    for (const contact of contacts) {
      if (!contact.phone) {
        results.push({ phone: "unknown", status: 'error', error: 'Missing phone number' });
        continue;
      }
      
      try {
        const response = await whatsappService.sendTemplateMessage(
          contact.phone,
          templateName,
          languageCode,
          contact.components || components // use contact-specific components if provided, else fallback to global
        );
        results.push({ phone: contact.phone, status: 'success', response });
      } catch (error: any) {
        logger.error(`Failed to send campaign message to ${contact.phone}`, error);
        results.push({ phone: contact.phone, status: 'error', error: error.message });
      }
    }

    return NextResponse.json({
      message: "Campaign execution completed",
      total: contacts.length,
      results
    });

  } catch (error: any) {
    logger.error("Campaign API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
