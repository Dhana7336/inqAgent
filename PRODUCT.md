# inqAgent — AI-Powered SMS Operations & Engagement Platform

> Built on Linq's SMS infrastructure. Designed for real engagement.

---

## Overview

**inqAgent** is an intelligent SMS engagement platform that transforms one-way message blasts into two-way AI-driven conversations. It sits on top of Linq's messaging APIs and turns every reply into an opportunity — automatically handling responses, routing to humans when needed, and giving operators a real-time dashboard to monitor and intervene.

This is not a bulk-SMS tool. It's a conversational operations layer.

---

## Problem

Most SMS platforms treat messaging as one-directional. Businesses send campaigns, contacts reply, and those replies go nowhere — or pile up in an inbox no one manages. The result: leads go cold, questions go unanswered, and engagement drops.

**inqAgent solves this by closing the loop.**

---

## Solution

A web application that:

1. Lets operators compose and send SMS campaigns via Linq's outbound API
2. Listens to replies via Linq's inbound webhook
3. Routes each reply to an AI agent that drafts a contextual, on-brand response
4. Flags edge cases (angry users, complex questions, opt-outs) for human review
5. Lets a human operator take over any conversation with one click
6. Shows everything in a live dashboard — campaigns, contacts, conversation threads, AI activity

---

## Core Features

### 1. Campaign Management
- Create campaigns with a message template and contact list
- Send immediately or schedule
- Track delivery status per contact (sent / delivered / failed)
- View reply rate and engagement metrics per campaign

### 2. Inbound Webhook Handler
- Receives all incoming SMS replies via Linq webhook
- Matches reply to the originating campaign and contact
- Persists message thread per contact
- Triggers AI response pipeline automatically

### 3. AI Auto-Response Engine
- Sends each inbound message + conversation history to Claude (Anthropic API)
- System prompt is configurable per campaign (tone, product context, escalation rules)
- Generates a reply and sends it back via Linq outbound API
- Logs the AI action with confidence score and reasoning

### 4. Human Takeover
- Operator can "claim" any conversation from the dashboard
- Once claimed, AI is silenced for that thread
- Operator types replies directly — sent via Linq outbound API
- Operator can release conversation back to AI at any time
- Conversations are color-coded: 🟢 AI active / 🟡 Pending review / 🔴 Human owned

### 5. Real-Time Dashboard
- Live feed of all active conversations (WebSocket or polling)
- Campaign list with send stats
- Conversation thread view (SMS-style, like iMessage)
- AI response log with ability to approve/reject before send (optional mode)
- Flagged conversations queue (escalated by AI)

---

## Technical Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Browser (React)                       │
│   Dashboard │ Campaign Builder │ Conversation View           │
└────────────────────────┬────────────────────────────────────┘
                         │ REST + WebSocket
┌────────────────────────▼────────────────────────────────────┐
│                    Backend (Node.js / Express)               │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐   │
│  │ Campaign API │  │ Webhook      │  │ Conversation API │   │
│  │ /campaigns   │  │ /webhook/sms │  │ /conversations   │   │
│  └──────┬───────┘  └──────┬───────┘  └────────┬─────────┘   │
│         │                 │                   │              │
│  ┌──────▼─────────────────▼───────────────────▼──────────┐  │
│  │                   Core Services                        │  │
│  │  MessageService │ AIService │ ContactService           │  │
│  └──────────────────────────┬───────────────────────────┘   │
│                              │                               │
│  ┌───────────────────────────▼───────────────────────────┐  │
│  │                    Database (SQLite / Postgres)        │  │
│  │  campaigns │ contacts │ messages │ conversations       │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────┬───────────────────────────┬───────────────────┘
              │                           │
┌─────────────▼──────────┐   ┌────────────▼───────────────────┐
│    Linq SMS API         │   │      Anthropic Claude API       │
│  Outbound: send SMS     │   │  AI auto-response generation    │
│  Inbound: webhook push  │   │  Escalation detection           │
└─────────────────────────┘   └────────────────────────────────┘
```

---

## Data Models

### Campaign
```
id, name, message_template, status (draft/sent/scheduled),
created_at, sent_at, contact_count, reply_count
```

### Contact
```
id, phone_number, name, tags[], opted_out, created_at
```

### Conversation
```
id, contact_id, campaign_id, status (ai/pending/human),
assigned_to (operator), last_message_at, flagged
```

### Message
```
id, conversation_id, direction (inbound/outbound),
body, sender (ai/human/system), sent_at, linq_message_id
```

---

## AI Agent Design

Each inbound message triggers the following pipeline:

```
Inbound SMS received
       │
       ▼
Load conversation history
       │
       ▼
Build prompt:
  - System: campaign context + tone + escalation rules
  - History: last N messages in thread
  - User: new inbound message
       │
       ▼
Call Claude API
       │
       ▼
Parse response:
  - reply_text
  - should_escalate (boolean)
  - confidence (0-1)
       │
  ┌────▼────────────────────────────────┐
  │ should_escalate OR confidence < 0.7 │
  └────┬──────────────────┬─────────────┘
       │ YES              │ NO
       ▼                  ▼
Flag conversation    Send reply via
for human review     Linq outbound API
```

The agent operates as a decision layer, not just a responder — deciding whether to reply, escalate, or defer based on context, confidence, and conversation state.

### Default System Prompt Template
```
You are a helpful SMS assistant for [Company]. 
Keep replies under 160 characters when possible.
Be friendly, direct, and on-brand.
If the user seems frustrated, confused, or asks something outside your knowledge, 
set should_escalate: true.
Always respond as JSON: { "reply": "...", "should_escalate": false, "confidence": 0.9 }
```

---

## API Surface (Backend)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/campaigns` | Create a campaign |
| GET | `/api/campaigns` | List all campaigns |
| POST | `/api/campaigns/:id/send` | Send campaign to contacts |
| GET | `/api/conversations` | List all conversations |
| GET | `/api/conversations/:id` | Get thread for a conversation |
| POST | `/api/conversations/:id/reply` | Human sends a reply |
| POST | `/api/conversations/:id/takeover` | Human claims conversation |
| POST | `/api/conversations/:id/release` | Release back to AI |
| POST | `/webhook/sms` | Linq inbound webhook receiver |
| GET | `/api/dashboard` | Aggregate stats for dashboard |

---

## Webhook Integration (Linq Inbound)

Linq will POST to our `/webhook/sms` endpoint on every inbound reply:

```json
{
  "from": "+15551234567",
  "to": "+15559876543",
  "body": "Yes, I'm interested!",
  "messageId": "linq_msg_abc123",
  "timestamp": "2026-04-25T10:30:00Z"
}
```

Our handler:
1. Validates the request (token/signature)
2. Looks up the contact by `from` number
3. Finds or creates their conversation
4. Persists the inbound message
5. Triggers the AI pipeline (async)
6. Returns `200 OK` immediately (Linq expects fast ACK)

---

## Tech Stack

| Layer | Choice | Reason |
|-------|--------|--------|
| Frontend | React + Vite + Tailwind | Fast to build, clean UI |
| Backend | Node.js + Express | Lightweight, great for webhook handlers |
| Database | SQLite (dev) / Postgres (prod) | Simple schema, easy to migrate |
| AI | Anthropic Claude API | Best instruction-following for SMS context |
| SMS | Linq API | Required (outbound + inbound) |
| Realtime | Server-Sent Events or polling | Keeps it simple, no infra overhead |
| Auth | Simple API key or session (no OAuth needed for demo) | Scoped to demo use |

---

## UI Screens

### 1. Dashboard (Home)
- Total messages sent today
- Active conversations
- AI vs Human response split
- Flagged conversations requiring attention

### 2. Campaigns
- List of campaigns with status badges
- "New Campaign" button → name, message body, upload contacts
- Send button with confirmation

### 3. Conversations
- Split-pane: list on left, thread on right
- Status indicator per conversation (AI / Pending / Human)
- "Take Over" and "Release to AI" buttons
- Human reply input at bottom (when in takeover mode)
- AI response shown with confidence + "Edit & Send" option (optional)

### 4. Contacts
- List of all contacts with phone, name, opt-out status
- Import via CSV

---

## MVP Scope (What We're Building)

| Feature | In Scope |
|---------|----------|
| Campaign create + send | ✅ |
| Linq outbound API integration | ✅ |
| Linq inbound webhook | ✅ |
| AI auto-response (Claude) | ✅ |
| Human takeover | ✅ |
| Conversation dashboard | ✅ |
| Contact import (CSV or manual) | ✅ |
| Scheduling / delayed sends | ❌ (post-MVP) |
| Analytics / charts | ❌ (post-MVP) |
| Multi-user auth | ❌ (post-MVP) |
| Opt-out management (STOP) | ✅ basic |

---

## Outcomes

| Metric | Target |
|--------|--------|
| Manual reply handling | Reduced by 60–80% |
| Response time | Minutes → seconds |
| Campaign reply engagement | 2–3x increase |
| Reply coverage | 100% (no dropped leads) |

---

## Why This Impresses Linq

- **Uses their full API surface** — not just outbound, but webhook-driven inbound too
- **Demonstrates real product thinking** — AI + human handoff is a real workflow teams need
- **Webhook-driven, async architecture** — shows understanding of event-driven systems
- **AI orchestration** — not just calling an API, but building a stateful agent loop
- **Clean, focused scope** — built in days, not weeks; shows prioritization judgment

---

## Development Phases

### Phase 1 — Backend Foundation
- Express server + SQLite schema
- Linq outbound API integration
- `/webhook/sms` handler
- Campaign and contact models

### Phase 2 — AI Pipeline
- Claude API integration
- Conversation state machine (ai / pending / human)
- Auto-response loop
- Escalation detection

### Phase 3 — Frontend
- React app with Tailwind
- Dashboard, Campaigns, Conversations screens
- Human takeover UI
- Real-time conversation updates

### Phase 4 — Polish
- End-to-end test with real Linq number
- Error handling + retry logic
- README with setup instructions

---

*inqAgent — turning SMS replies into relationships.*
