/**
 * Reusable helper function to send a WhatsApp message using the Meta Cloud API.
 * 
 * @param recipientPhoneNumber The phone number of the user to send the message to
 * @param messageText The text content of the message
 */
export async function sendWhatsAppMessage(recipientPhoneNumber: string, messageText: string) {
  try {
    // 1. Read environment variables
    const token = process.env.WHATSAPP_TOKEN || process.env.WHATSAPP_ACCESS_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

    if (!token || !phoneNumberId) {
      throw new Error('Missing WhatsApp environment variables (WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID).');
    }

    // 2. Official Meta Endpoint (v21.0)
    const url = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;

    // 3. Construct the payload according to Meta's API specifications
    const payload = {
      messaging_product: 'whatsapp',
      to: recipientPhoneNumber,
      type: 'text',
      text: {
        body: messageText,
      },
    };

    // 4. Send the request via fetch
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const responseData = await response.json();

    // 5. Handle response and errors
    if (!response.ok) {
      console.error(`❌ Failed to send WhatsApp message. Status: ${response.status}`);
      console.error('Graph API Error Response:', JSON.stringify(responseData, null, 2));
      throw new Error(`Graph API error: ${response.statusText}`);
    }

    console.log(`✅ Successfully sent WhatsApp message to ${recipientPhoneNumber}.`);
    console.log('Graph API Success Response:', JSON.stringify(responseData, null, 2));

    return responseData;
  } catch (error) {
    console.error('❌ Error inside sendWhatsAppMessage:', error);
    throw error;
  }
}

/**
 * Reusable helper function to send an interactive button message using the Meta Cloud API.
 * 
 * @param recipientPhoneNumber The phone number of the user to send the message to
 * @param bodyText The text content of the message body
 * @param buttons An array of buttons (max 3) to show to the user
 */
export async function sendWhatsAppInteractiveButtonsMessage(
  recipientPhoneNumber: string,
  bodyText: string,
  buttons: { id: string; title: string }[]
) {
  try {
    // 1. Read environment variables
    const token = process.env.WHATSAPP_TOKEN || process.env.WHATSAPP_ACCESS_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

    if (!token || !phoneNumberId) {
      throw new Error('Missing WhatsApp environment variables (WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID).');
    }

    // 2. Official Meta Endpoint (v21.0)
    const url = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;

    // 3. Construct the payload according to Meta's API specifications
    const payload = {
      messaging_product: 'whatsapp',
      to: recipientPhoneNumber,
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

    // 4. Send the request via fetch
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const responseData = await response.json();

    // 5. Handle response and errors
    if (!response.ok) {
      console.error(`❌ Failed to send WhatsApp interactive message. Status: ${response.status}`);
      console.error('Graph API Error Response:', JSON.stringify(responseData, null, 2));
      throw new Error(`Graph API error: ${response.statusText}`);
    }

    console.log(`✅ Successfully sent WhatsApp interactive message to ${recipientPhoneNumber}.`);
    console.log('Graph API Success Response:', JSON.stringify(responseData, null, 2));

    return responseData;
  } catch (error) {
    console.error('❌ Error inside sendWhatsAppInteractiveButtonsMessage:', error);
    throw error;
  }
}

/**
 * Reusable helper function to send an interactive list message using the Meta Cloud API.
 * 
 * @param recipientPhoneNumber The phone number of the user to send the message to
 * @param bodyText The text content of the message body
 * @param buttonText The text for the main button that opens the list
 * @param sections An array of sections, each containing a title and rows
 */
export async function sendWhatsAppInteractiveListMessage(
  recipientPhoneNumber: string,
  bodyText: string,
  buttonText: string,
  sections: { title?: string; rows: { id: string; title: string; description?: string }[] }[]
) {
  try {
    const token = process.env.WHATSAPP_TOKEN || process.env.WHATSAPP_ACCESS_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

    if (!token || !phoneNumberId) {
      throw new Error('Missing WhatsApp environment variables (WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID).');
    }

    const url = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;

    const payload = {
      messaging_product: 'whatsapp',
      to: recipientPhoneNumber,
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

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const responseData = await response.json();

    if (!response.ok) {
      console.error(`❌ Failed to send WhatsApp interactive list message. Status: ${response.status}`);
      console.error('Graph API Error Response:', JSON.stringify(responseData, null, 2));
      throw new Error(`Graph API error: ${response.statusText}`);
    }

    console.log(`✅ Successfully sent WhatsApp interactive list message to ${recipientPhoneNumber}.`);
    return responseData;
  } catch (error) {
    console.error('❌ Error inside sendWhatsAppInteractiveListMessage:', error);
    throw error;
  }
}
