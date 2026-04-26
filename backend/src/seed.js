require('dotenv').config();
const { initDB, getDb } = require('./db');

initDB();
const db = getDb();

const existingCampaign = db.prepare('SELECT id FROM campaigns WHERE name = ?').get('Welcome Campaign');
if (existingCampaign) {
  console.log('Seed data already exists, skipping.');
  process.exit(0);
}

const insertCampaign = db.prepare(`
  INSERT INTO campaigns (name, message_template, status, system_prompt)
  VALUES (?, ?, ?, ?)
`);

const campaign = insertCampaign.run(
  'Welcome Campaign',
  'Hey {{name}}! Thanks for joining. Reply anytime with questions.',
  'draft',
  'You are a friendly SMS assistant for inqAgent. Keep replies under 160 characters. Be helpful and concise. If the user seems frustrated or asks something complex, set should_escalate: true.'
);

const insertContact = db.prepare(`
  INSERT OR IGNORE INTO contacts (phone_number, name) VALUES (?, ?)
`);

insertContact.run('+15550001111', 'Alice Johnson');
insertContact.run('+15550002222', 'Bob Smith');
insertContact.run('+15550003333', 'Carol Williams');

console.log(`Seeded: campaign #${campaign.lastInsertRowid} + 3 contacts`);
