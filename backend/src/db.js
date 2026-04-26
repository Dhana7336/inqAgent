const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, '../../data/inqagent.db');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

function initDB() {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      message_template TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      system_prompt TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      sent_at TEXT,
      contact_count INTEGER DEFAULT 0,
      reply_count INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone_number TEXT NOT NULL UNIQUE,
      name TEXT,
      tags TEXT DEFAULT '[]',
      opted_out INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contact_id INTEGER NOT NULL REFERENCES contacts(id),
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id),
      status TEXT NOT NULL DEFAULT 'ai',
      assigned_to TEXT,
      last_message_at TEXT,
      flagged INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id),
      direction TEXT NOT NULL,
      body TEXT NOT NULL,
      sender TEXT NOT NULL,
      sent_at TEXT NOT NULL DEFAULT (datetime('now')),
      linq_message_id TEXT,
      ai_confidence REAL,
      ai_should_escalate INTEGER
    );
  `);

  // Migrations — add columns that didn't exist in the original schema
  const campaignCols = db.prepare('PRAGMA table_info(campaigns)').all().map(c => c.name);
  if (!campaignCols.includes('scheduled_at'))
    db.exec('ALTER TABLE campaigns ADD COLUMN scheduled_at TEXT');
  if (!campaignCols.includes('scheduled_contact_ids'))
    db.exec('ALTER TABLE campaigns ADD COLUMN scheduled_contact_ids TEXT');

  const contactCols = db.prepare('PRAGMA table_info(contacts)').all().map(c => c.name);
  if (!contactCols.includes('linq_chat_id'))
    db.exec('ALTER TABLE contacts ADD COLUMN linq_chat_id TEXT');

  // Partial unique index — enforces deduplication on inbound Linq message IDs
  // NULL values (AI/human/system messages) are exempt from the constraint
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_linq_message_id
    ON messages(linq_message_id)
    WHERE linq_message_id IS NOT NULL;
  `);

  console.log('DB initialized');
  return db;
}

module.exports = { getDb, initDB };
