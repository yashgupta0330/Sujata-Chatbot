import { NextResponse } from "next/server";
import { extractIncomingMessage } from "../../../utils/payloadParser";
import { 
  sendWhatsAppMessage, 
  sendWhatsAppInteractiveButtonsMessage, 
  sendWhatsAppInteractiveListMessage 
} from "../../../utils/whatsappHelper";

// In-memory state store for POC (Note: This will reset if the server restarts)
const userStates = new Map<string, { step: string; category?: string | null }>();

// Helper functions to send menus to keep code dry
async function sendInitialGreeting(sender: string, senderName: string) {
  const replyText = `Dear ${senderName}, Welcome to Sujata Customer Care. Kindly choose the option from the given menu that you would like assistance with`;
  const buttons = [
    { id: "SERVICE_REQUEST", title: "Service Request" },
    { id: "TRACK_TICKET", title: "Track Ticket Status" },
    { id: "ENQUIRY", title: "Enquiry" }
  ];
  await sendWhatsAppInteractiveButtonsMessage(sender, replyText, buttons);
  userStates.set(sender, { step: 'awaiting_initial_selection' });
}

async function sendUpdateConfirm(sender: string, senderName: string) {
  const replyText = `Dear ${senderName},\n\nIs the following number your registered mobile number with us?\n\n+${sender}\n\nTo continue with this number, please click Confirm. If you would like to use a different number, please click Update.`;
  const buttons = [
    { id: "CONFIRM_NUMBER", title: "Confirm" },
    { id: "UPDATE_NUMBER", title: "Update" }
  ];
  await sendWhatsAppInteractiveButtonsMessage(sender, replyText, buttons);
  userStates.set(sender, { step: 'awaiting_update_confirm' });
}

async function sendProductCategoryList(sender: string) {
  const listBodyText = "Please\n✅Select the product category";
  const listButtonText = "Product Category";
  const sections = [
    {
      title: "Product Category",
      rows: [
        { id: "CAT_FAN", title: "Fan" },
        { id: "CAT_APPLIANCES", title: "Appliances" },
        { id: "CAT_WATER_HEATER", title: "Water Heater" },
        { id: "CAT_COOKTOP_CHIMNEY", title: "Cooktop & Chimney" }
      ]
    }
  ];
  await sendWhatsAppInteractiveListMessage(sender, listBodyText, listButtonText, sections);
  userStates.set(sender, { step: 'awaiting_product_category' });
}

async function sendFanCategoryList(sender: string) {
  const listBodyText = "Please\nselect the fan category";
  const listButtonText = "Product Category";
  const sections = [
    {
      title: "Product Category",
      rows: [
        { id: "FAN_CEILING", title: "Ceiling Fan" },
        { id: "FAN_TABLE", title: "Table Fan" },
        { id: "FAN_WALL", title: "Wall Fan" },
        { id: "FAN_PEDESTAL", title: "Pedestal Fan" },
        { id: "FAN_FARRATA", title: "Farrata Fan" },
        { id: "FAN_VENTILATION", title: "Ventilation Fan" }
      ]
    }
  ];
  await sendWhatsAppInteractiveListMessage(sender, listBodyText, listButtonText, sections);
  userStates.set(sender, { step: 'awaiting_fan_category' });
}

async function sendAppliancesCategoryList(sender: string) {
  const listBodyText = "Please\nselect the appliances category";
  const listButtonText = "Appliances Category";
  const sections = [
    {
      title: "Appliances Category",
      rows: [
        { id: "APP_JUICER", title: "Juicer" },
        { id: "APP_MIXER_GRINDER", title: "Mixer Grinder" },
        { id: "APP_MIXER_BLENDER", title: "Mixer Blender" },
        { id: "APP_JUICER_MIXER_GRINDER", title: "Juicer Mixer Grinder" },
        { id: "APP_SANDWICH_MAKER", title: "Sandwich Maker" },
        { id: "APP_POPUP_TOASTER", title: "Popup Toaster" },
        { id: "APP_ELECTRIC_KETTLE", title: "Electric Kettle" },
        { id: "APP_DRY_IRON", title: "Dry Iron" }
      ]
    }
  ];
  await sendWhatsAppInteractiveListMessage(sender, listBodyText, listButtonText, sections);
  userStates.set(sender, { step: 'awaiting_appliances_category' });
}

async function sendAddressConfirmation(sender: string) {
  const buttons = [
    { id: "ADDRESS_YES", title: "Yes" },
    { id: "ADDRESS_NO", title: "No" }
  ];
  await sendWhatsAppInteractiveButtonsMessage(sender, "Would you like to set this address as permanent?", buttons);
  userStates.set(sender, { step: 'awaiting_address_confirmation' });
}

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
      const listReplyId = incomingData.listReplyId;
      const listReplyTitle = incomingData.listReplyTitle;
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

      const state = userStates.get(sender)?.step || 'idle';

      if (messageType === 'interactive' && buttonReplyId) {
        if (buttonReplyId === 'UPDATE_NUMBER') {
          const replyText = `Dear ${senderName},\n\nWe are from Customer Care Team of brand SUJATA . It seems you are connecting with us for the first time.\n\nWe will support you to proceed further for service related activity .\n\nPlease Enter your Full Name -\n\nFirst Name <SPACE> Last Name\n\nFor Example- Rahul Dravid`;
          console.log("Calling sendWhatsAppMessage for Update Number...");
          await sendWhatsAppMessage(sender, replyText);
          userStates.set(sender, { step: 'awaiting_name' });
        } else if (buttonReplyId === 'CONFIRM_NUMBER') {
          await sendWhatsAppMessage(sender, "Enter 0 to go back to previous menu");
          await sendProductCategoryList(sender);
        } else if (['SERVICE_REQUEST', 'TRACK_TICKET', 'ENQUIRY'].includes(buttonReplyId)) {
          await sendUpdateConfirm(sender, senderName);
        } else if (['ADDRESS_YES', 'ADDRESS_NO'].includes(buttonReplyId)) {
          await sendWhatsAppMessage(sender, "Enter 0 to go back to previous menu");
          await sendProductCategoryList(sender);
        } else if (buttonReplyId === 'MAIN_MENU') {
          await sendInitialGreeting(sender, senderName);
        } else if (buttonReplyId === 'EXIT') {
          await sendWhatsAppMessage(sender, `Thank you for contacting Sujata Customer Care, ${senderName}. Have a great day!`);
          userStates.set(sender, { step: 'idle' });
        } else {
          console.log("Unknown button reply ID:", buttonReplyId);
        }
      } else if (messageType === 'interactive' && listReplyId) {
        console.log("List Item Selected:", listReplyTitle, "(ID:", listReplyId, ")");
        
        if (listReplyId === 'CAT_FAN') {
          await sendWhatsAppMessage(sender, "Enter 0 to go back to previous menu");
          await sendFanCategoryList(sender);
        } else if (listReplyId === 'CAT_APPLIANCES') {
          await sendWhatsAppMessage(sender, "Enter 0 to go back to previous menu");
          await sendAppliancesCategoryList(sender);
        } else {
          const replyText = `Please describe the issue you are facing with your ${listReplyTitle} in detail. Our team will review your complaint and connect with you shortly.`;
          await sendWhatsAppMessage(sender, replyText);
          userStates.set(sender, { step: 'awaiting_complaint_details', category: listReplyTitle });
        }
      } else if (messageType === 'text' && text) {
        const textStr = text.trim();
        
        if (textStr === '0') {
           // Simplest go-back logic is to reset to the main menu
           await sendInitialGreeting(sender, senderName);
        } else if (state === 'awaiting_name') {
          userStates.set(sender, { step: 'awaiting_pincode' });
          await sendWhatsAppMessage(sender, "Thank you. Request you to please enter your PINCODE");
        } else if (state === 'awaiting_pincode') {
          userStates.set(sender, { step: 'awaiting_address' });
          await sendWhatsAppMessage(sender, "Thanks, please type your full address and press send\n\nPlease use \"comma\" and enter the full address before you press the send button\n\nFor Example:\nFlat No 4, Yatrinivas, MG Road, Baroda, Pincode- 425612.");
        } else if (state === 'awaiting_address') {
          await sendAddressConfirmation(sender);
        } else if (state === 'awaiting_complaint_details') {
          const complaintId = `CMP${Math.floor(100000000 + Math.random() * 900000000)}`;
          const replyText = `Complaint created successfully. | Complaint ID: ${complaintId} | Status: OPEN\n\nDo you need assistance with anything else?`;
          
          const buttons = [
            { id: "MAIN_MENU", title: "Main Menu" },
            { id: "EXIT", title: "Exit" }
          ];
          await sendWhatsAppInteractiveButtonsMessage(sender, replyText, buttons);
          userStates.set(sender, { step: 'awaiting_exit_choice' });
        } else if (state === 'idle') {
          await sendInitialGreeting(sender, senderName);
        } else {
          // If the user sends an unexpected text message during a workflow, 
          // just restart the flow by sending the initial greeting.
          await sendInitialGreeting(sender, senderName);
        }
      } else {
         // other messages like image, audio etc.
         await sendWhatsAppMessage(sender, "Sorry. I didn't understand your response.");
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
