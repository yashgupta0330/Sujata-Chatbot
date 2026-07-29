import { NextResponse } from "next/server";
import { HubSpotService } from "../../../../services/hubspot/HubSpotService";
import { WhatsAppService } from "../../../../services/whatsapp/WhatsAppService";
import { ConversationService } from "../../../../services/conversation/ConversationService";
import { LanguageService } from "../../../../services/language/LanguageService";
import { logger } from "../../../../utils/logger";

export async function GET() {
  try {
    const crmProvider = new HubSpotService();
    const whatsappService = new WhatsAppService();
    const languageService = new LanguageService();
    const conversationService = new ConversationService(crmProvider, whatsappService, languageService);

    await conversationService.checkTimeouts();

    return NextResponse.json({ success: true, message: 'Timeouts checked successfully' });
  } catch (error) {
    logger.error('Error running CRON timeout job', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}
