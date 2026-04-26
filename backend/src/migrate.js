require('dotenv').config();
const { initDB, getDb } = require('./db');

initDB();
const db = getDb();

// Add linq_chat_id to contacts if not present
const cols = db.prepare("PRAGMA table_info(contacts)").all().map(c => c.name);

if (!cols.includes('linq_chat_id')) {
  db.exec("ALTER TABLE contacts ADD COLUMN linq_chat_id TEXT");
  console.log('Added linq_chat_id to contacts');
} else {
  console.log('linq_chat_id already exists, skipping');
}
