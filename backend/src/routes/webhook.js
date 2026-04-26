const crypto = require('crypto');
const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { sendSMS } = require('../services/linqService');
const { generateReply } = require('../services/aiService');

const MAX_TIMESTAMP_AGE_SECONDS = 300; // reject replays older than 5 min

function verifyLinqSignature(req) {
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret) return true; // skip in local dev if secret not configured

  const timestamp = req.headers['x-webhook-timestamp'];
  const signature = req.headers['x-webhook-signature'];

  if (!timestamp || !signature) return false;

  // Replay attack guard
  const ageSeconds = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (ageSeconds > MAX_TIMESTAMP_AGE_SECONDS) {
    console.warn(`Webhook replay rejected: ${Math.round(ageSeconds)}s old`);
    return false;
  }

  // HMAC-SHA256 over "{timestamp}.{raw_body}"
  const rawBody = req.rawBody?.toString('utf8') ?? JSON.stringify(req.body);
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  return crypto.timingSafeEqual(
    Buffer.from(expected, 'hex'),
    Buffer.from(signature, 'hex')
  );
}

// Extract plain text from Linq parts array
function extractText(parts) {
  if (!Array.isArray(parts)) return '';
  return parts
    .filter(p => p.type === 'text')
    .map(p => p.value)
    .join(' ')
    .trim();
}

// POST /webhook/sms
router.post('/', async (req, res) => {
  if (!verifyLinqSignature(req)) {
    console.warn('Webhook signature verification failed — request rejected');
    return res.sendStatus(401);
  }

  // ACK immediately — Linq expects a fast 200
  res.sendStatus(200);

  try {
    const payload = req.body;

    // Only handle inbound messages
    if (payload.event_type !== 'message.received') return;

    const data = payload.data;
    if (!data) return;

    const fromPhone = data.from_handle?.handle;
    const chatId = data.chat_id;
    const messageText = extractText(data.parts);
    const linqMessageId = data.message_id || null;

    if (!fromPhone || !messageText) return;

    const db = getDb();

    // Idempotency — Linq retries on non-2xx or timeout; skip if already processed
    if (linqMessageId) {
      const already = db.prepare(
        'SELECT id FROM messages WHERE linq_message_id = ?'
      ).get(linqMessageId);
      if (already) {
        console.log(`Duplicate webhook ignored: linq_message_id=${linqMessageId}`);
        return;
      }
    }

    // Upsert contact — store linq_chat_id for future outbound replies
    let contact = db.prepare('SELECT * FROM contacts WHERE phone_number = ?').get(fromPhone);
    if (!contact) {
      const r = db.prepare(
        'INSERT INTO contacts (phone_number, linq_chat_id) VALUES (?, ?)'
      ).run(fromPhone, chatId);
      contact = db.prepare('SELECT * FROM contacts WHERE id = ?').get(r.lastInsertRowid);
    } else if (!contact.linq_chat_id && chatId) {
      db.prepare('UPDATE contacts SET linq_chat_id = ? WHERE id = ?').run(chatId, contact.id);
      contact = { ...contact, linq_chat_id: chatId };
    }

    if (contact.opted_out) {
      console.log(`Ignored message from opted-out contact ${fromPhone}`);
      return;
    }

    // Handle STOP opt-out
    if (/^\s*stop\s*$/i.test(messageText)) {
      db.prepare('UPDATE contacts SET opted_out = 1 WHERE id = ?').run(contact.id);
      console.log(`Contact ${fromPhone} opted out`);
      return;
    }

    // Find the most recent active conversation for this contact
    let conversation = db.prepare(`
      SELECT * FROM conversations
      WHERE contact_id = ? AND status != 'closed'
      ORDER BY created_at DESC LIMIT 1
    `).get(contact.id);

    // If no conversation exists, create one attached to the most recent sent campaign
    if (!conversation) {
      const campaign = db.prepare(
        "SELECT * FROM campaigns WHERE status = 'sent' ORDER BY sent_at DESC LIMIT 1"
      ).get();

      if (!campaign) {
        console.log(`No active campaign for inbound from ${fromPhone}, dropping`);
        return;
      }

      const r = db.prepare(
        "INSERT INTO conversations (contact_id, campaign_id, status) VALUES (?, ?, 'ai')"
      ).run(contact.id, campaign.id);
      conversation = db.prepare('SELECT * FROM conversations WHERE id = ?').get(r.lastInsertRowid);
    }

    // Persist inbound message
    db.prepare(`
      INSERT INTO messages (conversation_id, direction, body, sender, linq_message_id)
      VALUES (?, 'inbound', ?, 'contact', ?)
    `).run(conversation.id, messageText, linqMessageId);

    db.prepare("UPDATE conversations SET last_message_at = datetime('now') WHERE id = ?")
      .run(conversation.id);

    // Update reply count on campaign
    db.prepare('UPDATE campaigns SET reply_count = reply_count + 1 WHERE id = ?')
      .run(conversation.campaign_id);

    console.log(`Inbound from ${fromPhone}: "${messageText}" → conv#${conversation.id}`);

    // If human owns this conversation, don't auto-reply
    if (conversation.status === 'human') {
      console.log(`Conv#${conversation.id} is human-owned, skipping AI`);
      return;
    }

    // Trigger AI pipeline async (Phase 5 will fill this in)
    setImmediate(() => triggerAI(conversation.id, contact, messageText));

  } catch (err) {
    console.error('Webhook error:', err.message);
  }
});

async function triggerAI(conversationId, contact, inboundText) {
  try {
    const db = getDb();
    const conversation = db.prepare('SELECT * FROM conversations WHERE id = ?').get(conversationId);
    if (!conversation || conversation.status === 'human') return;

    const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(conversation.campaign_id);

    const conversationHistory = db.prepare(
      'SELECT direction, body FROM messages WHERE conversation_id = ? ORDER BY sent_at ASC'
    ).all(conversationId);

    const { reply, should_escalate, confidence } = await generateReply({
      campaignSystemPrompt: campaign?.system_prompt || null,
      conversationHistory,
      inboundText,
    });

    const escalate = should_escalate || confidence < 0.7;

    db.prepare(`
      INSERT INTO messages (conversation_id, direction, body, sender, ai_confidence, ai_should_escalate)
      VALUES (?, 'outbound', ?, 'ai', ?, ?)
    `).run(conversationId, reply, confidence, escalate ? 1 : 0);

    db.prepare("UPDATE conversations SET last_message_at = datetime('now') WHERE id = ?")
      .run(conversationId);

    if (escalate) {
      db.prepare("UPDATE conversations SET status = 'pending', flagged = 1 WHERE id = ?")
        .run(conversationId);
      console.log(`Conv#${conversationId} escalated (confidence=${confidence}, should_escalate=${should_escalate})`);
      return;
    }

    await sendSMS(contact.phone_number, reply, contact.linq_chat_id);
    console.log(`AI reply sent to ${contact.phone_number}: "${reply}"`);

  } catch (err) {
    console.error(`AI pipeline error for conv#${conversationId}:`, err.message);
  }
}

module.exports = router;
