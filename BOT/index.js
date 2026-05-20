import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { existsSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import {
  initDb,
  normalizeLeadPayload,
  createLead,
  createPaymentForm,
  getLead,
  updateLead,
  getSiteProductPriceMap,
  getContactsConfig,
  getPaymentModalContactConfig,
} from './db.js';
import { initBot, sendNewLeadMessage, sendPaymentFormMessage, getManagerChatId } from './telegram.js';
import { writeReportToFile, logLeadEvent } from './stats-logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = path.resolve(path.join(__dirname, '..', 'formfix.kz'));
const MIRROR_ROOT = path.resolve(path.join(__dirname, '..'));
const STATIC_INSALES_ROOT = path.join(MIRROR_ROOT, 'static.insales-cdn.com');
const RADIS_ROOT = path.join(MIRROR_ROOT, 'radis.io');
const FONTS_GOOGLEAPIS_ROOT = path.join(MIRROR_ROOT, 'fonts.googleapis.com');
const DELIVERY_PHOTOS_ROOT = path.join(MIRROR_ROOT, 'dostavka_foto');

const app = express();
const PORT = process.env.PORT || 4000;
const API_SECRET = process.env.API_SECRET || '';
const CORS_ORIGIN = (process.env.CORS_ORIGIN || '').trim();
const PUBLIC_API_BASE = (process.env.PUBLIC_API_BASE || '').trim();
const KZT_TO_RUB = Number(process.env.KZT_TO_RUB) || 0.2;

/** Слайды/вкладки доставки: города РК и KZ-перевозчики → РФ */
function patchDeliveryKzToRuHtml(html) {
  let out = String(html || '');
  if (
    !/Алматы|Астана|Шымкент|Казпочта|Яндекс Доставка по Алматы|Қазақстан|Алматы бойынша|бүкіл Қазақстан/i.test(
      out
    )
  ) {
    return out;
  }
  out = out.replace(/Яндекс Доставка по Алматы/gi, 'Яндекс Доставка по Москве');
  out = out.replace(/Экспресс-доставка по Алматы/gi, 'Экспресс-доставка по Москве');
  out = out.replace(/Доставка по Алматы за/gi, 'Доставка по Москве за');
  out = out.replace(/Доставим по Алматы/gi, 'Доставим по Москве');
  out = out.replace(/по Алматы за 4 часа/gi, 'по Москве за 4 часа');
  out = out.replace(/Экспресс-жеткізу\s+Алматы\s+бойынша/gi, 'Экспресс-жеткізу Мәскеу бойынша');
  out = out.replace(/Алматы бойынша/gi, 'Мәскеу бойынша');
  out = out.replace(/бүкіл Қазақстан бойынша/gi, 'бүкіл Ресей бойынша');
  out = out.replace(/Курьерская доставка по всему Казахстану/gi, 'Курьерская доставка по всей России');
  out = out.replace(/Быстро доставим заказ по всему Казахстану/gi, 'Быстро доставим заказ по всей России');
  out = out.replace(
    /Курьером или в отделение:\s*Казпочта,\s*DPD,\s*DHL/gi,
    'Курьером или в пункт выдачи: СДЭК, DPD, FedEx'
  );
  out = out.replace(/Казпочта,\s*DPD,\s*DHL/gi, 'СДЭК, DPD, FedEx');
  out = out.replace(/Курьером или в отделение:/gi, 'Курьером или в пункт выдачи:');
  out = out.replace(/г\.\s*Алматы/gi, 'г. Москва');
  out = out.replace(/(?<![а-яёА-ЯЁ])Астана(?![а-яёА-ЯЁ])/g, 'Санкт-Петербург');
  out = out.replace(/(?<![а-яёА-ЯЁ])Шымкент(?![а-яёА-ЯЁ])/g, 'Казань');
  return out;
}

app.use(
  cors(
    CORS_ORIGIN
      ? {
          origin: CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean),
          credentials: true,
        }
      : {}
  )
);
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

app.get('/api/price-overrides', (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getSiteProductPriceMap());
  } catch (err) {
    console.error('[price-overrides]', err);
    res.status(500).json({ error: 'Failed to read prices' });
  }
});

app.get('/api/site-settings', (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      contacts: getContactsConfig(),
      payment_modal: getPaymentModalContactConfig(),
    });
  } catch (err) {
    console.error('[site-settings]', err);
    res.status(500).json({ error: 'Failed to read settings' });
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

function handleUnionpayPaymentWebhook(req, res) {
  const orderId = 'ORD' + Date.now() + Math.floor(Math.random() * 1000);
  const sendOk = (extra = {}) => {
    res.status(200).set('Content-Type', 'application/json').json({ success: true, order_id: orderId, ...extra });
  };

  try {
    const secret = req.headers['x-secret-key'];
    const apiKey = req.headers['x-api-key'];
    const isLocalhost =
      req.get('host') && (req.get('host').startsWith('localhost') || req.get('host').startsWith('127.0.0.1'));
    const secretValid = !PAYMENT_WEBHOOK_SECRET || secret === PAYMENT_WEBHOOK_SECRET;
    const apiKeyValid = !!API_SECRET && apiKey === API_SECRET;
    const allowLocalDevNoSecret = !!isLocalhost && process.env.NODE_ENV !== 'production';
    if (!secretValid && !apiKeyValid && !allowLocalDevNoSecret) {
      return res.status(401).json({ success: false, error: 'Invalid webhook secret' });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};

    let paymentFormId = null;
    try {
      paymentFormId = createPaymentForm(body);
    } catch (err) {
      console.error('[webhook] createPaymentForm error:', err);
    }

    // Отправляем "сырой" платёж владельцу/админам как резервный канал.
    if (telegramBot && paymentFormId != null) {
      sendPaymentFormMessage(telegramBot, body, paymentFormId).catch((err) => {
        console.error('[webhook] sendPaymentFormMessage error:', err && err.message ? err.message : err);
      });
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
}

app.post('/webhook', handleUnionpayPaymentWebhook);
app.post('/payment-webhook', handleUnionpayPaymentWebhook);

// Убираем страницу "Реквизиты компании"
app.get(['/page/company-details.html', '/page/company-details__q_73132a0e16.html', '/page/company-details__q_6e9986e5d5.html'], (req, res) => {
  res.status(404).type('html').send('<!doctype html><meta charset=\"utf-8\"><title>404</title><h1>404</h1>');
});

// Убираем страницу "Блог"
app.get(['/blogs/blog.html', '/blogs/blog__q_73132a0e16.html', '/blogs/blog__q_6e9986e5d5.html'], (req, res) => {
  res.status(404).type('html').send('<!doctype html><meta charset=\"utf-8\"><title>404</title><h1>404</h1>');
});

// Страница «успешной оплаты» отключена: только модалка ошибки на форме оплаты
app.get(['/thankyou-cart.html', '/thankyou-cart'], (req, res) => {
  res.redirect(302, '/cart_items.html');
});

function sanitizeMirrorImageUrl(raw) {
  if (!raw) return '';
  let s = String(raw).replace(/&lt;/g, '<').split('<')[0].split(',')[0].split(/\s+/)[0].trim();
  s = s.replace(/^['"]+|['"]+$/g, '').replace(/@webp$/i, '');
  if (!s || s.includes('CollectionImage::LiquidDropClass')) return '';
  return s;
}

function fixCollectionImagePlaceholders(html) {
  let out = String(html || '');
  // 1) Верхние иконки коллекций (coll-slide)
  out = out.replace(/<a class="coll-slide"[\s\S]*?<\/a>/gi, (anchor) => {
    if (!anchor.includes('CollectionImage::LiquidDropClass')) return anchor;
    const srcset = anchor.match(/<source[^>]+srcset="([^"]+)"/i);
    const src = sanitizeMirrorImageUrl(srcset && srcset[1] ? srcset[1] : '');
    if (!src) return anchor;
    return anchor.replace(/(<img\b[^>]*\bsrc=")([^"]*)(")/i, `$1${src}$3`);
  });
  // 2) Карточки товаров (form.card)
  out = out.replace(/<form class="card"[\s\S]*?<\/form>/gi, (form) => {
    if (!form.includes('CollectionImage::LiquidDropClass') && !/\/served_assets\/slavyanka\/img\.png/i.test(form)) return form;
    const srcset = form.match(/<source[^>]+srcset="([^"]+)"/i);
    const src = sanitizeMirrorImageUrl(srcset && srcset[1] ? srcset[1] : '');
    if (!src) return form;
    return form.replace(/(<img\b[^>]*\bsrc=")([^"]*)(")/i, `$1${src}$3`);
  });
  // 3) Жёстко фиксируем иконку "Топперы" как на оригинале.
  out = out.replace(
    /(<a class="coll-slide"[^>]+href="[^"]*toppery[^"]*"[\s\S]*?<source[^>]+srcset=")([^"]+)(")/gi,
    '$1https://static.insales-cdn.com/r/kV3Ubf6Jwjg/rs:fit:300:300:1/plain/images/collections/1/5233/97121393/large_toppers-formfix-category.png@webp$3'
  );
  out = out.replace(
    /(<a class="coll-slide"[^>]+href="[^"]*toppery[^"]*"[\s\S]*?<img[^>]+src=")([^"]+)(")/gi,
    '$1https://static.insales-cdn.com/r/kV3Ubf6Jwjg/rs:fit:300:300:1/plain/images/collections/1/5233/97121393/large_toppers-formfix-category.png$3'
  );
  return out;
}

function buildFormfixInjectSnippet() {
  const apiBase = PUBLIC_API_BASE || '';
  const apiKey = API_SECRET || '';
  const paymentPage = (process.env.PAYMENT_PAGE_PATH || '/served_assets/payment/unionpay-payment.html').trim();
  const cfg = JSON.stringify({
    baseUrl: apiBase,
    apiKey,
    currency: 'RUB',
    kztToRub: KZT_TO_RUB,
    paymentPagePath: paymentPage,
  });
  return (
    `<script>window.__FORMFIX_API__=${cfg};<\/script>` +
    `<link rel="stylesheet" href="/served_assets/formfix-cart.css">` +
    `<script defer src="/served_assets/formfix-cart.js"><\/script>`
  );
}

function resolveSiteHtmlPath(urlPath) {
  const decoded = decodeURIComponent((urlPath || '/').split('?')[0]);
  let rel = decoded === '/' ? 'index.html' : decoded.replace(/^\//, '');
  if (rel.endsWith('/')) rel += 'index.html';
  if (!rel.endsWith('.html')) return null;
  if (rel.includes('..')) return null;
  const abs = path.resolve(SITE_ROOT, rel);
  const rootResolved = path.resolve(SITE_ROOT);
  if (!abs.startsWith(rootResolved + path.sep) && abs !== rootResolved) return null;
  return abs;
}

function htmlInjectMiddleware(req, res, next) {
  if (req.method !== 'GET') return next();
  const abs = resolveSiteHtmlPath(req.path);
  if (!abs || !existsSync(abs)) return next();
  try {
    let html = readFileSync(abs, 'utf8');
    if (req.path.includes('/served_assets/payment/')) {
      const inj = `<script>window.__FORMFIX_PAYMENT_SECRET__=${JSON.stringify(PAYMENT_WEBHOOK_SECRET)};<\/script>`;
      if (!html.includes('__FORMFIX_PAYMENT_SECRET__')) {
        html = html.replace('<head>', `<head>${inj}`);
      }
      return res.type('html').send(html);
    }
    const marker = 'formfix-cart.js';
    if (!html.includes(marker)) {
      html = html.replace('</body>', `${buildFormfixInjectSnippet()}</body>`);
    }
    html = patchDeliveryKzToRuHtml(html);
    // Адаптация под RU-сегмент: Казахстан -> Россия (только если есть в HTML)
    if (/Казахстан/i.test(html)) {
      html = html
        .replace(/Казахстанский тенге/gi, 'Российский рубль')
        .replace(/Казахстанский/gi, 'Российский')
        .replace(/по всему Казахстану/gi, 'по всей России')
        .replace(/по Казахстану/gi, 'по России')
        .replace(/в Казахстане/gi, 'в России')
        .replace(/из Казахстана/gi, 'из России')
        .replace(/в Казахстан/gi, 'в Россию')
        .replace(/Казахстану/gi, 'России')
        .replace(/Казахстана/gi, 'России')
        .replace(/Казахстане/gi, 'России')
        .replace(/Казахстаном/gi, 'Россией')
        .replace(/Казахстан/gi, 'Россия');
    }
    if (/^\/collection\/[^/]+(?:__q_[a-f0-9]+)?\.html$/i.test(req.path)) {
      html = fixCollectionImagePlaceholders(html);
    }
    res.type('html').send(html);
  } catch (err) {
    next(err);
  }
}

// Раздаём “зеркальные” директории, которые в HTML идут как /static.insales-cdn.com/...
if (existsSync(STATIC_INSALES_ROOT)) {
  app.use('/static.insales-cdn.com', express.static(STATIC_INSALES_ROOT, { fallthrough: true }));
}
if (existsSync(RADIS_ROOT)) {
  app.use('/radis.io', express.static(RADIS_ROOT, { fallthrough: true }));
}
if (existsSync(FONTS_GOOGLEAPIS_ROOT)) {
  app.use('/fonts.googleapis.com', express.static(FONTS_GOOGLEAPIS_ROOT, { fallthrough: true }));
}
if (existsSync(DELIVERY_PHOTOS_ROOT)) {
  app.use('/dostavka_foto', express.static(DELIVERY_PHOTOS_ROOT, { fallthrough: true }));
}

// Некоторые скрипты темы дергают этот endpoint; отдаем безопасный пустой ответ, чтобы не было 404.
app.get('/front_api/cart.json', (req, res) => {
  res.json({
    item_count: 0,
    items: [],
    total_price: 0,
    items_price: 0,
    total_discount: 0,
    cart_lines_count: 0,
  });
});

app.use(htmlInjectMiddleware);
app.use(express.static(SITE_ROOT, { index: false }));

let telegramBot;

async function start() {
  console.log('Initializing database...');
  await initDb();
  console.log('Database ready.');
  telegramBot = initBot();

  const server = app.listen(PORT, () => {
    console.log(`BOT server at http://localhost:${PORT}`);
    console.log(`Static site: ${SITE_ROOT}`);
    console.log(`GET /api/price-overrides — цены для сайта (₽), правка в боте: /setprice`);
    console.log(`KZT_TO_RUB=${KZT_TO_RUB} (конвертация цен в корзине с витрины в тенге)`);
    console.log(`POST /api/lead — X-Api-Key, saves to SQLite, notifies Telegram`);
    console.log(`POST /webhook, POST /payment-webhook — UnionPay форма → SQLite + Telegram`);
    console.log(`Оплата: GET ${(process.env.PAYMENT_PAGE_PATH || '/served_assets/payment/unionpay-payment.html').trim()}`);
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
