import fs from 'fs/promises';
import path from 'path';

const ROOT = 'https://formfix.kz';
const COLLECTIONS = [
  '/collection/aksessuary',
  '/collection/podushki',
  '/collection/toppery',
  '/collection/odeyala',
  '/collection/tiimdi-zhinaktar',
  '/collection/sale-likvidatsiya',
];

const OUT_DIR = path.resolve('formfix.kz/served_assets/live_collections_dump');

function normalizeUrl(raw) {
  if (!raw) return '';
  let u = String(raw).trim().replace(/&amp;/g, '&');
  u = u.split(/\s+/)[0];
  u = u.replace(/@webp$/i, '');
  if (u.startsWith('//')) u = 'https:' + u;
  if (u.startsWith('/')) u = ROOT + u;
  if (!/^https?:\/\//i.test(u)) return '';
  return u;
}

function resolveUrl(raw, baseUrl) {
  try {
    return new URL(String(raw || ''), baseUrl).toString();
  } catch {
    return '';
  }
}

function sanitizeFileName(name) {
  return String(name || 'file').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').slice(0, 180);
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { Accept: 'text/html' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

function collectImageUrlsFromHtml(html) {
  const urls = new Set();
  const add = (u) => {
    const n = normalizeUrl(u);
    if (!n) return;
    if (!/\.(png|jpe?g|webp|gif)(\?|$)/i.test(n)) return;
    urls.add(n);
  };

  for (const m of html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)) add(m[1]);
  for (const m of html.matchAll(/<source[^>]+srcset=["']([^"']+)["']/gi)) {
    const first = String(m[1] || '').split(',')[0]?.trim()?.split(/\s+/)[0];
    add(first);
  }
  for (const m of html.matchAll(/"large_url"\s*:\s*"([^"]+)"/gi)) add(m[1].replace(/\\\//g, '/'));
  for (const m of html.matchAll(/"medium_url"\s*:\s*"([^"]+)"/gi)) add(m[1].replace(/\\\//g, '/'));
  for (const m of html.matchAll(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/gi)) add(m[1]);
  return urls;
}

function collectProductLinks(html, baseUrl) {
  const links = new Set();
  for (const m of html.matchAll(/<a[^>]+href=["']([^"']*\/product\/[^"'?#]+(?:\.html)?(?:\?[^"']*)?)["']/gi)) {
    const abs = resolveUrl(m[1], baseUrl);
    if (abs.startsWith(ROOT + '/collection/')) links.add(abs);
  }
  return [...links].filter(Boolean);
}

async function downloadImage(url, dir) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const arr = await res.arrayBuffer();
  const pathname = new URL(url).pathname;
  const file = sanitizeFileName(path.basename(pathname) || 'image.bin');
  const target = path.join(dir, file);
  await fs.writeFile(target, Buffer.from(arr));
  return target;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const allImages = new Set();
  const visitedPages = new Set();

  for (const coll of COLLECTIONS) {
    const collUrl = ROOT + coll;
    const collHtml = await fetchText(collUrl);
    visitedPages.add(collUrl);
    collectImageUrlsFromHtml(collHtml).forEach((u) => allImages.add(u));

    const productLinks = collectProductLinks(collHtml, collUrl + '/');
    for (const pUrl of productLinks) {
      if (!pUrl || visitedPages.has(pUrl)) continue;
      visitedPages.add(pUrl);
      try {
        const pHtml = await fetchText(pUrl);
        collectImageUrlsFromHtml(pHtml).forEach((u) => allImages.add(u));
      } catch {}
    }
  }

  const imgDir = path.join(OUT_DIR, 'images');
  await fs.mkdir(imgDir, { recursive: true });

  let ok = 0;
  let fail = 0;
  for (const imgUrl of allImages) {
    try {
      await downloadImage(imgUrl, imgDir);
      ok++;
    } catch {
      fail++;
    }
  }

  const report = {
    generated_at: new Date().toISOString(),
    pages_scanned: visitedPages.size,
    images_found: allImages.size,
    images_downloaded: ok,
    images_failed: fail,
  };
  await fs.writeFile(path.join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : String(e));
  process.exit(1);
});
