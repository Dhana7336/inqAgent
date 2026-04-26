const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { sendSMS } = require('../services/linqService');

// GET /api/campaigns
router.get('/', (_req, res) => {
  const db = getDb();
  const campaigns = db.prepare(`
    SELECT * FROM campaigns ORDER BY created_at DESC
  `).all();
  res.json(campaigns);
});

// POST /api/campaigns
router.post('/', (req, res) => {
  const { name, message_template, system_prompt, scheduled_at, contact_ids } = req.body;
  if (!name || !message_template) {
    return res.status(400).json({ error: 'name and message_template are required' });
  }
  if (scheduled_at && (!contact_ids || !contact_ids.length)) {
    return res.status(400).json({ error: 'contact_ids are required when scheduling a campaign' });
  }

  const db = getDb();
  const result = db.prepare(`
    INSERT INTO campaigns (name, message_template, system_prompt, scheduled_at, scheduled_contact_ids)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    name,
    message_template,
    system_prompt || null,
    scheduled_at || null,
    contact_ids?.length ? JSON.stringify(contact_ids) : null
  );

  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(campaign);
});

// PUT /api/campaigns/:id
router.put('/:id', (req, res) => {
  const db = getDb();
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

  const { name, message_template, system_prompt, scheduled_at, contact_ids } = req.body;
  if (!name || !message_template) {
    return res.status(400).json({ error: 'name and message_template are required' });
  }

  db.prepare(`
    UPDATE campaigns SET name = ?, message_template = ?, system_prompt = ?,
    scheduled_at = ?, scheduled_contact_ids = ? WHERE id = ?
  `).run(
    name, message_template, system_prompt || null,
    scheduled_at || null,
    contact_ids?.length ? JSON.stringify(contact_ids) : null,
    req.params.id
  );

  const updated = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
  res.json(updated);
});

// POST /api/campaigns/:id/send  (works for both draft and resend)
router.post('/:id/send', (req, res) => {
  const db = getDb();
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

  const { contact_ids } = req.body;
  if (!contact_ids || !contact_ids.length) {
    return res.status(400).json({ error: 'contact_ids array is required' });
  }

  const contacts = contact_ids.map(id =>
    db.prepare('SELECT * FROM contacts WHERE id = ? AND opted_out = 0').get(id)
  ).filter(Boolean);

  if (!contacts.length) {
    return res.status(400).json({ error: 'No valid contacts found' });
  }

  // Create conversations + stub outbound messages for each contact
  const insertConversation = db.prepare(`
    INSERT OR IGNORE INTO conversations (contact_id, campaign_id, status)
    VALUES (?, ?, 'ai')
  `);
  const insertMessage = db.prepare(`
    INSERT INTO messages (conversation_id, direction, body, sender)
    VALUES (?, 'outbound', ?, 'system')
  `);

  const sendMany = db.transaction((contacts) => {
    const map = [];
    for (const contact of contacts) {
      const body = campaign.message_template.replace('{{name}}', contact.name || 'there');
      const conv = insertConversation.run(contact.id, campaign.id);
      const convId = conv.lastInsertRowid ||
        db.prepare('SELECT id FROM conversations WHERE contact_id = ? AND campaign_id = ?')
          .get(contact.id, campaign.id).id;
      insertMessage.run(convId, body);
      map.push({ contact, body });
    }
    return map;
  });

  const convMap = sendMany(contacts);

  db.prepare(`
    UPDATE campaigns SET status = 'sent', sent_at = datetime('now'),
    contact_count = contact_count + ? WHERE id = ?
  `).run(contacts.length, campaign.id);

  const updated = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(campaign.id);
  res.json({ campaign: updated, sent_to: contacts.length });

  // Fire SMS via Linq after responding (fire-and-forget)
  setImmediate(() => {
    for (const { contact, body } of convMap) {
      sendSMS(contact.phone_number, body, contact.linq_chat_id).then(({ chat_id }) => {
        if (!contact.linq_chat_id && chat_id) {
          getDb().prepare('UPDATE contacts SET linq_chat_id = ? WHERE id = ?').run(chat_id, contact.id);
        }
      }).catch(err =>
        console.error(`Campaign SMS failed for ${contact.phone_number}:`, err.message)
      );
    }
  });
});

module.exports = router;
