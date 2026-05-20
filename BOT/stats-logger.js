import { appendFileSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getStatsExtended, getLeadsForArchive } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
const journalPath = path.join(dataDir, 'leads_journal.txt');
const reportPath = path.join(dataDir, 'stats_report.txt');

function ensureDir() {
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
}

export function logLeadEvent(leadId, status, details = '') {
  ensureDir();
  const line = `[${new Date().toISOString()}] Заявка #${leadId} | ${status} ${details ? '| ' + details : ''}\n`;
  appendFileSync(journalPath, line, 'utf8');
}

function formatReport(period, stats, leads) {
  const periodLabel = { day: 'День', week: 'Неделя', month: 'Месяц' }[period] || period;
  const lines = [
    `══════════════════════════════════════`,
    `  ОТЧЁТ ЗА ${periodLabel.toUpperCase()} (на ${new Date().toLocaleString('ru-RU')})`,
    `══════════════════════════════════════`,
    ``,
    `Всего заявок:        ${stats.total}`,
    `Оплачено:            ${stats.paidCount}`,
    `Отклонено:           ${stats.canceled}`,
    `Не оплачено:         ${stats.notPaid}`,
    `В работе:            ${stats.inWork}`,
    `Новых:               ${stats.newCount}`,
    ``,
    `Сумма прибыли:       ${Number(stats.revenue).toLocaleString('ru-KZ')} ₸`,
    `Конверсия:           ${stats.conversion}%`,
    `Средний чек:         ${stats.avgCheck} ₸`,
    ``,
    `────────── Обработанные заявки ──────────`,
  ];
  if (leads.length === 0) {
    lines.push('(нет за период)');
  } else {
    leads.forEach((l) => {
      const total = (Number(l.order_amount) || 0) + (Number(l.upsell_total) || 0);
      const statusLabel = l.status === 'PAID' ? 'Оплачено' : 'Отклонено';
      lines.push(`#${l.id} ${l.client_name || '—'} | ${total.toLocaleString('ru-KZ')} ₸ | ${statusLabel} | ${l.created_at}`);
    });
  }
  lines.push('');
  return lines.join('\n');
}

export function writeReportToFile(period = 'month') {
  ensureDir();
  const stats = getStatsExtended(period);
  const leads = getLeadsForArchive(period, 200);
  const text = formatReport(period, stats, leads);
  writeFileSync(reportPath, text, 'utf8');
  return text;
}

/** Получить текст отчёта за период (без записи в файл) */
export function getReportText(period) {
  const stats = getStatsExtended(period);
  const leads = getLeadsForArchive(period, 200);
  return formatReport(period, stats, leads);
}
