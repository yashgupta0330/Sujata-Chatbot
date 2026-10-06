import { NextResponse } from "next/server";
import { extractIncomingMessage } from "../../../utils/payloadParser";
import { logger } from "../../../utils/logger";
import { redis } from "../../../lib/redis";
import { HubSpotService } from "../../../services/hubspot/HubSpotService";
import { WhatsAppService } from "../../../services/whatsapp/WhatsAppService";
import { ConversationService } from "../../../services/conversation/ConversationService";
import { LanguageService } from "../../../services/language/LanguageService";

// Initialize services (Dependency Injection)
const crmProvider = new HubSpotService();
const whatsappService = new WhatsAppService();
const languageService = new LanguageService();
const conversationService = new ConversationService(crmProvider, whatsappService, languageService);

/**
 * GET handler for Meta webhook verification.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;

  if (!mode || !token) {
    return NextResponse.json(
      { message: "WhatsApp Webhook Endpoint is running" },
      { status: 200 }
    );
  }

  if (mode === "subscribe" && token === verifyToken) {
    logger.info("Webhook verified successfully.");
    return new NextResponse(challenge, { status: 200 });
  }

  return new NextResponse("Forbidden", { status: 403 });
}

/**
 * POST handler for incoming WhatsApp webhook events.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    logger.info("Incoming Webhook Payload", { body: JSON.stringify(body) });

    const incomingData = extractIncomingMessage(body);

    if (incomingData) {
      if (incomingData.senderPhoneNumber === "16315551181") {
        logger.info("Ignored Meta Dashboard test payload.");
        return NextResponse.json({ ok: true });
      }

      // Check for message deduplication using Meta's unique message ID
      if (incomingData.messageId) {
        try {
          const isNew = await redis.set(`dedup:${incomingData.messageId}`, "1", {
            nx: true,
            ex: 300, // 5 minutes TTL to ignore Meta retries
          });
          if (!isNew) {
            logger.warn(`Duplicate message received and ignored: ${incomingData.messageId}`);
            return NextResponse.json({ ok: true });
          }
        } catch (redisErr) {
          logger.error("Redis deduplication check error", redisErr);
        }
      }

      // Delegate entirely to the Conversation Service
      await conversationService.handleIncomingMessage(incomingData);
    } else {
      logger.debug("Webhook event ignored (not a user text/interactive message).");
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    logger.error("Error in webhook POST handler:", error);
    // Always return 200 to Meta to prevent retries
    return NextResponse.json({ ok: true });
  }
}
