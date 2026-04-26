const { getDb } = require('./db');
const { sendSMS } = require('./services/linqService');

// In-process lock — prevents setInterval overlap if a run takes > 60s
let running = false;

async function checkScheduledCampaigns() {
  if (running) {
    console.log('Scheduler: previous run still in progress, skipping');
    return;
  }
  running = true;

  try {
    const db = getDb();

    // Recover campaigns stuck in 'sending' for > 5 min (crash mid-run)
    db.prepare(`
      UPDATE campaigns SET status = 'draft'
      WHERE status = 'sending'
        AND sent_at IS NULL
        AND scheduled_at < datetime('now', '-5 minutes')
    `).run();

    // Find all due campaigns
    const due = db.prepare(`
      SELECT * FROM campaigns
      WHERE status = 'draft'
        AND scheduled_at IS NOT NULL
        AND scheduled_at <= datetime('now')
        AND scheduled_contact_ids IS NOT NULL
    `).all();

    for (const campaign of due) {
      // Atomic claim — UPDATE only succeeds if status is still 'draft'
      // If two runs overlap or server restarts, only one will get changes=1
      const claim = db.prepare(`
        UPDATE campaigns SET status = 'sending'
        WHERE id = ? AND status = 'draft'
          AND scheduled_at IS NOT NULL
          AND scheduled_at <= datetime('now')
      `).run(campaign.id);

      if (claim.changes === 0) {
        console.log(`Campaign #${campaign.id} already claimed — skipping`);
        continue;
      }

      try {
        await fireCampaign(db, campaign);
      } catch (err) {
        // Roll back to draft so the next run can retry
        db.prepare(`UPDATE campaigns SET status = 'draft' WHERE id = ?`).run(campaign.id);
        console.error(`Scheduled campaign #${campaign.id} failed, rolled back:`, err.message);
      }
    }
  } finally {
    running = false;
  }
}

async function fireCampaign(db, campaign) {
  const contactIds = JSON.parse(campaign.scheduled_contact_ids || '[]');

  const contacts = contactIds
    .map(id => db.prepare('SELECT * FROM contacts WHERE id = ? AND opted_out = 0').get(id))
    .filter(Boolean);

  if (!contacts.length) {
    db.prepare(`
      UPDATE campaigns
      SET status = 'sent', sent_at = datetime('now'),
          scheduled_at = NULL, scheduled_contact_ids = NULL
      WHERE id = ?
    `).run(campaign.id);
    console.log(`Campaign #${campaign.id} had no eligible contacts — marked sent`);
    return;
  }

  const insertConversation = db.prepare(`
    INSERT OR IGNORE INTO conversations (contact_id, campaign_id, status)
    VALUES (?, ?, 'ai')
  `);
  const insertMessage = db.prepare(`
    INSERT INTO messages (conversation_id, direction, body, sender)
    VALUES (?, 'outbound', ?, 'system')
  `);

  const convMap = db.transaction(contacts => {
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
  })(contacts);

  // Mark sent only after DB work is committed
  db.prepare(`
    UPDATE campaigns
    SET status = 'sent', sent_at = datetime('now'),
        contact_count = contact_count + ?,
        scheduled_at = NULL, scheduled_contact_ids = NULL
    WHERE id = ?
  `).run(contacts.length, campaign.id);

  console.log(`Scheduled campaign #${campaign.id} "${campaign.name}" fired → ${contacts.length} contacts`);

  // Fire SMS after DB is settled (fire-and-forget)
  for (const { contact, body } of convMap) {
    sendSMS(contact.phone_number, body, contact.linq_chat_id)
      .then(({ chat_id }) => {
        if (!contact.linq_chat_id && chat_id) {
          getDb().prepare('UPDATE contacts SET linq_chat_id = ? WHERE id = ?')
            .run(chat_id, contact.id);
        }
      })
      .catch(err =>
        console.error(`Scheduled SMS failed for ${contact.phone_number}:`, err.message)
      );
  }
}

module.exports = { checkScheduledCampaigns };
