import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { initDb, setSiteProductPrice } from '../BOT/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(path.join(__dirname, '..'));

function readProductJson(htmlPath) {
  const txt = fs.readFileSync(htmlPath, 'utf8');
  const m = txt.match(/data-product-json='([^']+)'/);
  if (!m) throw new Error(`data-product-json not found: ${htmlPath}`);
  return JSON.parse(m[1]);
}

function findVariant(variants, predicate, hint) {
  const v = variants.find(predicate);
  if (!v) throw new Error(`variant not found: ${hint}`);
  return v;
}

function setVariantPrice(product, variant, rub) {
  setSiteProductPrice(product.id, variant.id, rub);
}

function hasOpt(v, text) {
  const s = v.option_values.map((o) => (o.title || '').trim());
  return s.includes(text);
}

function optStartsWith(v, prefix) {
  return v.option_values.some((o) => (o.title || '').trim().startsWith(prefix));
}

function optContains(v, substrLower) {
  return v.option_values.some((o) => (o.title || '').toLowerCase().includes(substrLower));
}

function seedTopperAnatomical() {
  const product = readProductJson(
    path.join(root, 'formfix.kz', 'collection', 'toppery', 'product', 'topper-formfix-anatomicheskaya-podlozhka__q_73132a0e16.html')
  );
  const bySize = {
    '120х200 см': 2990,
    '130х200 см': 3090,
    '150х200 см': 3390,
    '160х200 см': 3590,
  };
  for (const [size, rub] of Object.entries(bySize)) {
    const v = findVariant(product.variants, (vv) => hasOpt(vv, size), `${product.title} ${size}`);
    setVariantPrice(product, v, rub);
  }
}

function seedComfortLine() {
  const product = readProductJson(
    path.join(root, 'formfix.kz', 'collection', 'toppery', 'product', 'topper-formfix-comfort-line__q_73132a0e16.html')
  );
  const cl5 = {
    '60х200 см': 3090,
    '70х200 см': 3290,
    '80х200 см': 3390,
    '90х200 см': 3590,
    '100х200 см': 3890,
    '120х200 см': 4090,
    '130х200 см': 4190,
    '140х200 см': 4490,
    '150х200 см': 4690,
    '160х200 см': 4990,
    '180х200 см': 5390,
  };
  const cl8 = {
    '60х200 см': 3690,
    '70х200 см': 3890,
    '80х200 см': 4190,
    '90х200 см': 4690,
    '100х200 см': 4990,
    '120х200 см': 5690,
    '130х200 см': 6190,
    '150х200 см': 6990,
    '160х200 см': 7390,
    '180х200 см': 7990,
  };

  for (const [size, rub] of Object.entries(cl5)) {
    const v = findVariant(
      product.variants,
      (vv) => hasOpt(vv, size) && hasOpt(vv, '5 см'),
      `${product.title} 5см ${size}`
    );
    setVariantPrice(product, v, rub);
  }
  for (const [size, rub] of Object.entries(cl8)) {
    const v = findVariant(
      product.variants,
      (vv) => hasOpt(vv, size) && hasOpt(vv, '8 см'),
      `${product.title} 8см ${size}`
    );
    setVariantPrice(product, v, rub);
  }
}

function seedTopperBasic() {
  const product = readProductJson(
    path.join(root, 'formfix.kz', 'collection', 'toppery', 'product', 'topper-formfix-basic__q_73132a0e16.html')
  );
  const bySize = {
    '60х200 см': { '5 см': 3090, '7 см': 3490 },
    '70х200 см': { '5 см': 3390, '7 см': 3790 },
    '80х200 см': { '5 см': 3590, '7 см': 4290 },
    '90х200 см': { '5 см': 3690, '7 см': 4590 },
    '100х200 см': { '5 см': 4090, '7 см': 4990 },
    '120х200 см': { '5 см': 4390, '7 см': 5290 },
    '130х200 см': { '5 см': 4790, '7 см': 5690 },
    '140х200 см': { '5 см': 4990, '7 см': 6490 },
    '150х200 см': { '5 см': 5390, '7 см': 6890 },
    '160х200 см': { '5 см': 5690, '7 см': 7290 },
    '180х200 см': { '5 см': 6190, '7 см': 7990 },
    '200х200 см': { '5 см': 6990, '7 см': 8390 },
    '200х220 см': { '5 см': 7690, '7 см': 9090 },
  };

  for (const [size, heights] of Object.entries(bySize)) {
    for (const [h, rub] of Object.entries(heights)) {
      const v = findVariant(
        product.variants,
        (vv) => hasOpt(vv, size) && hasOpt(vv, h),
        `${product.title} ${size} ${h}`
      );
      setVariantPrice(product, v, rub);
    }
  }
}

function seedMattresses() {
  const a = readProductJson(
    path.join(root, 'formfix.kz', 'collection', 'sale-likvidatsiya', 'product', 'matras-bespruzhinnyy-formfix-model-a__q_73132a0e16.html')
  );
  const av = findVariant(a.variants, (v) => hasOpt(v, '200х220 см') && optStartsWith(v, 'Новый') && !optContains(v, '('), 'Model A 200х220 Новый');
  setVariantPrice(a, av, 17990);

  const b = readProductJson(
    path.join(root, 'formfix.kz', 'collection', 'sale-likvidatsiya', 'product', 'matras-bespruzhinnyy-formfix-model-b__q_73132a0e16.html')
  );
  // В витрине “200х200” есть только уцененные варианты — применяем цену ко всем 200х200.
  const b200 = b.variants.filter((v) => hasOpt(v, '200х200 см'));
  if (b200.length === 0) throw new Error('variant not found: Model B 200х200');
  const bv220 = findVariant(b.variants, (v) => hasOpt(v, '200х220 см') && optStartsWith(v, 'Новый') && !optContains(v, '('), 'Model B 200х220 Новый');
  for (const v of b200) setVariantPrice(b, v, 13990);
  setVariantPrice(b, bv220, 18990);

  const c = readProductJson(
    path.join(root, 'formfix.kz', 'collection', 'sale-likvidatsiya', 'product', 'matras-bespruzhinnyy-formfix-model-c__q_73132a0e16.html')
  );
  const cv80 = findVariant(c.variants, (v) => hasOpt(v, '80х200 см') && optStartsWith(v, 'Новый') && !optContains(v, '('), 'Model C 80х200 Новый');
  const cv120 = findVariant(c.variants, (v) => hasOpt(v, '120х200 см') && optStartsWith(v, 'Новый') && !optContains(v, '('), 'Model C 120х200 Новый');
  const cv140 = findVariant(c.variants, (v) => hasOpt(v, '140х200 см') && optStartsWith(v, 'Новый') && !optContains(v, '('), 'Model C 140х200 Новый');
  const cv220 = findVariant(c.variants, (v) => hasOpt(v, '200х220 см') && optStartsWith(v, 'Новый') && !optContains(v, '('), 'Model C 200х220 Новый');
  setVariantPrice(c, cv80, 18990);
  // В витрине нет 120х220; применяем цену к 120х200 (самый близкий размер).
  setVariantPrice(c, cv120, 32090);
  setVariantPrice(c, cv140, 33890);
  setVariantPrice(c, cv220, 48990);
}

function seedPillowsAndSets() {
  const orto = readProductJson(
    path.join(root, 'formfix.kz', 'collection', 'tehnicheskaya-kategoriya', 'product', 'podushka-formfix-orto-2.html')
  );
  setVariantPrice(orto, orto.variants[0], 1490);

  const basic = readProductJson(path.join(root, 'formfix.kz', 'collection', 'podushki', 'product', 'podushka-formfix-basic.html'));
  setVariantPrice(basic, basic.variants[0], 1490);

  const nextPaths = [
    path.join(root, 'formfix.kz', 'collection', 'podushki', 'product', 'podushka-formfix-next.html'),
    path.join(root, 'formfix.kz', 'collection', 'podushki', 'product', 'podushka-formfix-next__q_73132a0e16.html'),
    path.join(root, 'formfix.kz', 'collection', 'tehnicheskaya-kategoriya', 'product', 'podushka-formfix-next.html'),
  ];
  let nextSeeded = false;
  for (const np of nextPaths) {
    if (fs.existsSync(np)) {
      const nextP = readProductJson(np);
      setVariantPrice(nextP, nextP.variants[0], 2490);
      nextSeeded = true;
      break;
    }
  }
  if (!nextSeeded) {
    console.log('Подушка Next: файла нет в зеркале — цена 2490 ₽ задайте в боте /setprice при появлении товара.');
  }

  const setBasic = readProductJson(
    path.join(root, 'formfix.kz', 'collection', 'tiimdi-zhinaktar', 'product', 'set-odeyalo-formfix-basic-200-gm2-200h220-sm-2-podushki-formfix-basic.html')
  );
  setVariantPrice(setBasic, setBasic.variants[0], 4590);

  const setCloud = readProductJson(
    path.join(root, 'formfix.kz', 'collection', 'tiimdi-zhinaktar', 'product', 'set-odeyalo-formfix-cloud-400-gm2-200h220-sm-2-podushki-formfix-basic.html')
  );
  setVariantPrice(setCloud, setCloud.variants[0], 5390);
}

function seedBlankets() {
  const basic = readProductJson(path.join(root, 'formfix.kz', 'collection', 'odeyala', 'product', 'odeyalo-formfix-basic__q_73132a0e16.html'));
  const basicBySize = { '140х205 см': 2390, '172х205 см': 2690, '200х220 см': 3090 };
  for (const [size, rub] of Object.entries(basicBySize)) {
    const v = findVariant(basic.variants, (vv) => hasOpt(vv, size), `Одеяло Basic ${size}`);
    setVariantPrice(basic, v, rub);
  }

  const cloud = readProductJson(path.join(root, 'formfix.kz', 'collection', 'odeyala', 'product', 'odeyalo-formfix-cloud__q_058af132b4.html'));
  const cloudBySize = { '140х205 см': 2390, '172х205 см': 2690, '200х220 см': 2890 };
  for (const [size, rub] of Object.entries(cloudBySize)) {
    const v = findVariant(
      cloud.variants,
      (vv) => hasOpt(vv, size) && optStartsWith(vv, 'Новый') && !optContains(vv, '('),
      `Одеяло Cloud ${size} Новый`
    );
    setVariantPrice(cloud, v, rub);
  }
}

function seedGravio() {
  const gravio = readProductJson(path.join(root, 'formfix.kz', 'collection', 'odeyala', 'product', 'utyazhelennoe-odeyalo-formfix-gravio.html'));
  // 140х200: 7/9 => Medium(7), Hard(9)
  setVariantPrice(gravio, findVariant(gravio.variants, (v) => hasOpt(v, '140х200 см') && optContains(v, 'medium'), 'Gravio 140x200 7kg'), 7690);
  setVariantPrice(gravio, findVariant(gravio.variants, (v) => hasOpt(v, '140х200 см') && optContains(v, 'hard'), 'Gravio 140x200 9kg'), 8490);
  // 170х200: 7/11 => Light(7), Hard(11)
  setVariantPrice(gravio, findVariant(gravio.variants, (v) => hasOpt(v, '170х200 см') && optContains(v, 'light (7'), 'Gravio 170x200 7kg'), 7690);
  setVariantPrice(gravio, findVariant(gravio.variants, (v) => hasOpt(v, '170х200 см') && optContains(v, 'hard (11'), 'Gravio 170x200 11kg'), 9290);
  // 200х220: 9/11/13 => Light(9), Medium(11), Hard(13)
  setVariantPrice(gravio, findVariant(gravio.variants, (v) => hasOpt(v, '200х220 см') && optContains(v, 'light (9'), 'Gravio 200x220 9kg'), 8490);
  setVariantPrice(gravio, findVariant(gravio.variants, (v) => hasOpt(v, '200х220 см') && optContains(v, 'medium (11'), 'Gravio 200x220 11kg'), 9290);
  setVariantPrice(gravio, findVariant(gravio.variants, (v) => hasOpt(v, '200х220 см') && optContains(v, 'hard (13'), 'Gravio 200x220 13kg'), 9990);

  const kids = readProductJson(path.join(root, 'formfix.kz', 'collection', 'odeyala', 'product', 'utyazhelennoe-odeyalo-formfix-gravio-kids.html'));
  setVariantPrice(kids, findVariant(kids.variants, (v) => hasOpt(v, '90х120 см') && optContains(v, '3-5'), 'Gravio Kids 90x120 3-5'), 3890);
  setVariantPrice(kids, findVariant(kids.variants, (v) => hasOpt(v, '100х145 см') && optContains(v, '5-7'), 'Gravio Kids 100x145 5-7'), 4290);
}

function seedOther() {
  const bed = readProductJson(
    path.join(root, 'formfix.kz', 'collection', 'sale-likvidatsiya', 'product', 'naduvnaya-krovat-formfix-airdream-2.html')
  );
  setVariantPrice(bed, bed.variants[0], 9290);

  const aura = readProductJson(path.join(root, 'formfix.kz', 'collection', 'sale-likvidatsiya', 'product', 'postelnoe-belie-aura.html'));
  const map = {
    'Небесно-голубой': 3090,
    'Темный деним': 3090,
    'Белый': 3090,
    'Пыльная роза': 3090, // “коралловый”
  };
  for (const v of aura.variants) {
    const is15 = hasOpt(v, '1.5 спальный');
    if (!is15) continue;
    const color = v.option_values.map((o) => o.title).find((t) => t !== '1.5 спальный');
    if (color && map[color] != null) {
      setVariantPrice(aura, v, map[color]);
    }
  }

  const smart = readProductJson(path.join(root, 'formfix.kz', 'collection', 'sale-likvidatsiya', 'product', 'pokryvalo-smart.html'));
  const bySize = {
    '90х200 см': 2590,
    '140х200 см': 3090,
    '160х200 см': 3390,
    '180х200 см': 3690,
    '200х200 см': 3890,
    '200х220 см': 4000,
  };
  for (const v of smart.variants) {
    const size = v.option_values.map((o) => o.title).find((t) => t.includes('х'));
    const rub = size ? bySize[size] : null;
    if (rub != null) setVariantPrice(smart, v, rub);
  }

  const nav = readProductJson(path.join(root, 'formfix.kz', 'collection', 'aksessuary', 'product', 'navolochka-formfix-orto-2.html'));
  setVariantPrice(nav, nav.variants[0], 499);
}

async function main() {
  await initDb();
  seedTopperAnatomical();
  seedComfortLine();
  seedTopperBasic();
  seedMattresses();
  seedPillowsAndSets();
  seedBlankets();
  seedGravio();
  seedOther();

  console.log('OK: price overrides seeded.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

