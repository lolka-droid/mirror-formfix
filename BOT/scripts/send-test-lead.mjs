/**
 * Имитация заказов с сайта: отправляет тестовые заявки на API,
 * чтобы в Telegram пришли уведомления с кнопками.
 *
 * Запуск: node scripts/send-test-lead.mjs   — отправляет все 3 заказа по очереди
 *         node scripts/send-test-lead.mjs 1 — только заказ 1 (матрасы)
 *         node scripts/send-test-lead.mjs 2 — только заказ 2 (одеяло)
 *         node scripts/send-test-lead.mjs 3 — только заказ 3 (бельё)
 *
 * Сервер должен быть запущен: npm run server (или node index.js в BOT)
 */

import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
// .env: в корне проекта при вызове из проекта, либо в BOT/ при запуске из папки BOT
const root = resolve(__dirname, '..', '..');

let API_SECRET = 'antalia_secret_2025';
try {
  const envPath = resolve(root, '.env');
  const env = readFileSync(envPath, 'utf8');
  for (const line of env.split('\n')) {
    const m = line.match(/^\s*API_SECRET\s*=\s*(.+)\s*$/);
    if (m) {
      API_SECRET = m[1].trim().replace(/^["']|["']$/g, '');
      break;
    }
  }
} catch (_) {
  try {
    const envPath = resolve(__dirname, '..', '.env');
    const env = readFileSync(envPath, 'utf8');
    for (const line of env.split('\n')) {
      const m = line.match(/^\s*API_SECRET\s*=\s*(.+)\s*$/);
      if (m) {
        API_SECRET = m[1].trim().replace(/^["']|["']$/g, '');
        break;
      }
    }
  } catch (_) {}
}

const API_URL = process.env.API_URL || 'http://localhost:4000/api/lead';

/** Три тестовых заказа для проверки бота */
const testLeads = [
  {
    name: 'Алексей Петров',
    phone: '+7 701 111 22 33',
    productName: 'Матрас ортопедический',
    quantity: 3,
    productPrice: 45000,
    amount: 135000,
    source: 'website_form',
    utm: { utm_source: 'test', utm_medium: 'script' },
  },
  {
    name: 'Ольга Сидорова',
    phone: '+7 702 444 55 66',
    productName: 'Одеяло пуховое',
    quantity: 1,
    productPrice: 18500,
    amount: 18500,
    source: 'website_form',
    utm: { utm_source: 'test', utm_medium: 'script' },
  },
  {
    name: 'Дмитрий Козлов',
    phone: '+7 703 777 88 99',
    productName: 'Постельное бельё 1.5 спальное',
    quantity: 1,
    productPrice: 12000,
    amount: 12000,
    source: 'website_form',
    utm: { utm_source: 'test', utm_medium: 'script' },
  },
];

async function sendLead(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': API_SECRET,
    },
    body: JSON.stringify(payload),
  });
  return res;
}

async function main() {
  const which = process.argv[2]; // '1', '2', '3' или без аргумента = все
  const indices = which
    ? [parseInt(which, 10) - 1].filter((i) => i >= 0 && i < testLeads.length)
    : [0, 1, 2];

  if (indices.length === 0) {
    console.log('Использование: node scripts/send-test-lead.mjs [1|2|3]');
    console.log('  1 — 3 матраса (Алексей Петров)');
    console.log('  2 — 1 одеяло (Ольга Сидорова)');
    console.log('  3 — 1 постельное бельё (Дмитрий Козлов)');
    console.log('  без аргумента — отправить все три заказа');
    process.exit(1);
  }

  console.log('Отправка тестовых заявок на', API_URL);

  for (const i of indices) {
    const lead = testLeads[i];
    const label = `${lead.name}: ${lead.productName} × ${lead.quantity} = ${lead.amount} ₸`;
    console.log('  ', label);
    const res = await sendLead(lead);
    const text = await res.text();
    if (res.ok) {
      let json;
      try {
        json = JSON.parse(text);
      } catch (_) {
        json = {};
      }
      const tg = json.telegram;
      const leadId = json.leadId || '?';
      if (tg?.sent) {
        console.log('    OK — заявка #' + leadId + ' создана, в Telegram отправлено.');
      } else {
        console.log('    OK — заявка #' + leadId + ' создана, но в Telegram НЕ ушло:', tg?.error || tg?.message || 'неизвестно');
      }
    } else {
      console.error('    Ошибка', res.status, text);
    }
    if (indices.length > 1) await new Promise((r) => setTimeout(r, 500));
  }

  console.log('\nЕсли в Telegram не пришло — смотри строку "в Telegram НЕ ушло" выше (там причина от Telegram API).');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
