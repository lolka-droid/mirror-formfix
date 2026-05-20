/**
 * Мини-сервер: HTML страницы оплаты/«спасибо» + прокси POST /payment-webhook → BOT /webhook.
 * Запуск: из корня payment-module — `bun run server.ts` или через `bun run start` в package.json.
 */
const LISTEN_HOST = process.env.HOST || "0.0.0.0";
const PORT = Number(process.env.PAYMENT_SITE_PORT || process.env.PORT || 3010);
const BOT_INTERNAL_WEBHOOK_URL = (
  process.env.BOT_INTERNAL_WEBHOOK_URL || "http://127.0.0.1:4000/webhook"
).replace(/\/$/, "");
const BOT_SITE_ORIGIN = (process.env.BOT_PUBLIC_URL || "http://127.0.0.1:4000").replace(/\/$/, "");

const PAGE_MAP: Record<string, string> = {
  "/": "/unionpay-payment.html",
  "/unionpay-payment": "/unionpay-payment.html",
  "/unionpay-payment.html": "/unionpay-payment.html",
};

function resolvePath(pathname: string): string | null {
  const n = pathname.split("?")[0] || "/";
  return PAGE_MAP[n] ?? null;
}

Bun.serve({
  hostname: LISTEN_HOST,
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const pathname = url.pathname;

    if (pathname === "/api/site-settings" && req.method === "GET") {
      try {
        const botResponse = await fetch(`${BOT_SITE_ORIGIN}/api/site-settings`, {
          headers: { Accept: "application/json" },
        });
        const body = await botResponse.text();
        return new Response(body, {
          status: botResponse.status,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            "Access-Control-Allow-Origin": "*",
          },
        });
      } catch (err) {
        console.error("[api/site-settings proxy]", err);
        return new Response(JSON.stringify({ error: "proxy_error" }), {
          status: 502,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
        });
      }
    }

    if (pathname === "/payment-webhook" && req.method === "POST") {
      try {
        const body = await req.text();
        const botResponse = await fetch(BOT_INTERNAL_WEBHOOK_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Secret-Key": process.env.PAYMENT_WEBHOOK_SECRET || "",
          },
          body,
        });
        const result = await botResponse.text();
        return new Response(result, {
          status: botResponse.status,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
        });
      } catch (err) {
        console.error("[payment-webhook]", err);
        return new Response(JSON.stringify({ success: false, error: "proxy_error" }), {
          status: 200,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
        });
      }
    }

    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "*",
        },
      });
    }

    // Страница «успешной оплаты» отключена — только модалка ошибки на форме оплаты
    if (pathname === "/thankyou-cart" || pathname === "/thankyou-cart.html") {
      return Response.redirect(new URL("/", url.origin), 302);
    }

    const rel = resolvePath(pathname);
    if (!rel) {
      return new Response("Not found", { status: 404 });
    }
    const filePath = "./pages" + rel;
    const file = Bun.file(filePath);
    if (await file.exists()) {
      return new Response(file, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }

    return new Response("Not found", { status: 404 });
  },
});

console.log(`[payment-module] http://${LISTEN_HOST}:${PORT}/ — оплата; POST /payment-webhook → BOT; /thankyou-cart → редирект на /`);
