/**
 * Собирает папку netlify-publish для статического деплоя на Netlify.
 * Копирует formfix.kz + зеркальные каталоги (CDN, slavyanka, доставка и т.д.).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'netlify-publish');
const SITE = path.join(ROOT, 'formfix.kz');

/** Каталоги из корня репозитория, которые в HTML идут с корня сайта */
const EXTRA_DIRS = [
  'static.insales-cdn.com',
  'dostavka_foto',
  'radis.io',
  'fonts.googleapis.com',
  'slavyanka',
];

function copyDir(src, dest) {
  if (!fs.existsSync(src)) {
    console.warn('skip (not found):', src);
    return;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true, force: true });
}

function ensureCartJson() {
  const dir = path.join(OUT, 'front_api');
  fs.mkdirSync(dir, { recursive: true });
  const payload = {
    item_count: 0,
    items: [],
    total_price: 0,
    items_price: 0,
    total_discount: 0,
    cart_lines_count: 0,
  };
  fs.writeFileSync(path.join(dir, 'cart.json'), JSON.stringify(payload));
}

console.log('Preparing Netlify publish folder...');
if (fs.existsSync(OUT)) {
  fs.rmSync(OUT, { recursive: true, force: true });
}
fs.mkdirSync(OUT, { recursive: true });

copyDir(SITE, OUT);
for (const name of EXTRA_DIRS) {
  copyDir(path.join(ROOT, name), path.join(OUT, name));
}

ensureCartJson();

const redirects = `# Заглушка корзины Insales (как в BOT/index.js)
/front_api/cart.json /front_api/cart.json 200
`;
fs.writeFileSync(path.join(OUT, '_redirects'), redirects);

console.log('Done:', OUT);
