const express = require('express');
const router = express.Router();
const { getDb } = require('../db');

// GET /api/dashboard
router.get('/', (_req, res) => {
  const db = getDb();

  const totalSentToday = db.prepare(`
    SELECT COUNT(*) AS count FROM messages
    WHERE direction = 'outbound' AND date(sent_at) = date('now')
  `).get().count;

  const activeConversations = db.prepare(`
    SELECT COUNT(*) AS count FROM conversations WHERE status != 'human'
  `).get().count;

  const humanOwned = db.prepare(`
    SELECT COUNT(*) AS count FROM conversations WHERE status = 'human'
  `).get().count;

  const flagged = db.prepare(`
    SELECT COUNT(*) AS count FROM conversations WHERE flagged = 1
  `).get().count;

  const aiMessages = db.prepare(`
    SELECT COUNT(*) AS count FROM messages WHERE sender = 'ai'
  `).get().count;

  const humanMessages = db.prepare(`
    SELECT COUNT(*) AS count FROM messages WHERE sender = 'human'
  `).get().count;

  const recentConversations = db.prepare(`
    SELECT
      c.id, c.status, c.flagged, c.last_message_at,
      co.name AS contact_name, co.phone_number,
      ca.name AS campaign_name
    FROM conversations c
    JOIN contacts co ON co.id = c.contact_id
    JOIN campaigns ca ON ca.id = c.campaign_id
    ORDER BY c.last_message_at DESC, c.created_at DESC
    LIMIT 5
  `).all();

  res.json({
    total_sent_today: totalSentToday,
    active_conversations: activeConversations,
    human_owned: humanOwned,
    flagged,
    ai_messages: aiMessages,
    human_messages: humanMessages,
    recent_conversations: recentConversations,
  });
});

module.exports = router;
