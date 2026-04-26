const OpenAI = require('openai');

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const HISTORY_WINDOW = 10;

const DEFAULT_SYSTEM_PROMPT = `You are a helpful SMS assistant for a business.
Keep replies short — under 160 characters when possible (one SMS).
Be friendly, concise, and professional.`;

async function generateReply({ campaignSystemPrompt, conversationHistory, inboundText }) {
  const systemPrompt = campaignSystemPrompt || DEFAULT_SYSTEM_PROMPT;

  const systemWithInstructions = `${systemPrompt}

IMPORTANT: You must respond with a JSON object on a single line. No markdown, no code block, just raw JSON:
{"reply": "<your SMS reply here>", "should_escalate": false, "confidence": 0.95}

Rules:
- reply: the SMS message to send back (under 160 chars ideally)
- should_escalate: true if the contact is angry, confused, asking something you can't answer, or needs a human
- confidence: 0.0–1.0 how confident you are in this reply`;

  const messages = [{ role: 'system', content: systemWithInstructions }];

  const recentHistory = conversationHistory.slice(-HISTORY_WINDOW);
  for (const msg of recentHistory) {
    messages.push({
      role: msg.direction === 'outbound' ? 'assistant' : 'user',
      content: msg.body,
    });
  }

  const lastMsg = messages[messages.length - 1];
  if (!lastMsg || lastMsg.role !== 'user' || lastMsg.content !== inboundText) {
    messages.push({ role: 'user', content: inboundText });
  }

  const response = await client.chat.completions.create({
    model: 'gpt-4o-mini',
    max_tokens: 256,
    messages,
  });

  const raw = response.choices[0]?.message?.content?.trim() || '';

  try {
    const parsed = JSON.parse(raw);
    const reply = String(parsed.reply || '').trim();
    const should_escalate = Boolean(parsed.should_escalate);
    const confidence = typeof parsed.confidence === 'number' ? parsed.confidence : 1.0;

    // Empty reply with no escalation flag is a model failure — escalate
    if (!reply && !should_escalate) {
      console.warn('AI returned empty reply without escalation flag, escalating');
      return { reply: '', should_escalate: true, confidence: 0 };
    }

    return { reply, should_escalate, confidence };
  } catch {
    // LLM returned non-JSON — don't guess, escalate to human review
    console.warn(`AI response not parseable, escalating. Raw: "${raw.slice(0, 120)}"`);
    return { reply: '', should_escalate: true, confidence: 0 };
  }
}

module.exports = { generateReply };
