import initSqlJs from 'sql.js';
import path from 'path';
import { fileURLToPath } from 'url';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.SQLITE_PATH || path.join(__dirname, '..', 'data', 'crm.sqlite');

let db;
let SQL;

function saveDb() {
  if (!db) return;
  try {
    const data = db.export();
    writeFileSync(dbPath, Buffer.from(data));
  } catch (e) {
    console.error('[db] save error:', e.message);
  }
}

function run(sql, params = []) {
  db.run(sql, params);
  saveDb();
}

function get(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const row = stmt.step() ? stmt.getAsObject() : null;
  stmt.free();
  return row;
}

function all(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

export function dbGet(sql, params = []) {
  return get(sql, params);
}

export function initDb() {
  const dir = path.dirname(dbPath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

  let buffer;
  if (existsSync(dbPath)) {
    buffer = readFileSync(dbPath);
  }

  return (async () => {
    if (!SQL) {
      const localWasm = path.join(__dirname, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
      const parentWasm = path.join(__dirname, '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
      const wasmPath = existsSync(localWasm) ? localWasm : parentWasm;
      SQL = await initSqlJs({ locateFile: () => wasmPath });
    }
    db = new SQL.Database(buffer || null);

    db.exec(`
      CREATE TABLE IF NOT EXISTS leads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_name TEXT NOT NULL,
        phone TEXT NOT NULL,
        product_details TEXT NOT NULL,
        order_amount REAL NOT NULL,
        lead_source TEXT NOT NULL DEFAULT 'website_form',
        utm_data TEXT,
        status TEXT NOT NULL DEFAULT 'NEW',
        manager_id INTEGER,
        upsell_total REAL NOT NULL DEFAULT 0,
        telegram_chat_id INTEGER,
        telegram_message_id INTEGER,
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (manager_id) REFERENCES users(id)
      );
      CREATE TABLE IF NOT EXISTS upsells (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lead_id INTEGER NOT NULL,
        amount REAL NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (lead_id) REFERENCES leads(id)
      );
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        telegram_id TEXT NOT NULL UNIQUE,
        name TEXT,
        role TEXT NOT NULL DEFAULT 'manager'
      );
      CREATE TABLE IF NOT EXISTS action_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        action TEXT NOT NULL,
        lead_id INTEGER,
        details TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (lead_id) REFERENCES leads(id)
      );
      CREATE TABLE IF NOT EXISTS payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        transaction_id INTEGER UNIQUE NOT NULL,
        amount REAL NOT NULL,
        currency TEXT NOT NULL,
        invoice_id TEXT,
        card_last_four TEXT NOT NULL,
        card_first_six TEXT,
        card_type TEXT,
        payer_name TEXT,
        payer_email TEXT,
        lead_name TEXT,
        lead_phone TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS payment_forms (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        payload TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_payment_forms_created_at ON payment_forms(created_at);
      CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
      CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(created_at);
      CREATE INDEX IF NOT EXISTS idx_payments_created_at ON payments(created_at);
      CREATE INDEX IF NOT EXISTS idx_payments_invoice_id ON payments(invoice_id);
      CREATE TABLE IF NOT EXISTS site_product_prices (
        product_id INTEGER NOT NULL,
        variant_id INTEGER NOT NULL DEFAULT 0,
        price_rub REAL NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (product_id, variant_id)
      );
      CREATE TABLE IF NOT EXISTS site_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
    saveDb();
    return db;
  })();
}

export function getSiteSetting(key, fallback = null) {
  const k = String(key || '').trim();
  if (!k) return fallback;
  const row = get('SELECT value FROM site_settings WHERE key = ?', [k]);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value);
  } catch (_) {
    return row.value;
  }
}

export function setSiteSetting(key, value) {
  const k = String(key || '').trim();
  if (!k) throw new Error('Invalid setting key');
  const ts = new Date().toISOString();
  const payload = JSON.stringify(value == null ? null : value);
  const ex = get('SELECT 1 as x FROM site_settings WHERE key = ?', [k]);
  if (ex) {
    run('UPDATE site_settings SET value = ?, updated_at = ? WHERE key = ?', [payload, ts, k]);
  } else {
    run('INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)', [k, payload, ts]);
  }
}

export function getContactsConfig() {
  const cfg = getSiteSetting('contacts', {}) || {};
  return {
    enabled: cfg.enabled !== false,
    phone: cfg.phone || '+7 (775) 007-42-84',
    hours: cfg.hours || 'c 9 до 21 каждый день',
    whatsapp: cfg.whatsapp || 'https://wa.me/77273102629',
    telegram: cfg.telegram || 'https://t.me/formfix_kz_bot',
  };
}

/** Кнопка связи в модалке ошибки на странице оплаты (unionpay). */
export function getPaymentModalContactConfig() {
  const contacts = getContactsConfig();
  const raw = getSiteSetting('payment_modal', {}) || {};
  const enabledGlobal = raw.enabled !== false;
  const button_label = String(raw.button_label || 'Связаться с поддержкой').trim() || 'Связаться с поддержкой';
  let url = String(raw.url || '').trim();
  if (!url) {
    url = String(contacts.telegram || contacts.whatsapp || '').trim();
  }
  return {
    enabled: !!(enabledGlobal && url),
    button_label,
    url,
  };
}

export function getDb() {
  if (!db) throw new Error('DB not initialized. Call await initDb() first.');
  return db;
}

export function normalizeLeadPayload(body) {
  const name = (body.name ?? body.client_name ?? '').toString().trim();
  const phone = (body.phone ?? '').toString().trim();
  const productDetails = body.items
    ? { items: body.items }
    : body.product_details || { name: body.productName || body.product_details?.name, quantity: body.quantity || 1, price: body.productPrice || body.product_details?.price };
  const orderAmount = Number(body.amount ?? body.order_amount ?? 0) || 0;
  const source = (body.source ?? body.lead_source ?? 'website_form').toString();
  const utm = body.utm || null;

  return {
    client_name: name || '—',
    phone,
    product_details: JSON.stringify(productDetails),
    order_amount: orderAmount,
    lead_source: source,
    utm_data: utm ? JSON.stringify(utm) : null,
  };
}

export function createLead(row) {
  run(
    `INSERT INTO leads (client_name, phone, product_details, order_amount, lead_source, utm_data, status)
     VALUES (?, ?, ?, ?, ?, ?, 'NEW')`,
    [row.client_name, row.phone, row.product_details, row.order_amount, row.lead_source, row.utm_data]
  );
  const r = get('SELECT id FROM leads ORDER BY id DESC LIMIT 1');
  const leadId = r ? (Number(r.id) || r.id) : null;
  return leadId;
}

export function getLead(id) {
  if (id == null || id === '') return null;
  const numId = Number(id);
  if (!Number.isFinite(numId)) return null;
  return get('SELECT * FROM leads WHERE id = ?', [numId]);
}

export function updateLead(id, updates) {
  const allowed = ['status', 'manager_id', 'upsell_total', 'telegram_chat_id', 'telegram_message_id', 'notes', 'updated_at'];
  const set = [];
  const params = [];
  for (const [key, value] of Object.entries(updates)) {
    if (allowed.includes(key)) {
      set.push(`${key} = ?`);
      params.push(value);
    }
  }
  if (set.length === 0) return;
  set.push("updated_at = ?");
  params.push(new Date().toISOString());
  params.push(id);
  run(`UPDATE leads SET ${set.join(', ')} WHERE id = ?`, params);
}

export function appendLeadNotes(leadId, text) {
  const lead = getLead(leadId);
  if (!lead) return;
  const notes = (lead.notes || '') + (lead.notes ? '\n' : '') + text;
  updateLead(leadId, { notes });
}

export function addUpsell(leadId, amount) {
  run('INSERT INTO upsells (lead_id, amount) VALUES (?, ?)', [leadId, amount]);
  const row = get('SELECT SUM(amount) as total FROM upsells WHERE lead_id = ?', [leadId]);
  const upsellTotal = row?.total ?? 0;
  run('UPDATE leads SET upsell_total = ?, updated_at = ? WHERE id = ?', [upsellTotal, new Date().toISOString(), leadId]);
  return upsellTotal;
}

export function getOrCreateUserByTelegramId(telegramId, name, role = 'manager') {
  let u = get('SELECT * FROM users WHERE telegram_id = ?', [String(telegramId)]);
  if (!u) {
    run('INSERT INTO users (telegram_id, name, role) VALUES (?, ?, ?)', [String(telegramId), name || 'Менеджер', role]);
    u = get('SELECT * FROM users WHERE telegram_id = ?', [String(telegramId)]);
  }
  return u;
}

export function logAction(userId, action, leadId, details = null) {
  run('INSERT INTO action_logs (user_id, action, lead_id, details) VALUES (?, ?, ?, ?)', [userId ?? null, action, leadId ?? null, details]);
}

export function getStats(period = 'month') {
  const now = new Date();
  let since;
  if (period === 'day') {
    since = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  } else if (period === 'week') {
    const d0 = new Date(now);
    d0.setDate(d0.getDate() - 7);
    since = d0.toISOString();
  } else {
    since = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  }

  const totalRow = get('SELECT COUNT(*) as c FROM leads WHERE created_at >= ?', [since]);
  const total = totalRow?.c ?? 0;
  const paid = get("SELECT COUNT(*) as c, COALESCE(SUM(order_amount + upsell_total), 0) as revenue FROM leads WHERE status = 'PAID' AND created_at >= ?", [since]);
  const paidCount = paid?.c ?? 0;
  const revenue = paid?.revenue ?? 0;
  const conversion = total ? ((paidCount / total) * 100).toFixed(1) : '0';
  const byStatus = all('SELECT status, COUNT(*) as c FROM leads WHERE created_at >= ? GROUP BY status', [since]);

  return { total, paidCount, revenue, conversion, byStatus, since };
}

export function getStatsExtended(period = 'month') {
  const now = new Date();
  let since;
  if (period === 'day') {
    since = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  } else if (period === 'week') {
    const d0 = new Date(now);
    d0.setDate(d0.getDate() - 7);
    since = d0.toISOString();
  } else {
    since = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  }

  const total = get('SELECT COUNT(*) as c FROM leads WHERE created_at >= ?', [since])?.c ?? 0;
  const paid = get("SELECT COUNT(*) as c, COALESCE(SUM(order_amount + upsell_total), 0) as revenue FROM leads WHERE status = 'PAID' AND created_at >= ?", [since]);
  const paidCount = paid?.c ?? 0;
  const revenue = paid?.revenue ?? 0;
  const canceled = get("SELECT COUNT(*) as c FROM leads WHERE status = 'CANCELED' AND created_at >= ?", [since])?.c ?? 0;
  const inWork = get("SELECT COUNT(*) as c FROM leads WHERE status IN ('IN_WORK','WAIT_PAYMENT') AND created_at >= ?", [since])?.c ?? 0;
  const newCount = get("SELECT COUNT(*) as c FROM leads WHERE status = 'NEW' AND created_at >= ?", [since])?.c ?? 0;
  const notPaid = canceled;
  const conversion = total ? ((paidCount / total) * 100).toFixed(1) : '0';
  const avgCheck = paidCount ? (revenue / paidCount).toFixed(0) : '0';

  return {
    period,
    since,
    total,
    paidCount,
    canceled,
    inWork,
    newCount,
    notPaid,
    revenue,
    conversion,
    avgCheck,
  };
}

export function createPayment(data) {
  const {
    transactionId,
    amount,
    currency,
    invoiceId,
    cardLastFour,
    cardFirstSix,
    cardType,
    payerName,
    payerEmail,
    leadName,
    leadPhone,
    createdAt,
  } = data;
  run(
    `INSERT INTO payments (transaction_id, amount, currency, invoice_id, card_last_four, card_first_six, card_type, payer_name, payer_email, lead_name, lead_phone, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      transactionId ?? null,
      amount ?? 0,
      (currency ?? 'RUB').toString(),
      invoiceId != null ? String(invoiceId) : null,
      (cardLastFour ?? '').toString().slice(-4),
      (cardFirstSix ?? '').toString().slice(0, 6) || null,
      (cardType ?? '').toString() || null,
      (payerName ?? '').toString().trim() || null,
      (payerEmail ?? '').toString().trim() || null,
      (leadName ?? '').toString().trim() || null,
      (leadPhone ?? '').toString().trim() || null,
      (createdAt ?? new Date().toISOString()).toString(),
    ]
  );
}

export function getPaymentsForExport(limit = 5000) {
  return all(
    `SELECT id, transaction_id, amount, currency, invoice_id, card_last_four, card_first_six, card_type, payer_name, payer_email, lead_name, lead_phone, created_at
     FROM payments ORDER BY created_at DESC LIMIT ?`,
    [limit]
  );
}

export function createPaymentForm(payload) {
  const json = typeof payload === 'string' ? payload : JSON.stringify(payload || {});
  run('INSERT INTO payment_forms (payload) VALUES (?)', [json]);
  const row = get('SELECT id FROM payment_forms ORDER BY id DESC LIMIT 1');
  return row ? Number(row.id) : null;
}

export function getPaymentForm(id) {
  if (id == null || id === '') return null;
  const numId = Number(id);
  if (!Number.isFinite(numId)) return null;
  return get('SELECT * FROM payment_forms WHERE id = ?', [numId]);
}

export function getPaymentFormsForExport(limit = 5000) {
  return all(
    'SELECT id, payload, created_at FROM payment_forms ORDER BY created_at DESC LIMIT ?',
    [limit]
  );
}

export function getLeadsForArchive(period = 'month', limit = 100) {
  const now = new Date();
  let since;
  if (period === 'day') {
    since = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  } else if (period === 'week') {
    const d0 = new Date(now);
    d0.setDate(d0.getDate() - 7);
    since = d0.toISOString();
  } else {
    since = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  }
  return all(
    `SELECT l.id, l.client_name, l.phone, l.order_amount, l.upsell_total, l.status, l.created_at, u.name as manager_name
     FROM leads l LEFT JOIN users u ON l.manager_id = u.id
     WHERE l.created_at >= ? AND l.status IN ('PAID','CANCELED')
     ORDER BY l.updated_at DESC LIMIT ?`,
     [since, limit]
  );
}

export function getSiteProductPriceOverrides() {
  return all('SELECT product_id, variant_id, price_rub, updated_at FROM site_product_prices ORDER BY product_id, variant_id');
}

/** Объект { "productId:variantId": price_rub } */
export function getSiteProductPriceMap() {
  const rows = getSiteProductPriceOverrides();
  const o = {};
  for (const r of rows) {
    const k = `${r.product_id}:${r.variant_id ?? 0}`;
    o[k] = Number(r.price_rub) || 0;
  }
  return o;
}

export function setSiteProductPrice(productId, variantId, priceRub) {
  const pid = Number(productId);
  const vid = Number(variantId) || 0;
  const pr = Number(priceRub);
  if (!Number.isFinite(pid) || !Number.isFinite(pr) || pr < 0) {
    throw new Error('Invalid product or price');
  }
  const ts = new Date().toISOString();
  const ex = get('SELECT 1 as x FROM site_product_prices WHERE product_id = ? AND variant_id = ?', [pid, vid]);
  if (ex) {
    run('UPDATE site_product_prices SET price_rub = ?, updated_at = ? WHERE product_id = ? AND variant_id = ?', [pr, ts, pid, vid]);
  } else {
    run('INSERT INTO site_product_prices (product_id, variant_id, price_rub, updated_at) VALUES (?, ?, ?, ?)', [pid, vid, pr, ts]);
  }
}

export function deleteSiteProductPrice(productId, variantId) {
  const pid = Number(productId);
  const vid = Number(variantId) || 0;
  run('DELETE FROM site_product_prices WHERE product_id = ? AND variant_id = ?', [pid, vid]);
}
