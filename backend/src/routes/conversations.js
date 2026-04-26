const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { sendSMS } = require('../services/linqService');

// GET /api/conversations
router.get('/', (_req, res) => {
  const db = getDb();
  const conversations = db.prepare(`
    SELECT
      c.*,
      co.name AS contact_name,
      co.phone_number,
      ca.name AS campaign_name,
      (SELECT body FROM messages WHERE conversation_id = c.id ORDER BY sent_at DESC LIMIT 1) AS last_message
    FROM conversations c
    JOIN contacts co ON co.id = c.contact_id
    JOIN campaigns ca ON ca.id = c.campaign_id
    ORDER BY c.last_message_at DESC, c.created_at DESC
  `).all();
  res.json(conversations);
});

// GET /api/conversations/:id
router.get('/:id', (req, res) => {
  const db = getDb();
  const conversation = db.prepare(`
    SELECT
      c.*,
      co.name AS contact_name,
      co.phone_number,
      ca.name AS campaign_name
    FROM conversations c
    JOIN contacts co ON co.id = c.contact_id
    JOIN campaigns ca ON ca.id = c.campaign_id
    WHERE c.id = ?
  `).get(req.params.id);

  if (!conversation) return res.status(404).json({ error: 'Conversation not found' });

  const messages = db.prepare(`
    SELECT * FROM messages WHERE conversation_id = ? ORDER BY sent_at ASC
  `).all(req.params.id);

  res.json({ ...conversation, messages });
});

// POST /api/conversations/:id/reply  (human sends a message)
router.post('/:id/reply', (req, res) => {
  const { body } = req.body;
  if (!body) return res.status(400).json({ error: 'body is required' });

  const db = getDb();
  const conversation = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.id);
  if (!conversation) return res.status(404).json({ error: 'Conversation not found' });
  if (conversation.status !== 'human') {
    return res.status(400).json({ error: 'Conversation is not in human mode. Use /takeover first.' });
  }

  const result = db.prepare(`
    INSERT INTO messages (conversation_id, direction, body, sender)
    VALUES (?, 'outbound', ?, 'human')
  `).run(conversation.id, body);

  db.prepare(`UPDATE conversations SET last_message_at = datetime('now') WHERE id = ?`)
    .run(conversation.id);

  const message = db.prepare('SELECT * FROM messages WHERE id = ?').get(result.lastInsertRowid);

  // Send via Linq outbound API (fire and forget — don't block the response)
  const contact = db.prepare('SELECT * FROM contacts WHERE id = ?').get(conversation.contact_id);
  sendSMS(contact.phone_number, body, contact.linq_chat_id).catch(err =>
    console.error(`Linq send failed for conv#${conversation.id}:`, err.message)
  );

  res.json(message);
});

// POST /api/conversations/:id/takeover
router.post('/:id/takeover', (req, res) => {
  const db = getDb();
  const conversation = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.id);
  if (!conversation) return res.status(404).json({ error: 'Conversation not found' });

  db.prepare(`UPDATE conversations SET status = 'human', flagged = 0 WHERE id = ?`)
    .run(req.params.id);

  const updated = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.id);
  res.json(updated);
});

// POST /api/conversations/:id/release
router.post('/:id/release', (req, res) => {
  const db = getDb();
  const conversation = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.id);
  if (!conversation) return res.status(404).json({ error: 'Conversation not found' });

  db.prepare(`UPDATE conversations SET status = 'ai', assigned_to = NULL WHERE id = ?`)
    .run(req.params.id);

  const updated = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.id);
  res.json(updated);
});

module.exports = router;
