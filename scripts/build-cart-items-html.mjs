import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const idxPath = path.join(root, 'formfix.kz', 'index.html');
const outPath = path.join(root, 'formfix.kz', 'cart_items.html');

const idx = fs.readFileSync(idxPath, 'utf8');
const start = idx.indexOf('<main>');
const end = idx.indexOf('</main>') + 7;
if (start < 0 || end < 7) throw new Error('main not found');

const head = idx
  .slice(0, start)
  .replace(/<title>[\s\S]*?<\/title>/, '<title>Корзина — Formfix</title>')
  .replace(
    '<body data-multi-lang="false"',
    '<body data-formfix-cart-page="1" data-multi-lang="false"'
  );

const tail = idx.slice(end);

const main = `<main>
<div class="layout" style="--layout-wide-bg:false; --layout-pt:40px; --layout-pb:80px; --bg:#FFFBFB;">
<div class="layout__content formfix-cart-page">
<div class="formfix-cart-page__head">
<h1 class="formfix-cart-page__title">Корзина</h1>
<p class="formfix-cart-page__lead">Проверьте состав заказа и оставьте контакты — мы свяжемся с вами для подтверждения.</p>
</div>
<div id="formfix-cart-page-root"></div>
<div class="formfix-checkout" id="formfix-checkout-block" hidden>
<h2 class="formfix-checkout__title">Контактные данные</h2>
<form class="formfix-checkout__form" id="formfix-checkout-form" novalidate>
<div class="formfix-checkout__field">
<label class="formfix-checkout__label" for="formfix-co-name">Имя</label>
<input class="formfix-checkout__input" id="formfix-co-name" name="name" type="text" autocomplete="name" required placeholder="Как к вам обращаться"/>
</div>
<div class="formfix-checkout__field">
<label class="formfix-checkout__label" for="formfix-co-phone">Телефон</label>
<input class="formfix-checkout__input" id="formfix-co-phone" name="phone" type="tel" autocomplete="tel" required placeholder="+7 (___) ___-__-__"/>
</div>
<div class="formfix-checkout__field">
<label class="formfix-checkout__label" for="formfix-co-comment">Комментарий к заказу</label>
<textarea class="formfix-checkout__input formfix-checkout__textarea" id="formfix-co-comment" name="comment" rows="3" placeholder="Адрес доставки, удобное время и т.д."></textarea>
</div>
<div class="formfix-checkout__field formfix-checkout__agree">
<label class="formfix-checkout__check-label">
<input type="checkbox" id="formfix-co-agree" required/>
<span>Я согласен на обработку персональных данных и с <a href="page/oferta.html" target="_blank" rel="noopener">условиями оферты</a></span>
</label>
</div>
<p class="formfix-checkout__error" id="formfix-checkout-error" hidden></p>
<button class="button button_primary formfix-checkout__submit" type="submit" id="formfix-checkout-submit">Отправить заказ</button>
</form>
<div class="formfix-checkout__success" id="formfix-checkout-success" hidden>
<p>Спасибо! Заявка отправлена. Мы свяжемся с вами в ближайшее время.</p>
<a class="button button_primary" href="index.html">На главную</a>
</div>
</div>
</div>
</main>`;

fs.writeFileSync(outPath, head + main + tail);
console.log('Wrote', outPath);
