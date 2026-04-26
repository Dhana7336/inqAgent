const LINQ_BASE = 'https://api.linqapp.com/api/partner/v3';

function authHeaders() {
  return {
    'Authorization': `Bearer ${process.env.LINQ_API_KEY}`,
    'Content-Type': 'application/json',
  };
}

// Find existing chat for a phone number, or create one with an initial message
async function getOrCreateChat(phoneNumber, initialMessage) {
  const searchRes = await fetch(
    `${LINQ_BASE}/chats?to=${encodeURIComponent(phoneNumber)}`,
    { headers: authHeaders() }
  );

  if (!searchRes.ok) {
    const err = await searchRes.text();
    throw new Error(`Linq chat lookup failed: ${searchRes.status} ${err}`);
  }

  const searchData = await searchRes.json();
  const chats = searchData.chats || searchData.data || searchData;

  if (Array.isArray(chats) && chats.length > 0) {
    return chats[0].id || chats[0].chat_id;
  }

  // No existing chat — create one (body wraps under "message" key per v3 schema)
  const createRes = await fetch(`${LINQ_BASE}/chats`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      to: [phoneNumber],
      message: {
        parts: [{ type: 'text', value: initialMessage || 'Hello!' }],
      },
    }),
  });

  if (!createRes.ok) {
    const err = await createRes.text();
    throw new Error(`Linq chat create failed: ${createRes.status} ${err}`);
  }

  const created = await createRes.json();
  return created.id || created.chat_id ||
    (created.data && (created.data.chat_id || created.data.id));
}

// Send a message to a phone number (looks up or creates chat automatically)
async function sendSMS(phoneNumber, body, chatId = null) {
  let targetChatId = chatId;

  if (!targetChatId) {
    targetChatId = await getOrCreateChat(phoneNumber, body);
  }

  // v3 sends messages under a "message" wrapper
  const res = await fetch(`${LINQ_BASE}/chats/${targetChatId}/messages`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      message: {
        parts: [{ type: 'text', value: body }],
      },
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Linq sendSMS failed: ${res.status} ${err}`);
  }

  const result = await res.json();
  return {
    linq_message_id: result.message?.id || result.id || result.message_id,
    chat_id: targetChatId,
  };
}

module.exports = { sendSMS, getOrCreateChat };
