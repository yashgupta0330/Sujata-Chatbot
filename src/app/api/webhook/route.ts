import { NextResponse } from "next/server";
import { extractIncomingMessage } from "../../../utils/payloadParser";
// Import removed
import { sendWhatsAppInteractiveButtonsMessage } from "../../../utils/whatsappHelper";

/**
 * GET handler for Meta webhook verification.
 * Meta sends a GET request to verify the endpoint during setup.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  console.log("GET HIT");
  console.log("Mode:", searchParams.get("hub.mode"));
  console.log("Token:", searchParams.get("hub.verify_token"));
  console.log("Challenge:", searchParams.get("hub.challenge"));

  // Extract verification parameters from the query string
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;

  if (!mode || !token) {
    return NextResponse.json(
      { message: "WhatsApp Webhook Endpoint is running" },
      { status: 200 },
    );
  }

  if (mode === "subscribe" && token === verifyToken) {
    console.log("Webhook verified successfully.");
    return new NextResponse(challenge, { status: 200 });
  }

  return new NextResponse("Forbidden", { status: 403 });
}

/**
 * POST handler for incoming WhatsApp webhook events.
 * Meta sends a POST request whenever a subscribed event (like a new message) occurs.
 */
export async function POST(request: Request) {
  console.log("🔥 WEBHOOK HIT");
  console.log("Phone Number ID:", process.env.WHATSAPP_PHONE_NUMBER_ID);
  console.log(
    "Token (first 20 chars):",
    process.env.WHATSAPP_TOKEN?.slice(0, 20) ||
      process.env.WHATSAPP_ACCESS_TOKEN?.slice(0, 20),
  );

  try {
    const body = await request.json();
    console.log("Incoming Webhook Payload:", JSON.stringify(body, null, 2));

    // 1. Extract the incoming message (ignoring statuses, delivery receipts, etc.)
    const incomingData = extractIncomingMessage(body);

    if (incomingData) {
      console.log("Webhook received");

      const sender = incomingData.senderPhoneNumber;
      const senderName = incomingData.senderName;
      const text = incomingData.messageText;
      const buttonReplyId = incomingData.buttonReplyId;
      const messageType = incomingData.messageType;

      console.log("Sender Name:", senderName);
      console.log("Sender Phone:", sender);
      console.log("Incoming Message:", text);
      console.log("Message Type:", messageType);

      // Meta sends a dummy test payload with this specific number when you click "Test" in the dashboard.
      // We should ignore it because we cannot reply to it.
      if (sender === "16315551181") {
        console.log("⏭️ Ignored Meta Dashboard test payload.");
        return NextResponse.json({ ok: true });
      }

      if (messageType === 'interactive' && buttonReplyId) {
        // Handle button clicks
        const replyText = "Dear Customer\ncurrent number se continue krna hai toh click confirm and number change krna hai toh update";
        const buttons = [
          { id: "CONFIRM_NUMBER", title: "Confirm" },
          { id: "UPDATE_NUMBER", title: "Update" }
        ];
        
        console.log("Calling sendWhatsAppInteractiveButtonsMessage for button reply...");
        const apiResponse = await sendWhatsAppInteractiveButtonsMessage(sender, replyText, buttons);
        console.log("Graph API response:", apiResponse);
      } else {
        // Send initial greeting for any text message
        const replyText = "Dear Customer, Welcome to Sujata Customer Care. Kindly choose the option from the given menu that you would like assistance with";
        const buttons = [
          { id: "SERVICE_REQUEST", title: "Service Request" },
          { id: "TRACK_TICKET", title: "Track Ticket Status" },
          { id: "ENQUIRY", title: "Enquiry" }
        ];

        console.log("Calling sendWhatsAppInteractiveButtonsMessage for initial greeting...");
        const apiResponse = await sendWhatsAppInteractiveButtonsMessage(sender, replyText, buttons);
        console.log("Graph API response:", apiResponse);
      }
    } else {
      console.log("⏭️ Webhook event ignored (not a user text message).");
    }

    // 4. Always return HTTP 200 OK immediately after processing
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("❌ Error in webhook POST handler:", error);
    // Still return 200 to Meta to prevent retries of the same broken payload,
    // unless you want Meta to retry. Typically for webhooks, it's safer to return 200.
    return NextResponse.json({ ok: true });
  }
}
