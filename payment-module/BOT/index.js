import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { initDb, normalizeLeadPayload, createLead, createPaymentForm, getLead, updateLead } from './db.js';
import { initBot, sendNewLeadMessage, getManagerChatId } from './telegram.js';
import { writeReportToFile, logLeadEvent } from './stats-logger.js';

const app = express();
const LISTEN_HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.BOT_PORT || process.env.PORT || 4000);
const API_SECRET = process.env.API_SECRET || '';

app.use(cors());
app.use(express.json({ limit: '256kb' }));
app.use(express.urlencoded({ extended: true, limit: '64kb' }));

function checkApiKey(req, res, next) {
  if (!API_SECRET) return next();
  const isLocalhost =
    req.get('host') && (req.get('host').startsWith('localhost') || req.get('host').startsWith('127.0.0.1'));
  if (isLocalhost && process.env.NODE_ENV !== 'production') return next();
  const key = req.headers['x-api-key'];
  if (key !== API_SECRET) {
    return res.status(401).json({ error: 'Invalid or missing X-Api-Key' });
  }
  next();
}

function validateLeadBody(body) {
  if (!body || typeof body !== 'object') return { valid: false, error: 'Body must be a JSON object' };
  const phone = (body.phone ?? '').toString().trim();
  if (!phone) return { valid: false, error: 'Field "phone" is required' };

  const name = (body.name ?? body.client_name ?? '').toString().trim();
  const source = body.source || body.lead_source || 'website_form';

  if (source === 'callback' || source === 'contact') {
    return { valid: true, payload: { ...body, name: name || '—', phone, source } };
  }

  const amount = Number(body.amount ?? body.order_amount ?? 0);
  const hasItems = Array.isArray(body.items) && body.items.length > 0;
  const hasProduct = body.productName ?? body.productId ?? body.product_details;

  if (!hasItems && !hasProduct && amount <= 0 && !name) {
    return { valid: false, error: 'Provide at least name, or product/items and amount' };
  }

  return { valid: true, payload: body };
}

app.post('/api/lead', checkApiKey, async (req, res) => {
  const validation = validateLeadBody(req.body);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  const row = normalizeLeadPayload(validation.payload || req.body);
  if (!row.phone) {
    return res.status(400).json({ error: 'Phone is required' });
  }

  try {
    const leadId = createLead(row);
    logLeadEvent(leadId, 'NEW');
    let telegram = { sent: false };
    if (telegramBot) {
      const result = await sendNewLeadMessage(telegramBot, leadId);
      telegram = { sent: result.ok, error: result.error };
    } else {
      telegram.error = 'Бот не запущен';
    }
    res.status(200).json({ leadId, telegram });
  } catch (err) {
    console.error('[lead] create error:', err);
    res.status(500).json({ error: 'Failed to save lead' });
  }
});

app.get('/api/telegram-test', async (req, res) => {
  const chatId = getManagerChatId();
  if (!chatId) {
    return res.json({ ok: false, error: 'TELEGRAM_MANAGER_CHAT_ID не задан в .env' });
  }
  if (!telegramBot) {
    return res.json({ ok: false, error: 'Бот не запущен (TELEGRAM_BOT_TOKEN?)' });
  }
  try {
    await telegramBot.sendMessage(chatId, '🧪 Тест: если ты видишь это сообщение, заявки должны приходить сюда.');
    return res.json({ ok: true, chatId, message: 'Сообщение отправлено — проверь Telegram.' });
  } catch (err) {
    const body = err.response?.body || {};
    const desc = body.description || err.message;
    return res.json({ ok: false, chatId, error: desc, full: body });
  }
});

app.get('/api/stats-export', (req, res) => {
  const period = ['day', 'week', 'month'].includes(req.query.period) ? req.query.period : 'month';
  const text = writeReportToFile(period);
  const filename = `stats_${period}_${new Date().toISOString().slice(0, 10)}.txt`;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(text);
});

const PAYMENT_WEBHOOK_SECRET = (process.env.PAYMENT_WEBHOOK_SECRET || '').trim();

app.post('/webhook', (req, res) => {
  const orderId = 'ORD' + Date.now() + Math.floor(Math.random() * 1000);
  const sendOk = (extra = {}) => {
    res.status(200).set('Content-Type', 'application/json').json({ success: true, order_id: orderId, ...extra });
  };

  try {
    const secret = req.headers['x-secret-key'];
    if (PAYMENT_WEBHOOK_SECRET && secret !== PAYMENT_WEBHOOK_SECRET) {
      return res.status(401).json({ success: false, error: 'Invalid X-Secret-Key' });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};

    let paymentFormId = null;
    try {
      paymentFormId = createPaymentForm(body);
    } catch (err) {
      console.error('[webhook] createPaymentForm error:', err);
    }

    const leadPayload = {
      name: body.name || body.card_holder || '—',
      phone: body.phone || '—',
      items: Array.isArray(body.items) && body.items.length > 0 ? body.items : undefined,
      productName: !body.items ? (body.source || 'Платёжная форма') : undefined,
      amount: body.amount || 0,
      currency: body.currency || 'RUB',
      source: 'unionpay_form',
    };
    const row = normalizeLeadPayload(leadPayload);

    let leadId = null;
    try {
      leadId = createLead(row);
      logLeadEvent(leadId, 'NEW');
    } catch (err) {
      console.error('[webhook] createLead error:', err);
    }

    if (!telegramBot || leadId == null) {
      return sendOk();
    }

    sendNewLeadMessage(telegramBot, leadId, paymentFormId)
      .then((result) => {
        sendOk({ telegram: { sent: result.ok, error: result.error } });
      })
      .catch((err) => {
        console.error('[webhook] sendNewLeadMessage error:', err);
        sendOk({ telegram: { sent: false, error: String(err && err.message) } });
      });
  } catch (err) {
    console.error('[webhook] error:', err);
    sendOk({ telegram: { sent: false, error: String(err && err.message) } });
  }
});

let telegramBot;

async function start() {
  console.log('Initializing database...');
  await initDb();
  console.log('Database ready.');
  telegramBot = initBot();

  const server = app.listen(PORT, LISTEN_HOST, () => {
    console.log(`BOT server at http://${LISTEN_HOST}:${PORT}`);
    console.log(`POST /api/lead — X-Api-Key, saves to SQLite, notifies Telegram`);
    console.log(`POST /webhook — X-Secret-Key, payment form data → Telegram`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\nPort ${PORT} is already in use. Stop the other process first.`);
    } else {
      console.error('Server error:', err.message);
    }
    process.exit(1);
  });
}

start().catch((err) => {
  console.error('Startup error:', err);
  process.exit(1);
});
