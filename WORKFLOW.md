# inqAgent — Build Workflow

> Step-by-step development plan. Work top to bottom. Test before moving on.

---

## Phase 1 — Project Scaffold

**Goal:** Empty folders → running servers with no errors.

- [ ] Step 1.1 — Init `backend/` with `npm init`, install Express, SQLite, dotenv, cors
- [ ] Step 1.2 — Init `frontend/` with Vite + React + Tailwind
- [ ] Step 1.3 — Create `backend/src/index.js` — Express server on port 3001, health check route `GET /health`
- [ ] Step 1.4 — Create `frontend/src/App.jsx` — placeholder with "inqAgent" text
- [ ] Step 1.5 — Verify: `curl localhost:3001/health` returns `{ ok: true }`, browser shows frontend

---

## Phase 2 — Database Schema

**Goal:** SQLite DB with all 4 tables created and seeded.

- [ ] Step 2.1 — Create `backend/src/db.js` — SQLite connection + `initDB()` function
- [ ] Step 2.2 — Create tables: `campaigns`, `contacts`, `conversations`, `messages`
- [ ] Step 2.3 — Seed script: insert 1 sample campaign + 3 sample contacts
- [ ] Step 2.4 — Verify: open DB with `sqlite3` CLI, confirm tables and seed data exist

---

## Phase 3 — Backend API Routes

**Goal:** All REST endpoints respond with correct data shapes.

- [ ] Step 3.1 — `POST /api/campaigns` — create campaign
- [ ] Step 3.2 — `GET /api/campaigns` — list campaigns
- [ ] Step 3.3 — `POST /api/campaigns/:id/send` — mark as sent, stub Linq outbound call
- [ ] Step 3.4 — `GET /api/conversations` — list conversations
- [ ] Step 3.5 — `GET /api/conversations/:id` — get full message thread
- [ ] Step 3.6 — `POST /api/conversations/:id/reply` — human sends reply
- [ ] Step 3.7 — `POST /api/conversations/:id/takeover` — claim conversation
- [ ] Step 3.8 — `POST /api/conversations/:id/release` — release to AI
- [ ] Step 3.9 — `GET /api/dashboard` — aggregate stats
- [ ] Step 3.10 — Verify: test all routes with `curl` or Postman

---

## Phase 4 — Linq Integration + Inbound Webhook

**Goal:** Real SMS in and out before touching the AI or UI. If Linq breaks, catch it here.

- [ ] Step 4.1 — Add `LINQ_API_KEY` and `LINQ_PHONE_NUMBER` to `.env`
- [ ] Step 4.2 — Create `backend/src/services/linqService.js` — `sendSMS(to, body)` using real Linq outbound API
- [ ] Step 4.3 — `POST /webhook/sms` — validate request, look up contact by `from` number, persist inbound message
- [ ] Step 4.4 — Find or create conversation for that contact + campaign
- [ ] Step 4.5 — Return `200 OK` immediately, trigger AI pipeline async (stub for now)
- [ ] Step 4.6 — Expose `/webhook/sms` via `ngrok` (or similar) and register URL in Linq dashboard
- [ ] Step 4.7 — Verify: send a real SMS to your Linq number → webhook fires → message saved in DB → stub reply sends back via `linqService.sendSMS`

---

## Phase 5 — AI Pipeline (Claude Integration)

**Goal:** Inbound message → Claude → auto-reply or escalation.

- [ ] Step 5.1 — Install Anthropic SDK (`@anthropic-ai/sdk`)
- [ ] Step 5.2 — Create `backend/src/services/aiService.js` — builds prompt, calls Claude, parses JSON response
- [ ] Step 5.3 — Parse Claude response: `{ reply, should_escalate, confidence }`
- [ ] Step 5.4 — If `should_escalate` or `confidence < 0.7` → flag conversation, set status `pending`
- [ ] Step 5.5 — Otherwise → send reply via Linq outbound API stub, set status `ai`
- [ ] Step 5.6 — Log AI action to `messages` table with `sender: ai`
- [ ] Step 5.7 — Verify: trigger webhook, confirm AI response appears in DB

---

## Phase 6 — Frontend Routing & Layout

**Goal:** React app with 4 screens, nav working.

- [ ] Step 6.1 — Install `react-router-dom`
- [ ] Step 6.2 — Create layout shell: sidebar nav with links to Dashboard, Campaigns, Conversations, Contacts
- [ ] Step 6.3 — Stub pages: `Dashboard.jsx`, `Campaigns.jsx`, `Conversations.jsx`, `Contacts.jsx`
- [ ] Step 6.4 — Verify: clicking nav links loads correct page, no console errors

---

## Phase 7 — Dashboard Screen

**Goal:** Live stats from `GET /api/dashboard`.

- [ ] Step 7.1 — Fetch and display: messages sent today, active conversations, AI vs human split, flagged count
- [ ] Step 7.2 — Auto-refresh every 10 seconds
- [ ] Step 7.3 — Verify: stats update after triggering a webhook

---

## Phase 8 — Campaigns Screen

**Goal:** Create and send a campaign from the UI.

- [ ] Step 8.1 — List campaigns with status badges (draft / sent)
- [ ] Step 8.2 — "New Campaign" form: name + message body + contact list
- [ ] Step 8.3 — "Send" button with confirmation dialog → calls `POST /api/campaigns/:id/send`
- [ ] Step 8.4 — Verify: create campaign in UI, send it, see status change

---

## Phase 9 — Conversations Screen

**Goal:** Split-pane view with full takeover flow.

- [ ] Step 9.1 — Left pane: conversation list with status color indicators (AI / Pending / Human)
- [ ] Step 9.2 — Right pane: SMS-style message thread for selected conversation
- [ ] Step 9.3 — "Take Over" button → calls `POST /api/conversations/:id/takeover`, enables reply input
- [ ] Step 9.4 — "Release to AI" button → calls `POST /api/conversations/:id/release`
- [ ] Step 9.5 — Human reply input (shown only in takeover mode) → calls `POST /api/conversations/:id/reply`
- [ ] Step 9.6 — Verify: full takeover flow works end-to-end in UI

---

## Phase 10 — Contacts Screen

**Goal:** View and import contacts.

- [ ] Step 10.1 — List all contacts: name, phone, opt-out status
- [ ] Step 10.2 — CSV import: parse file client-side, POST contacts to backend
- [ ] Step 10.3 — Verify: import a CSV, confirm contacts appear in list and DB

---

## Phase 11 — Polish & Launch

**Goal:** Production-ready, no rough edges.

- [ ] Step 12.1 — Error handling on all API routes (try/catch, proper status codes)
- [ ] Step 12.2 — Loading states and error messages in the UI
- [ ] Step 12.3 — `.env.example` with all required keys documented
- [ ] Step 12.4 — `README.md` with setup, run, and test instructions
- [ ] Step 12.5 — Final end-to-end test: campaign → contact replies → AI responds → human takes over