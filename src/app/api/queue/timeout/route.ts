import { NextResponse } from "next/server";
import { verifySignatureAppRouter } from "@upstash/qstash/dist/nextjs";
import { ConversationService } from "../../../../services/conversation/ConversationService";
import { HubSpotService } from "../../../../services/hubspot/HubSpotService";
import { WhatsAppService } from "../../../../services/whatsapp/WhatsAppService";
import { LanguageService } from "../../../../services/language/LanguageService";
import { userStates } from "../../../../services/conversation/ConversationService";
import { logger } from "../../../../utils/logger";

const crmProvider = new HubSpotService();
const whatsappService = new WhatsAppService();
const languageService = new LanguageService();
const conversationService = new ConversationService(
  crmProvider,
  whatsappService,
  languageService,
);

async function handler(request: Request) {
  try {
    const body = await request.json();
    const { sender, expectedLastInteraction } = body;

    if (!sender || !expectedLastInteraction) {
      return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
    }

    const currentState = await userStates.get(sender);
    
    // Check if the interaction is still the same and timeout hasn't been sent
    if (
      currentState &&
      currentState.lastInteraction === expectedLastInteraction &&
      !currentState.timeoutSent
    ) {
      // It's still idle.
      await conversationService.sendSessionTimeoutMessage(sender, currentState.contactId);
    }
    
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    logger.error("Timeout queue error", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export const POST = verifySignatureAppRouter(handler);
