# Модуль оплаты и Telegram-бота

Содержит:

- **`pages/`** — форма UnionPay (`unionpay-payment.html`), страница «заказ принят» (`thankyou-cart.html`).
- **`BOT/`** — Express + Telegram, `/webhook` для данных карты, `/api/lead` для заявок с основного сайта.

## Запуск локально

```bash
cd payment-module
cp BOT/.env.example BOT/.env   # при отсутствии — создайте .env с токеном и секретами
# в корне репозитория в .env основного сайта задайте PAYMENT_MODULE_ORIGIN=http://localhost:3010
bun install
cd BOT && bun install && cd ..
bun run start
```

- Страницы оплаты: **http://127.0.0.1:3010/** (или `PAYMENT_SITE_PORT`).
- BOT по умолчанию: **http://127.0.0.1:4000** (`BOT_PORT`).

`PAYMENT_WEBHOOK_SECRET` должен совпадать в `BOT/.env` и в переменных окружения процесса `server.ts` (корневой `.env` при запуске из `payment-module` или экспорт перед `bun run start`).

## Основной сайт

В `.env` основного проекта задайте **`PAYMENT_MODULE_ORIGIN`** (например `https://pay.ваш-домен.kz` или `http://localhost:3010`). Корзина передаёт заказ в query `?order=`, если origin магазина и модуль оплаты различаются.

Укажите **`BOT_API_URL`** на URL бота (тот же хост:порт, где слушает `BOT`), чтобы заявки с `/api/cart/checkout` на основном сайте уходили в `/api/lead`.

### Встроенный режим (mirror Formfix)

Сайт и `BOT/index.js` на одном порту могут раздавать страницу `formfix.kz/served_assets/payment/unionpay-payment.html` и принимать **`POST /payment-webhook`** (то же тело, что и **`POST /webhook`**). В `BOT/.env` задайте **`PAYMENT_WEBHOOK_SECRET`**; секрет подставляется в страницу оплаты как `window.__FORMFIX_PAYMENT_SECRET__` для заголовка `X-Secret-Key`. Отдельный `bun run server.ts` не обязателен.

## Деплой

Поднимите этот каталог на отдельном поддомене или порту, откройте наружу только HTTP(S) модуля оплаты; порт BOT не публикуйте, если API не нужен с интернета.
