import { spawn } from "bun";

const cwd = import.meta.dir;
const bunExec = process.execPath;

function startProcess(
  label: string,
  cmd: string[],
  workdir: string,
  envPatch?: Record<string, string | undefined>,
) {
  const env: Record<string, string> = { ...process.env } as Record<string, string>;
  if (envPatch) {
    for (const [k, v] of Object.entries(envPatch)) {
      if (v !== undefined) env[k] = v;
    }
  }
  return spawn(cmd, {
    cwd: workdir,
    stdout: "pipe",
    stderr: "pipe",
    env,
  });
}

async function pipe(reader: ReadableStream<Uint8Array> | null, tag: string) {
  if (!reader) return;
  const decoder = new TextDecoder();
  for await (const chunk of reader) {
    const lines = decoder.decode(chunk).split("\n");
    for (const line of lines) {
      if (line.trim()) process.stdout.write(`[${tag}] ${line}\n`);
    }
  }
}

console.log("[payment-module] Старт: страницы оплаты + BOT\n");

const botWebhook =
  process.env.BOT_INTERNAL_WEBHOOK_URL || "http://127.0.0.1:4000/webhook";

const siteProc = startProcess(
  "pay-site",
  [bunExec, "run", "server.ts"],
  cwd,
  process.env.BOT_INTERNAL_WEBHOOK_URL ? undefined : { BOT_INTERNAL_WEBHOOK_URL: botWebhook },
);
const botProc = startProcess("pay-bot", [bunExec, "run", "index.js"], `${cwd}/BOT`, {
  BOT_PORT: process.env.BOT_PORT || "4000",
});

pipe(siteProc.stdout, "pay-site");
pipe(siteProc.stderr, "pay-site");
pipe(botProc.stdout, "pay-bot");
pipe(botProc.stderr, "pay-bot");

function shutdown() {
  console.log("\n[payment-module] Остановка...");
  siteProc.kill();
  botProc.kill();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await Promise.all([siteProc.exited, botProc.exited]);
