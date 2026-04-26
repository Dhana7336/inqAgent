const express = require('express');
const router = express.Router();
const { getDb } = require('../db');

// GET /api/contacts
router.get('/', (_req, res) => {
  const db = getDb();
  const contacts = db.prepare('SELECT * FROM contacts ORDER BY created_at DESC').all();
  res.json(contacts);
});

// POST /api/contacts  (single or bulk)
router.post('/', (req, res) => {
  const db = getDb();
  const items = Array.isArray(req.body) ? req.body : [req.body];

  const insert = db.prepare(`
    INSERT OR IGNORE INTO contacts (phone_number, name, tags)
    VALUES (?, ?, ?)
  `);

  const insertMany = db.transaction((items) => {
    const results = [];
    for (const item of items) {
      if (!item.phone_number) continue;
      const r = insert.run(
        item.phone_number,
        item.name || null,
        item.tags ? JSON.stringify(item.tags) : '[]'
      );
      if (r.lastInsertRowid) {
        results.push(db.prepare('SELECT * FROM contacts WHERE id = ?').get(r.lastInsertRowid));
      }
    }
    return results;
  });

  const created = insertMany(items);
  res.status(201).json(created);
});

// PUT /api/contacts/:id
router.put('/:id', (req, res) => {
  const db = getDb();
  const contact = db.prepare('SELECT * FROM contacts WHERE id = ?').get(req.params.id);
  if (!contact) return res.status(404).json({ error: 'Contact not found' });

  const { name, phone_number } = req.body;
  db.prepare('UPDATE contacts SET name = ?, phone_number = ? WHERE id = ?').run(
    name !== undefined ? name : contact.name,
    phone_number || contact.phone_number,
    req.params.id
  );

  const updated = db.prepare('SELECT * FROM contacts WHERE id = ?').get(req.params.id);
  res.json(updated);
});

// DELETE /api/contacts/:id
router.delete('/:id', (req, res) => {
  const db = getDb();
  const contact = db.prepare('SELECT * FROM contacts WHERE id = ?').get(req.params.id);
  if (!contact) return res.status(404).json({ error: 'Contact not found' });

  db.prepare('DELETE FROM contacts WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// POST /api/contacts/:id/optout
router.post('/:id/optout', (req, res) => {
  const db = getDb();
  db.prepare('UPDATE contacts SET opted_out = 1 WHERE id = ?').run(req.params.id);
  const contact = db.prepare('SELECT * FROM contacts WHERE id = ?').get(req.params.id);
  if (!contact) return res.status(404).json({ error: 'Contact not found' });
  res.json(contact);
});

module.exports = router;
