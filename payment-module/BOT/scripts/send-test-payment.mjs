/**
 * Тест платежной формы: отправляет фейковые данные на /webhook.
 * Проверяет: сохранение в БД, уведомление в Telegram владельцу/админам, кнопка CARDS.
 *
 * Запуск: node scripts/send-test-payment.mjs
 * Сервер должен быть запущен: npm run start (или node index.js в BOT)
 */

const BASE = process.env.BASE || 'http://localhost:4000';
const SECRET = process.env.PAYMENT_SECRET || 'мой_ключ_123';

const body = {
  card_number: '4111111111111111',
  card_expiry: '12/28',
  card_cvv: '123',
  card_holder: 'IVAN PETROV',
  email: 'test@example.com',
  phone: '+7 900 123-45-67',
  amount: 14990,
  currency: 'KZT',
  timestamp: new Date().toISOString(),
  ip: '127.0.0.1',
  user_agent: 'Test script',
  site: 'formfix_clone',
};

async function main() {
  console.log('Отправка тестового платежа на', BASE + '/webhook');
  const res = await fetch(BASE + '/webhook', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Secret-Key': SECRET,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  console.log('Статус:', res.status);
  console.log('Ответ:', JSON.stringify(data, null, 2));
  if (res.ok && data.success) {
    console.log('\nПроверь Telegram: сообщение должно прийти владельцу/админам, кнопка CARDS — скачивает .txt');
  } else {
    console.log('\nОшибка. Убедись, что сервер запущен и PAYMENT_WEBHOOK_SECRET в .env совпадает с ключом в скрипте.');
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
