
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const token = process.env.WHATSAPP_ACCESS_TOKEN || process.env.WHATSAPP_TOKEN;
const wabaId = process.argv[2];

if (!wabaId) {
  console.error("Please provide your WhatsApp Business Account ID as an argument.");
  console.error("Usage: node subscribe.mjs <WHATSAPP_BUSINESS_ID>");
  process.exit(1);
}

if (!token) {
  console.error("Missing WHATSAPP_ACCESS_TOKEN in .env.local");
  process.exit(1);
}

console.log(`Subscribing App to WABA ID: ${wabaId}...`);

fetch(`https://graph.facebook.com/v21.0/${wabaId}/subscribed_apps`, {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`
  }
})
.then(response => response.json())
.then(data => {
  console.log("Response:", data);
  if (data.success) {
    console.log("✅ Successfully subscribed app to WhatsApp Business Account!");
  }
})
.catch(error => console.error('Error:', error));
