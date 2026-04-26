require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { initDB } = require('./db');
const { checkScheduledCampaigns } = require('./scheduler');

initDB();

// Check for due scheduled campaigns every 60 seconds
checkScheduledCampaigns();
setInterval(checkScheduledCampaigns, 60 * 1000);

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
// Capture raw body so the webhook handler can verify HMAC signatures
app.use(express.json({
  verify: (_req, _res, buf) => { _req.rawBody = buf; },
}));

app.get('/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.use('/api/campaigns', require('./routes/campaigns'));
app.use('/api/conversations', require('./routes/conversations'));
app.use('/api/contacts', require('./routes/contacts'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/webhook/sms', require('./routes/webhook'));

app.listen(PORT, () => {
  console.log(`inqAgent backend running on port ${PORT}`);
});
