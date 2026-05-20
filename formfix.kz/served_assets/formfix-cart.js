(function () {
  'use strict';

  var STORAGE_KEY = 'formfix_cart_v1';
  /** Подушка Orto+ — витринный текст «от … ₽» (совпадает с ценой в БД /setprice) */
  var ORTO_PLUS_PRODUCT_ID = '1775816209';
  var ORTO_PLUS_FROM_RUB = 1490;
  // Карточка "Подушка Orto+ (с наволочкой)" в слайдере хитов
  var ORTO_PLUS_SET_PRODUCT_ID = '1775834777';
  var ORTO_PLUS_SET_FROM_RUB = 1490;
  var ORTO_PLUS_SET_OLD_RUB = 3990;
  function ortoPlusFromPriceDisplay() {
    return 'От ' + ORTO_PLUS_FROM_RUB.toLocaleString('ru-RU') + ' ₽';
  }
  function calcFakeOldRub(rub) {
    var n = Number(rub) || 0;
    if (!n) return 0;
    var up = Math.round(n * 1.6);
    // округляем до десятков, чтобы выглядело "маркетингово"
    return Math.ceil(up / 10) * 10;
  }
  function setFakeSale(el, curRub, forceFromText) {
    if (!el) return;
    var oldEl =
      el.querySelector('.card-bottom-price-old') ||
      el.querySelector('.product__price-old') ||
      null;
    if (!oldEl) return;
    var oldRub = calcFakeOldRub(curRub);
    if (!oldRub) return;
    if (forceFromText) {
      oldEl.textContent = 'От ' + oldRub.toLocaleString('ru-RU') + ' ₽';
    } else {
      oldEl.textContent = formatMoney(oldRub);
    }
    el.setAttribute('data-formfix-fake-sale', '1');
  }

  function apiCfg() {
    return window.__FORMFIX_API__ || { baseUrl: '', apiKey: '' };
  }

  function apiUrl(path) {
    var base = (apiCfg().baseUrl || '').replace(/\/$/, '');
    return base + path;
  }

  function loadCart() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveCart(items) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent('formfix-cart-change'));
  }

  function kztToRubFactor() {
    var c = apiCfg();
    var n = c.kztToRub;
    if (n != null && n !== '' && !isNaN(Number(n))) return Number(n);
    return 0.2;
  }

  function parseNumberFromText(text) {
    if (!text) return 0;
    var s = String(text).replace(/\u00a0/g, ' ').replace(/\s/g, '').replace(',', '.');
    var m = s.match(/[\d.]+/);
    return m ? parseFloat(m[0]) || 0 : 0;
  }

  function rubFromPriceText(text) {
    if (!text) return 0;
    var t0 = String(text).replace(/\u00a0/g, ' ');
    t0 = t0.replace(/^\s*от\s+/i, '');
    var n = parseNumberFromText(t0);
    if (!n) return 0;
    var t = String(text || '');
    if (t.indexOf('₸') >= 0 || t.toUpperCase().indexOf('KZT') >= 0) {
      return Math.round(n * kztToRubFactor());
    }
    if (t.indexOf('₽') >= 0 || t.toUpperCase().indexOf('RUB') >= 0) {
      return Math.round(n);
    }
    return Math.round(n);
  }

  function kztValueToRub(num) {
    var n = Number(num) || 0;
    if (!n) return 0;
    return Math.round(n * kztToRubFactor());
  }

  function getOverrideRubs(productId, variantId) {
    var map = window.__FORMFIX_PRICES__ || {};
    var vid = variantId == null || variantId === '' ? 0 : Number(variantId);
    if (!map || typeof map !== 'object') return null;
    var k1 = String(productId) + ':' + vid;
    if (map[k1] != null) return Number(map[k1]);
    if (vid !== 0) {
      var k0 = String(productId) + ':0';
      if (map[k0] != null) return Number(map[k0]);
    }
    return null;
  }

  function finalPriceRubs(productId, variantId, rubFromSite) {
    var o = getOverrideRubs(productId, variantId);
    if (o != null && o >= 0) return o;
    return rubFromSite;
  }

  function applyOverridesToCart() {
    var lines = loadCart();
    var changed = false;
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      var o = getOverrideRubs(l.productId, l.variantId);
      if (o != null && o !== l.price) {
        l.price = o;
        changed = true;
      }
    }
    if (changed) {
      saveCart(lines);
    }
  }

  function loadPriceOverrides() {
    return fetch(apiUrl('/api/price-overrides'), { cache: 'no-store' })
      .then(function (r) {
        return r.json();
      })
      .then(function (data) {
        if (data && typeof data === 'object' && !data.error) {
          window.__FORMFIX_PRICES__ = data;
          applyOverridesToCart();
          window.dispatchEvent(new CustomEvent('formfix-cart-change'));
        } else {
          window.__FORMFIX_PRICES__ = window.__FORMFIX_PRICES__ || {};
        }
        window.dispatchEvent(new CustomEvent('formfix-prices-ready'));
        refreshVisiblePrices();
      })
      .catch(function () {
        window.__FORMFIX_PRICES__ = window.__FORMFIX_PRICES__ || {};
        refreshVisiblePrices();
      });
  }

  function loadSiteSettings() {
    return fetch(apiUrl('/api/site-settings'), { cache: 'no-store' })
      .then(function (r) {
        return r.json();
      })
      .then(function (data) {
        window.__FORMFIX_SETTINGS__ = data && typeof data === 'object' ? data : {};
        applySiteSettings();
      })
      .catch(function () {
        window.__FORMFIX_SETTINGS__ = window.__FORMFIX_SETTINGS__ || {};
        applySiteSettings();
      });
  }

  function applySiteSettings() {
    try {
      hideLangSwitcher();
      applyContacts();
      normalizeOperatorImage();
    } catch (e0) {}
  }

  function hideLangSwitcher() {
    document.querySelectorAll('.open-lang').forEach(function (el) {
      el.remove();
    });
  }

  function applyContacts() {
    var cfg =
      (window.__FORMFIX_SETTINGS__ &&
        window.__FORMFIX_SETTINGS__.contacts &&
        typeof window.__FORMFIX_SETTINGS__.contacts === 'object' &&
        window.__FORMFIX_SETTINGS__.contacts) ||
      null;
    if (!cfg) return;

    var sig = JSON.stringify(cfg || {});
    if (window.__FORMFIX_CONTACTS_SIG__ === sig) return;
    window.__FORMFIX_CONTACTS_SIG__ = sig;

    document.querySelectorAll('.layout.widget-type_ff-contacts').forEach(function (w) {
      if (cfg.enabled === false) {
        w.style.display = 'none';
        return;
      }

      // phone link + labels
      var aTel = w.querySelector('a[href^="tel:"]');
      if (aTel && cfg.phone) {
        var digits = String(cfg.phone).replace(/\D/g, '');
        if (digits.startsWith('8')) digits = '7' + digits.slice(1);
        if (digits && !digits.startsWith('7')) digits = '7' + digits;
        aTel.setAttribute('href', 'tel:+' + digits);
        var lab = aTel.querySelector('.link-label');
        if (lab) lab.textContent = cfg.phone;
        var sub = aTel.querySelector('.link-subtext');
        if (sub && cfg.hours) sub.textContent = cfg.hours;
      }

      // whatsapp
      var aWa = w.querySelector('a[href*="wa.me"]');
      if (aWa && cfg.whatsapp) aWa.setAttribute('href', cfg.whatsapp);

      // telegram
      var aTg = w.querySelector('a[href*="t.me"]');
      if (aTg && cfg.telegram) aTg.setAttribute('href', cfg.telegram);
    });
  }

  /** Мин./макс. и число вариантов по карте цен SQLite для product_id */
  function getOverrideStatsForProduct(productId) {
    var map = window.__FORMFIX_PRICES__ || {};
    var p = String(productId);
    var minV = null;
    var maxV = null;
    var count = 0;
    for (var k in map) {
      if (!Object.prototype.hasOwnProperty.call(map, k)) continue;
      if (k.indexOf(p + ':') !== 0) continue;
      var val = Number(map[k]);
      if (!Number.isFinite(val)) continue;
      count++;
      if (minV === null || val < minV) minV = val;
      if (maxV === null || val > maxV) maxV = val;
    }
    return { min: minV, max: maxV, count: count };
  }

  function variantKztPrice(v) {
    if (!v) return 0;
    return (
      parseFloat(v.price) ||
      parseFloat(v.base_price) ||
      (v.old_prices && parseFloat(v.old_prices.min_price)) ||
      0
    );
  }

  function updateCardPriceDisplay(form) {
    if (!(form instanceof HTMLFormElement) || !form.classList.contains('card')) return;
    var pid = form.getAttribute('data-product-id');
    if (!pid) return;
    var curEl = form.querySelector('.card-bottom-price-cur');
    var oldEl = form.querySelector('.card-bottom-price-old');
    if (!curEl) return;
    var stats = getOverrideStatsForProduct(pid);
    var rub = null;
    if (stats.count > 0) {
      rub = stats.min;
    } else {
      var parsed = rubFromPriceText(curEl.textContent);
      if (parsed) rub = finalPriceRubs(pid, 0, parsed);
    }
    if (String(pid) === ORTO_PLUS_SET_PRODUCT_ID) {
      curEl.textContent = 'От ' + ORTO_PLUS_SET_FROM_RUB.toLocaleString('ru-RU') + ' ₽';
      if (oldEl) oldEl.textContent = ORTO_PLUS_SET_OLD_RUB.toLocaleString('ru-RU') + ' ₽';
      form.setAttribute('data-formfix-fake-sale', '1');
    } else if (String(pid) === ORTO_PLUS_PRODUCT_ID) {
      curEl.textContent = ortoPlusFromPriceDisplay();
      setFakeSale(form, ORTO_PLUS_FROM_RUB, true);
    } else if (rub != null && rub > 0) {
      curEl.textContent = formatMoney(rub);
      setFakeSale(form, rub, false);
    }
    // Если цена так и не появилась (пустая разметка коллекций) — подтянем цену из локальной страницы товара.
    if (!curEl.textContent.trim()) {
      tryHydrateCardPriceFromLocalProductPage(form, curEl, oldEl);
    }
    if (oldEl && oldEl.textContent.trim()) {
      var o = rubFromPriceText(oldEl.textContent);
      if (o) oldEl.textContent = formatMoney(o);
    }
  }

  function tryHydrateCardPriceFromLocalProductPage(form, curEl, oldEl) {
    if (!form || form.getAttribute('data-formfix-price-hydrated') === '1') return;
    var link = form.querySelector('a.card-title[href], a.card-image[href]');
    var href = link ? link.getAttribute('href') || '' : '';
    if (!href) return;
    var pid = String(form.getAttribute('data-product-id') || '');
    var cache = (window.__FORMFIX_CARD_PRICE_CACHE__ = window.__FORMFIX_CARD_PRICE_CACHE__ || {});
    var abs = '';
    try {
      abs = new URL(href, location.href).toString();
    } catch (_) {
      return;
    }
    if (cache[abs]) {
      curEl.textContent = formatMoney(cache[abs]);
      form.setAttribute('data-formfix-price-hydrated', '1');
      return;
    }
    if (cache[abs + ':inflight']) return;
    cache[abs + ':inflight'] = true;
    fetch(abs, { cache: 'force-cache' })
      .then(function (r) {
        return r.text();
      })
      .then(function (html) {
        var text = String(html || '');
        // 1) dataLayer view_item price
        var mDl = text.match(/event:\s*'view_item'[\s\S]*?"price"\s*:\s*([0-9]+(?:\.[0-9]+)?)/i);
        var kzt = mDl ? parseFloat(mDl[1]) || 0 : 0;
        // 2) JSON-LD Offer price (fallback)
        if (!kzt) {
          var mLd = text.match(/"@type"\s*:\s*"Offer"[\s\S]*?"price"\s*:\s*"([0-9]+(?:\.[0-9]+)?)"/i);
          if (mLd) kzt = parseFloat(mLd[1]) || 0;
        }
        if (!kzt) return;
        var rub = finalPriceRubs(pid, 0, kztValueToRub(kzt));
        if (!rub) return;
        cache[abs] = rub;
        curEl.textContent = formatMoney(rub);
        if (oldEl && oldEl.textContent.trim()) {
          var o = rubFromPriceText(oldEl.textContent);
          if (o) oldEl.textContent = formatMoney(o);
        }
        form.setAttribute('data-formfix-price-hydrated', '1');
      })
      .catch(function () {})
      .finally(function () {
        cache[abs + ':inflight'] = false;
      });
  }

  function updateProductPriceDisplay(productEl) {
    if (!productEl || !productEl.getAttribute('data-product-id')) return;
    var pid = productEl.getAttribute('data-product-id');
    var json = null;
    try {
      json = JSON.parse(productEl.getAttribute('data-product-json') || 'null');
    } catch (e0) {
      json = null;
    }
    var form = productEl.querySelector('form.product-form, form.product__area-form');
    var vid = '0';
    if (form) {
      var vin = form.querySelector('select[name="variant_id"], input[name="variant_id"]');
      if (vin) vid = vin.value || '0';
    }
    var curEl = productEl.querySelector('.product__price-cur');
    var oldEl = productEl.querySelector('.product__price-old');
    var rub = 0;
    var vObj = null;
    if (json && json.variants && json.variants.length) {
      for (var i = 0; i < json.variants.length; i++) {
        if (String(json.variants[i].id) === String(vid)) {
          vObj = json.variants[i];
          break;
        }
      }
      if (!vObj) vObj = json.variants[0];
      if (vObj) {
        var kzt = variantKztPrice(vObj);
        if (kzt) rub = finalPriceRubs(pid, vObj.id, kztValueToRub(kzt));
      }
    }
    if (!rub && curEl) rub = finalPriceRubs(pid, vid, rubFromPriceText(curEl.textContent));
    if (curEl && String(pid) === ORTO_PLUS_PRODUCT_ID) {
      curEl.textContent = ortoPlusFromPriceDisplay();
      setFakeSale(productEl, ORTO_PLUS_FROM_RUB, true);
    } else if (curEl && rub > 0) {
      curEl.textContent = formatMoney(rub);
      setFakeSale(productEl, rub, false);
    }
    if (oldEl && oldEl.textContent.trim()) {
      var oldKzt = 0;
      if (vObj) oldKzt = parseFloat(vObj.old_price) || 0;
      if (oldKzt) {
        oldEl.textContent = formatMoney(kztValueToRub(oldKzt));
      } else {
        var o2 = rubFromPriceText(oldEl.textContent);
        if (o2) oldEl.textContent = formatMoney(o2);
      }
    }
  }

  function refreshVisiblePrices() {
    document.querySelectorAll('form.card[data-product-id]').forEach(updateCardPriceDisplay);
    document.querySelectorAll('.product[data-product-id]').forEach(updateProductPriceDisplay);
  }

  var refreshPricesTimer = null;
  function scheduleRefreshVisiblePrices() {
    if (refreshPricesTimer) clearTimeout(refreshPricesTimer);
    refreshPricesTimer = setTimeout(function () {
      refreshPricesTimer = null;
      refreshVisiblePrices();
    }, 120);
  }

  var housekeepingTimer = null;
  function scheduleHousekeeping() {
    if (housekeepingTimer) return;
    housekeepingTimer = setTimeout(function () {
      housekeepingTimer = null;
      try {
        hideCompanyDetailsLinks();
        hideBuyerCabinetLinks();
        hideBlogLinks();
        ensureFooterLegalText();
        normalizeHeaderDeliveryTexts();
        normalizeBundleToggleRubles();
        normalizeBundleRowPricesRubles();
        adaptDeliveryPageForRussia();
        restoreImportedCardImages();
        applySiteSettings();
      } catch (_) {}
    }, 400);
  }

  function restoreImportedCardImages() {
    function sanitizeMaybeBrokenUrl(s) {
      if (!s) return '';
      var t = String(s);
      // если в src/srcset попал HTML (как в сломанном инпорте) — берём только первый URL до пробела/перевода строки/тега
      t = t.replace(/&lt;/g, '<');
      t = t.split('<')[0];
      t = t.split(/\s+/)[0];
      t = t.replace(/^['"]+|['"]+$/g, '');
      return t.trim();
    }

    function sanitizePicture(pic) {
      if (!pic) return;
      var source = pic.querySelector('source');
      var img = pic.querySelector('img');
      if (source) {
        var ss = sanitizeMaybeBrokenUrl(source.getAttribute('srcset') || '');
        if (ss) source.setAttribute('srcset', ss);
      }
      if (img) {
        var s0 = sanitizeMaybeBrokenUrl(img.getAttribute('src') || '');
        if (s0) img.setAttribute('src', s0);
        var sset0 = sanitizeMaybeBrokenUrl(img.getAttribute('srcset') || '');
        if (sset0 && sset0.indexOf(',') === -1) img.setAttribute('srcset', sset0);
      }
    }

    // Сначала санитайзим уже существующую разметку (в некоторых коллекциях srcset сломан и содержит HTML)
    document.querySelectorAll('picture').forEach(sanitizePicture);

    // Принудительно возвращаем иконку "Топперы" как на оригинальном сайте.
    var toppersCategoryIcon =
      'https://static.insales-cdn.com/r/kV3Ubf6Jwjg/rs:fit:300:300:1/plain/images/collections/1/5233/97121393/large_toppers-formfix-category.png';
    document.querySelectorAll('a.coll-slide[href*="toppery"] picture').forEach(function (pic) {
      var source = pic.querySelector('source');
      var img = pic.querySelector('img');
      if (source) source.setAttribute('srcset', toppersCategoryIcon + '@webp');
      if (img) img.setAttribute('src', toppersCategoryIcon);
    });

    function makeLiveUrl(rawPath) {
      var p = String(rawPath || '').replace(/\\/g, '/');
      p = p.replace(/__q_[a-f0-9]+(?=\.html$)/i, '');
      if (!p.startsWith('/')) p = '/' + p;
      return 'https://formfix.kz' + p;
    }
    // Восстанавливаем иконки верхней панели выбора коллекций из живой страницы коллекции.
    (function restoreTopCollectionIconsFromLive() {
      if (window.__FORMFIX_COLL_ICONS_SYNCED__) return;
      window.__FORMFIX_COLL_ICONS_SYNCED__ = true;
      var liveCollectionUrl = makeLiveUrl(location.pathname);
      fetch(liveCollectionUrl, { cache: 'force-cache' })
        .then(function (r) {
          return r.text();
        })
        .then(function (html) {
          var doc = new DOMParser().parseFromString(html, 'text/html');
          var liveMap = {};
          doc.querySelectorAll('a.coll-slide[href]').forEach(function (a) {
            var href = a.getAttribute('href') || '';
            var key = normalizeProductHtmlFile(href).replace(/\.html$/i, '');
            var img = a.querySelector('img');
            var source = a.querySelector('source');
            var src = (img && img.getAttribute('src')) || (source && source.getAttribute('srcset')) || '';
            src = sanitizeMaybeBrokenUrl(src);
            if (key && src && src.indexOf('CollectionImage::LiquidDropClass') === -1) {
              liveMap[key] = src;
            }
          });
          Object.keys(liveMap).forEach(function (k) {
            document.querySelectorAll('a.coll-slide[href*="' + k + '"] picture').forEach(function (pic) {
              var source = pic.querySelector('source');
              var img = pic.querySelector('img');
              if (source) source.setAttribute('srcset', liveMap[k]);
              if (img) img.setAttribute('src', liveMap[k]);
            });
          });
        })
        .catch(function () {});
    })();

    // Конкретные товары (без подушек), которые просили подтянуть с formfix.kz.
    var map = {
      '1775546905': '/served_assets/slavyanka/gravio-card.png',
      '1775546857': '/served_assets/slavyanka/gravio-kids-card.png',
      '1775546825': '/served_assets/slavyanka/odeyalo-basic-card.png',
      '1775547049': '/served_assets/slavyanka/odeyalo-cloud-card.png',
      '1777501969': '/served_assets/slavyanka/topper-basic-card.png',
      // Comfort Line просили с такой же картинкой как Basic
      '1777560169': '/served_assets/slavyanka/topper-basic-card.png',
    };
    document.querySelectorAll('form.card[data-product-id]').forEach(function (form) {
      var pid = String(form.getAttribute('data-product-id') || '');
      var target = map[pid];
      if (!target) return;
      var pic = form.querySelector('a.card-image picture');
      if (!pic) return;
      var source = pic.querySelector('source');
      var img = pic.querySelector('img');
      if (source) source.setAttribute('srcset', target);
      if (img) img.setAttribute('src', target);
    });

    // Фолбэк: если в HTML остался плейсхолдер CollectionImage::LiquidDropClass, берём src из source.
    document.querySelectorAll('picture').forEach(function (pic) {
      var source = pic.querySelector('source');
      var img = pic.querySelector('img');
      if (!source || !img) return;
      var src = img.getAttribute('src') || '';
      if (src.indexOf('CollectionImage::LiquidDropClass') === -1) return;
      var srcset = source.getAttribute('srcset') || '';
      if (!srcset) return;
      if (/@webp$/i.test(srcset)) srcset = srcset.replace(/@webp$/i, '');
      img.setAttribute('src', srcset);
    });

    // Фолбэк №2: если карточка товара осталась с плейсхолдером (img.png или пусто),
    // подтягиваем картинку из страницы этого товара (same-origin, без CORS-проблем).
    (function restoreMissingCardImagesFromLive() {
      if (window.__FORMFIX_LIVE_IMG_CACHE__ == null) window.__FORMFIX_LIVE_IMG_CACHE__ = {};
      var cache = window.__FORMFIX_LIVE_IMG_CACHE__;

      function isBrokenCardImg(url) {
        var u = String(url || '').trim();
        if (!u) return true;
        if (u.indexOf('CollectionImage::LiquidDropClass') !== -1) return true;
        // локальный плейсхолдер тоже считаем “сломано”
        if (/\/served_assets\/slavyanka\/img\.png$/i.test(u)) return true;
        return false;
      }

      function setPictureToUrl(pic, url) {
        if (!pic || !url) return;
        var source = pic.querySelector('source');
        var img = pic.querySelector('img');
        if (source) source.setAttribute('srcset', url);
        if (img) img.setAttribute('src', url);
      }
      function extractImageFromProductHtml(html) {
        var text = String(html || '');
        // 0) JSON-LD / data-product-json с first_image
        var mLarge = text.match(/"large_url"\s*:\s*"([^"]+)"/i);
        if (mLarge && mLarge[1] && !/\/served_assets\/slavyanka\/img\.png$/i.test(mLarge[1])) {
          return mLarge[1].replace(/\\\//g, '/');
        }
        var mMedium = text.match(/"medium_url"\s*:\s*"([^"]+)"/i);
        if (mMedium && mMedium[1] && !/\/served_assets\/slavyanka\/img\.png$/i.test(mMedium[1])) {
          return mMedium[1].replace(/\\\//g, '/');
        }
        // 1) og:image
        var mOg = text.match(
          /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["'][^>]*>/i
        );
        if (mOg && mOg[1] && !/\/served_assets\/slavyanka\/img\.png$/i.test(mOg[1])) {
          return mOg[1];
        }
        // 2) twitter:image
        var mTw = text.match(
          /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["'][^>]*>/i
        );
        if (mTw && mTw[1] && !/\/served_assets\/slavyanka\/img\.png$/i.test(mTw[1])) {
          return mTw[1];
        }
        // 3) первый нормальный <img src=...> не из плейсхолдера
        var mImg = text.match(/<img[^>]+src=["']([^"']+)["'][^>]*>/i);
        if (mImg && mImg[1] && !/\/served_assets\/slavyanka\/img\.png$/i.test(mImg[1])) {
          return mImg[1];
        }
        return '';
      }

      document.querySelectorAll('form.card[data-product-id]').forEach(function (form) {
        var pid = String(form.getAttribute('data-product-id') || '');
        if (!pid) return;
        if (map[pid]) return; // уже есть локальный маппинг

        var pic = form.querySelector('a.card-image picture');
        if (!pic) return;
        sanitizePicture(pic);
        var img = pic.querySelector('img');
        var src = img ? img.getAttribute('src') : '';
        if (!isBrokenCardImg(src)) return;
        var cardLink = form.querySelector('a.card-image[href], a.card-title[href]');
        var href = cardLink ? cardLink.getAttribute('href') || '' : '';
        if (!href) return;
        var localHref = '';
        var absHref = '';
        try {
          var u = new URL(href, location.href);
          localHref = u.toString();
          absHref = makeLiveUrl(u.pathname);
        } catch (_) {
          return;
        }
        if (cache[localHref]) {
          setPictureToUrl(pic, cache[localHref]);
          return;
        }
        if (cache[absHref]) {
          setPictureToUrl(pic, cache[absHref]);
          return;
        }

        // не спамим сетью: помечаем “inflight”
        if (cache[localHref + ':inflight'] || cache[absHref + ':inflight']) return;
        cache[localHref + ':inflight'] = true;
        cache[absHref + ':inflight'] = true;

        // Сначала берём картинку из локальной страницы товара (из data-product-json/meta),
        // это "уже существующие" данные карточки товара без внешних зависимостей.
        fetch(localHref, { cache: 'force-cache' })
          .then(function (r) {
            return r.text();
          })
          .then(function (html) {
            var url = extractImageFromProductHtml(html);
            if (url) {
              cache[localHref] = url;
              cache[absHref] = url;
              setPictureToUrl(pic, url);
              return;
            }
            // Если в локальной странице нет валидной картинки — fallback на live.
            return fetch(absHref, { cache: 'force-cache' })
              .then(function (r2) {
                return r2.text();
              })
              .then(function (html2) {
                var url2 = extractImageFromProductHtml(html2);
                if (!url2) return;
                cache[localHref] = url2;
                cache[absHref] = url2;
                setPictureToUrl(pic, url2);
              });
          })
          .catch(function () {})
          .finally(function () {
            cache[localHref + ':inflight'] = false;
            cache[absHref + ':inflight'] = false;
          });
      });
    })();

    restoreImportedProductPageImages();
  }

  function restoreImportedProductPageImages() {
    var product = document.querySelector('.product[data-product-id]');
    if (!product) return;
    var pid = String(product.getAttribute('data-product-id') || '');
    var map = {
      '1775546905': '/served_assets/slavyanka/gravio-card.png',
      '1775546857': '/served_assets/slavyanka/gravio-kids-card.png',
      '1775546825': '/served_assets/slavyanka/odeyalo-basic-card.png',
      '1775547049': '/served_assets/slavyanka/odeyalo-cloud-card.png',
      '1777501969': '/served_assets/slavyanka/topper-basic-card.png',
    };
    var target = map[pid];
    if (!target) {
      // если конкретного локального файла нет — хотя бы восстановим с живого API (чтобы не было плейсхолдера)
      try {
        fetch('https://formfix.kz/products_by_id/' + encodeURIComponent(pid) + '.json', { cache: 'force-cache' })
          .then(function (r) {
            return r.json();
          })
          .then(function (data) {
            var url =
              data &&
              data.products &&
              data.products[0] &&
              data.products[0].first_image &&
              (data.products[0].first_image.large_url || data.products[0].first_image.medium_url);
            if (!url) return;
            // Главная фотография
            product
              .querySelectorAll(
                'a.product__photo, a.product__photo[href], a.img-ratio.product__photo, .product__photo img, .product-gallery img, .product__gallery img'
              )
              .forEach(function (el) {
                if (el.tagName === 'IMG') {
                  el.setAttribute('src', url);
                  el.setAttribute('srcset', '');
                } else {
                  if (el.getAttribute && el.getAttribute('href')) el.setAttribute('href', url);
                  var img = el.querySelector && el.querySelector('img');
                  if (img) {
                    img.setAttribute('src', url);
                    img.setAttribute('srcset', '');
                  }
                }
              });
            product.querySelectorAll('[data-product-img-id] img').forEach(function (img) {
              img.setAttribute('src', url);
              img.setAttribute('srcset', '');
            });
          })
          .catch(function () {});
      } catch (_) {}
      return;
    }

    // Главная фотография (в разных темах может отличаться разметка)
    product
      .querySelectorAll(
        'a.product__photo, a.product__photo[href], a.img-ratio.product__photo, .product__photo img, .product-gallery img, .product__gallery img'
      )
      .forEach(function (el) {
        if (el.tagName === 'IMG') {
          el.setAttribute('src', target);
          el.setAttribute('srcset', '');
        } else {
          // anchors/containers
          if (el.getAttribute && el.getAttribute('href')) el.setAttribute('href', target);
          var img = el.querySelector && el.querySelector('img');
          if (img) {
            img.setAttribute('src', target);
            img.setAttribute('srcset', '');
          }
        }
      });

    // В слайдере thumbnails
    product.querySelectorAll('[data-product-img-id] img').forEach(function (img) {
      img.setAttribute('src', target);
      img.setAttribute('srcset', '');
    });
  }

  /** Сравнение имён страниц товара с/без суффикса __q_… */
  function normalizeProductHtmlFile(pathname) {
    var s = String(pathname || '').replace(/\\/g, '/');
    var i = s.lastIndexOf('/');
    var last = i >= 0 ? s.slice(i + 1) : s;
    return last.replace(/__q_[a-f0-9]+\.html$/i, '.html');
  }

  function sameProductDocumentUrl(href) {
    var u;
    try {
      u = new URL(href, location.href);
    } catch (e3) {
      return false;
    }
    if (u.origin !== location.origin) return false;
    var dirHere = location.pathname.replace(/[^/]+\.html?$/i, '');
    var dirThere = u.pathname.replace(/[^/]+\.html?$/i, '');
    return (
      dirHere === dirThere &&
      normalizeProductHtmlFile(location.pathname) === normalizeProductHtmlFile(u.pathname)
    );
  }

  function scrollToProductBuyArea() {
    var el =
      document.getElementById('product-detail-buy-area') ||
      document.querySelector('.widget-type_ff-product form.product-form') ||
      document.querySelector('form.product-form, form.product__area-form');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    var sel = document.querySelector(
      'form.product-form select[name="variant_id"], form.product__area-form select[name="variant_id"]'
    );
    if (sel && typeof sel.focus === 'function') {
      setTimeout(function () {
        try {
          sel.focus();
        } catch (e4) {}
      }, 450);
    }
  }

  function bindGoCardScroll() {
    document.addEventListener(
      'click',
      function (e) {
        var a = e.target.closest('a.button.go-card');
        if (!a) return;
        var href = (a.getAttribute('href') || '').trim();
        if (!href || href === '#' || href.indexOf('javascript:') === 0) return;
        var u;
        try {
          u = new URL(href, location.href);
        } catch (e5) {
          return;
        }
        if (u.origin !== location.origin) return;
        if (!/\/collection\/[^/]+\/product\//i.test(u.pathname)) return;

        e.preventDefault();
        if (sameProductDocumentUrl(href)) {
          history.replaceState(
            null,
            '',
            location.pathname + location.search + '#product-detail-buy-area'
          );
          scrollToProductBuyArea();
        } else {
          u.hash = 'product-detail-buy-area';
          location.assign(u.href);
        }
      },
      true
    );
  }

  function cardNeedsVariantChoiceOnSite(form) {
    var pid = form.getAttribute('data-product-id');
    if (!pid) return false;
    var stats = getOverrideStatsForProduct(pid);
    if (stats.count > 1) return true;
    var wrap = form.querySelector('.card-bottom-price');
    if (wrap && wrap.classList.contains('with-from')) return true;
    return false;
  }

  /** Если тема не отрисовала радио-варианты — показываем нативный select (размер). */
  function ensureNativeVariantSelectVisible(form) {
    if (!form || form.getAttribute('data-formfix-variant-ui')) return;
    var sel = form.querySelector('select[name="variant_id"]');
    if (!sel || sel.options.length < 2) return;
    var variantsRoot = form.querySelector('.product__variants');
    if (!variantsRoot) return;
    if (variantsRoot.querySelector('.option-label')) return;

    sel.classList.remove('hide');
    sel.classList.add('formfix-variant-select-visible');
    if (!variantsRoot.querySelector('.formfix-variant-field-label')) {
      var lab = document.createElement('div');
      lab.className = 'formfix-variant-field-label';
      lab.textContent = 'Размер / комплектация';
      variantsRoot.insertBefore(lab, variantsRoot.firstChild);
    }
    form.setAttribute('data-formfix-variant-ui', '1');
  }

  function lineKey(line) {
    return String(line.productId) + ':' + String(line.variantId == null ? 0 : line.variantId);
  }

  function cartSum(lines) {
    return lines.reduce(function (acc, l) {
      return acc + (Number(l.price) || 0) * (Number(l.quantity) || 1);
    }, 0);
  }

  var DELIVERY_FREE_FROM_RUB = 10000;
  var DELIVERY_UNDER_THRESHOLD_RUB = 590;

  function calcDeliveryFee(subtotal) {
    var s = Number(subtotal) || 0;
    if (s <= 0) return 0;
    return s < DELIVERY_FREE_FROM_RUB ? DELIVERY_UNDER_THRESHOLD_RUB : 0;
  }

  function cartGrandTotal(lines) {
    var subtotal = cartSum(lines);
    return subtotal + calcDeliveryFee(subtotal);
  }

  function mergeLine(lines, line) {
    var key = lineKey(line);
    var idx = -1;
    for (var i = 0; i < lines.length; i++) {
      if (lineKey(lines[i]) === key) {
        idx = i;
        break;
      }
    }
    if (idx >= 0) {
      lines[idx].quantity = (Number(lines[idx].quantity) || 1) + (Number(line.quantity) || 1);
    } else {
      lines.push({
        productId: line.productId,
        variantId: line.variantId == null ? 0 : line.variantId,
        productName: line.productName || 'Товар',
        price: Number(line.price) || 0,
        quantity: Number(line.quantity) || 1,
        url: line.url || '',
        image: line.image || '',
      });
    }
    return lines;
  }

  function addItem(line) {
    var lines = loadCart();
    mergeLine(lines, line);
    saveCart(lines);
  }

  function setQty(key, qty) {
    var lines = loadCart();
    var n = parseInt(qty, 10);
    if (!Number.isFinite(n) || n < 1) n = 1;
    for (var i = 0; i < lines.length; i++) {
      if (lineKey(lines[i]) === key) {
        lines[i].quantity = n;
        break;
      }
    }
    saveCart(lines);
  }

  function removeLine(key) {
    saveCart(loadCart().filter(function (l) {
      return lineKey(l) !== key;
    }));
  }

  function updateBadge() {
    var lines = loadCart();
    var count = lines.reduce(function (a, l) {
      return a + (Number(l.quantity) || 1);
    }, 0);
    document.querySelectorAll('[data-cart-positions-count]').forEach(function (el) {
      el.textContent = count > 0 ? String(count) : '';
    });
    document.querySelectorAll('.cart-empty').forEach(function (el) {
      if (count > 0) {
        el.classList.add('is-nonempty');
      } else {
        el.classList.remove('is-nonempty');
      }
    });
  }

  /** После заполнения контактов на странице корзины — переход на форму оплаты (данные в ?order=). */
  function redirectToPaymentAfterCheckout(name, phone, comment) {
    var lines = loadCart();
    if (!lines.length) return;
    var subtotal = cartSum(lines);
    var deliveryFee = calcDeliveryFee(subtotal);
    var total = subtotal + deliveryFee;
    var payItems = lines.map(function (l) {
      return { title: l.productName, quantity: Number(l.quantity) || 1, variantTitle: '' };
    });
    if (deliveryFee > 0) {
      payItems.push({ title: 'Доставка', quantity: 1, variantTitle: '590 ₽ (заказ до 10 000 ₽)' });
    }
    if (comment && String(comment).trim()) {
      payItems.push({ title: 'Комментарий: ' + String(comment).trim(), quantity: 1, variantTitle: '' });
    }
    var order = {
      total: total,
      name: (name || '').trim() || '—',
      phone: (phone || '').trim() || '—',
      items: payItems,
    };
    try {
      sessionStorage.setItem('formfix_pending_order', JSON.stringify(order));
    } catch (e0) {}
    var q = encodeURIComponent(JSON.stringify(order));
    var raw = (apiCfg().paymentPagePath || '/served_assets/payment/unionpay-payment.html').trim();
    var base = raw.indexOf('/') === 0 ? raw : '/' + raw;
    window.location.href = base.indexOf('?') >= 0 ? base + '&order=' + q : base + '?order=' + q;
  }

  function ensureOverlay() {
    if (document.getElementById('formfix-cart-overlay')) return;
    var overlay = document.createElement('div');
    overlay.id = 'formfix-cart-overlay';
    overlay.className = 'formfix-cart-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Корзина');
    overlay.innerHTML =
      '<div class="formfix-cart-drawer">' +
      '<div class="formfix-cart-drawer__head">' +
      '<h2 class="formfix-cart-drawer__title">' +
      '<span class="formfix-cart-drawer__title-icon" aria-hidden="true">' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M2.25 3h1.5l1.62 8.09a2 2 0 0 0 2 1.66h9.26a2 2 0 0 0 2-1.66L21.75 7H6.1"/>' +
      '<path d="M6 6 5 3H2.25"/>' +
      '<circle cx="9" cy="20.5" r="1.35" fill="currentColor" stroke="none"/>' +
      '<circle cx="17" cy="20.5" r="1.35" fill="currentColor" stroke="none"/>' +
      '</svg></span>' +
      '<span>Корзина</span></h2>' +
      '<button type="button" class="formfix-cart-drawer__close" aria-label="Закрыть">' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
      '<path d="M18 6L6 18M6 6l12 12"/>' +
      '</svg></button>' +
      '</div>' +
      '<div class="formfix-cart-drawer__body" id="formfix-cart-drawer-body"></div>' +
      '<div class="formfix-cart-drawer__footer">' +
      '<div class="formfix-cart-drawer__total"><span>Итого</span><span id="formfix-cart-drawer-sum">0 ₽</span></div>' +
      '<div class="formfix-cart-drawer__actions">' +
      '<a class="button button_primary" id="formfix-cart-go-checkout" href="cart_items.html">Оформить заказ</a>' +
      '<button type="button" class="button button_ghost" id="formfix-cart-continue">Продолжить покупки</button>' +
      '</div></div></div>';
    document.body.appendChild(overlay);

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeOverlay();
    });
    overlay.querySelector('.formfix-cart-drawer__close').addEventListener('click', closeOverlay);
    overlay.querySelector('#formfix-cart-continue').addEventListener('click', closeOverlay);
    overlay.querySelector('.formfix-cart-drawer').addEventListener('click', function (e) {
      e.stopPropagation();
    });
  }

  function hideCompanyDetailsLinks() {
    document.querySelectorAll('a[href*="page/company-details"]').forEach(function (a) {
      a.remove();
    });
  }

  function hideBuyerCabinetLinks() {
    document
      .querySelectorAll('a[href*="client_account"], a[title*="Кабинет покупателя"], a[aria-label*="Кабинет покупателя"]')
      .forEach(function (a) {
        a.remove();
      });
    document.querySelectorAll('.menu__link').forEach(function (a) {
      var t = (a.textContent || '').trim().toLowerCase();
      if (t.indexOf('кабинет покупателя') >= 0) a.remove();
    });
  }

  function hideBlogLinks() {
    document.querySelectorAll('a[href*="blogs/blog"], a[data-navigation-link*="/blogs/blog"]').forEach(function (a) {
      a.remove();
    });
    document.querySelectorAll('.menu__link, a').forEach(function (a) {
      var t = (a.textContent || '').trim().toLowerCase();
      if (t === 'блог') a.remove();
    });
  }

  function ensureFooterLegalText() {
    var text =
      '© formfix 2024-2026 Любое использование либо копирование материалов или подборки материалов сайта, элементов дизайна и оформления допускается лишь с письменного разрешения правообладателя. Свидетельство на товарный знак formfix № 85324 от 11.06.2023 выдано РГП «Национальный институт интеллектуальной собственности» Министерства юстиции Российской Федерации.';
    var footer = document.querySelector('.widget-type_ff-footer') || document.querySelector('footer');
    if (!footer) return;
    if (footer.querySelector('.formfix-legal')) return;
    var div = document.createElement('div');
    div.className = 'formfix-legal';
    div.textContent = text;
    footer.appendChild(div);
  }

  function patchDeliveryKzToRuText(s) {
    if (!s || typeof s !== 'string') return s;
    var out = s;
    out = out.replace(/Яндекс Доставка по Алматы/gi, 'Яндекс Доставка по Москве');
    out = out.replace(/Экспресс-доставка по Алматы/gi, 'Экспресс-доставка по Москве');
    out = out.replace(/Доставка по Алматы за/gi, 'Доставка по Москве за');
    out = out.replace(/Доставим по Алматы/gi, 'Доставим по Москве');
    out = out.replace(/по Алматы за 4 часа/gi, 'по Москве за 4 часа');
    out = out.replace(/Экспресс-жеткізу\s+Алматы\s+бойынша/gi, 'Экспресс-жеткізу Мәскеу бойынша');
    out = out.replace(/Алматы бойынша/gi, 'Мәскеу бойынша');
    out = out.replace(/бүкіл Қазақстан бойынша/gi, 'бүкіл Ресей бойынша');
    out = out.replace(/Курьерская доставка по всему Казахстану/gi, 'Курьерская доставка по всей России');
    out = out.replace(/Быстро доставим заказ по всему Казахстану/gi, 'Быстро доставим заказ по всей России');
    out = out.replace(
      /Курьером или в отделение:\s*Казпочта,\s*DPD,\s*DHL/gi,
      'Курьером или в пункт выдачи: СДЭК, DPD, FedEx'
    );
    out = out.replace(/Казпочта,\s*DPD,\s*DHL/gi, 'СДЭК, DPD, FedEx');
    out = out.replace(/Курьером или в отделение:/gi, 'Курьером или в пункт выдачи:');
    out = out.replace(/г\.\s*Алматы/gi, 'г. Москва');
    try {
      out = out.replace(/(?<![а-яёА-ЯЁ])Астана(?![а-яёА-ЯЁ])/g, 'Санкт-Петербург');
      out = out.replace(/(?<![а-яёА-ЯЁ])Шымкент(?![а-яёА-ЯЁ])/g, 'Казань');
    } catch (e0) {}
    out = out.replace(/по\s+всему\s+Казахстану/gi, 'по всей России');
    out = out.replace(/по\s+Казахстану\b/gi, 'по России');
    return out;
  }

  function normalizeHeaderDeliveryTexts() {
    document.querySelectorAll('.widget-type_ff-text-slider .slide-text').forEach(function (el) {
      var h = el.innerHTML;
      var n = patchDeliveryKzToRuText(h);
      if (n !== h) el.innerHTML = n;
    });
    document.querySelectorAll('.widget-type_ff-product .tab-content').forEach(function (tab) {
      tab.querySelectorAll('p, li').forEach(function (el) {
        var h = el.innerHTML;
        var n = patchDeliveryKzToRuText(h);
        if (n !== h) el.innerHTML = n;
      });
    });
  }

  function normalizeOperatorImage() {
    var newSrc = '/slavyanka/operator_new.png';
    document.querySelectorAll('img[src*="operator_nobg.png"]').forEach(function (img) {
      img.setAttribute('src', newSrc);
      if (img.getAttribute('srcset')) img.setAttribute('srcset', '');
    });
    document.querySelectorAll('source[srcset*="operator_nobg.png"]').forEach(function (source) {
      source.setAttribute('srcset', newSrc);
      source.setAttribute('type', 'image/png');
    });
  }

  function normalizeBundleToggleRubles() {
    document.querySelectorAll('.bundle-toggle__savings').forEach(function (el) {
      var t = (el.textContent || '').replace(/\u00a0/g, ' ').trim();
      if (!t) return;
      var n = parseNumberFromText(t);
      if (!n) return;
      var rub = t.indexOf('₸') >= 0 || /kzt/i.test(t) ? Math.round(n * kztToRubFactor()) : Math.round(n);
      el.textContent = '-' + rub.toLocaleString('ru-RU') + ' ₽';
    });
  }

  function normalizeBundleRowPricesRubles() {
    document.querySelectorAll('.bundle-row__price').forEach(function (el) {
      var t = (el.textContent || '').replace(/\u00a0/g, ' ').trim();
      if (!t) return;
      var m = t.match(/([0-9]+(?:\.[0-9]+)?)\s*[×x*]\s*([0-9][0-9\s]*)\s*(₸|KZT|₽|RUB)?/i);
      if (!m) {
        if (t.indexOf('₸') >= 0) el.textContent = t.replace(/₸/g, '₽');
        return;
      }
      var qty = Number(m[1]) || 0;
      var unit = parseNumberFromText(m[2]);
      if (!qty || !unit) return;
      var cur = (m[3] || '').toUpperCase();
      var isKzt = cur.indexOf('KZT') >= 0 || m[3] === '₸' || t.indexOf('₸') >= 0;
      var unitRub = isKzt ? Math.round(unit * kztToRubFactor()) : Math.round(unit);
      el.textContent = qty.toFixed(1) + ' × ' + unitRub.toLocaleString('ru-RU') + ' ₽';
    });
  }

  function adaptDeliveryPageForRussia() {
    if (!/\/page\/delivery-options/i.test(location.pathname)) return;
    var allowed = ['cdek', 'сдэк', 'fedex', 'dpd'];
    document.querySelectorAll('table tr').forEach(function (tr) {
      var txt = (tr.textContent || '').toLowerCase();
      if (!txt.trim()) return;
      var hasCarrierWord =
        txt.indexOf('доставк') >= 0 ||
        txt.indexOf('яндекс') >= 0 ||
        txt.indexOf('dhl') >= 0 ||
        txt.indexOf('сдэк') >= 0 ||
        txt.indexOf('cdek') >= 0 ||
        txt.indexOf('fedex') >= 0 ||
        txt.indexOf('dpd') >= 0 ||
        txt.indexOf('казпочта') >= 0;
      if (!hasCarrierWord) return;
      var keep = allowed.some(function (w) {
        return txt.indexOf(w) >= 0;
      });
      if (!keep) tr.remove();
    });
    document.querySelectorAll('h1, h2, h3, p, li, td, span, a').forEach(function (el) {
      var t = el.textContent || '';
      if (!t) return;
      if (/по\s+всему\s+казахстан/i.test(t)) {
        el.textContent = t.replace(/по\s+всему\s+казахстан[ау]?/i, 'по всей России');
      }
      if (/казахстан/i.test(t) && /достав/i.test(t)) {
        el.textContent = t.replace(/казахстан[ау]?/gi, 'России');
      }
    });
  }

  function relCheckoutHref() {
    var depth = (location.pathname.match(/\//g) || []).length - 1;
    if (depth < 1) return 'cart_items.html';
    var prefix = new Array(depth).fill('..').join('/');
    return prefix + '/cart_items.html';
  }

  function openOverlay() {
    ensureOverlay();
    var overlay = document.getElementById('formfix-cart-overlay');
    var go = document.getElementById('formfix-cart-go-checkout');
    if (go) go.setAttribute('href', relCheckoutHref());
    renderDrawerBody();
    overlay.classList.add('is-open');
    document.body.style.overflow = 'hidden';
  }

  function closeOverlay() {
    var overlay = document.getElementById('formfix-cart-overlay');
    if (overlay) {
      overlay.classList.remove('is-open');
    }
    document.body.style.overflow = '';
  }

  function formatMoney(n) {
    return (Math.round(n)).toLocaleString('ru-RU') + ' ₽';
  }

  function renderDrawerBody() {
    var body = document.getElementById('formfix-cart-drawer-body');
    var sumEl = document.getElementById('formfix-cart-drawer-sum');
    if (!body) return;
    var lines = loadCart();
    if (lines.length === 0) {
      body.innerHTML = '<p class="formfix-cart-drawer__empty">Корзина пуста</p>';
      if (sumEl) sumEl.textContent = '0 ₽';
      return;
    }
    var html = '';
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      var key = lineKey(l);
      var sub = (Number(l.price) || 0) * (Number(l.quantity) || 1);
      html +=
        '<div class="formfix-cart-line" data-key="' +
        key.replace(/"/g, '') +
        '">' +
        '<div class="formfix-cart-line__name">' +
        escapeHtml(l.productName) +
        '</div>' +
        '<div class="formfix-cart-line__row">' +
        '<div class="formfix-cart-line__controls">' +
        '<button type="button" data-act="dec" data-key="' +
        key +
        '">-</button>' +
        '<span>' +
        (Number(l.quantity) || 1) +
        '</span>' +
        '<button type="button" data-act="inc" data-key="' +
        key +
        '">+</button>' +
        '<button type="button" class="formfix-cart-line__remove" data-act="rm" data-key="' +
        key +
        '">Удалить</button>' +
        '</div>' +
        '<div class="formfix-cart-line__meta">' +
        formatMoney(Number(l.price) || 0) +
        ' × ' +
        (Number(l.quantity) || 1) +
        ' = <strong>' +
        formatMoney(sub) +
        '</strong></div></div></div>';
    }
    body.innerHTML = html;
    body.onclick = function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var key = btn.getAttribute('data-key');
      var act = btn.getAttribute('data-act');
      var cur = loadCart().find(function (x) {
        return lineKey(x) === key;
      });
      if (!cur) return;
      var q = Number(cur.quantity) || 1;
      if (act === 'inc') setQty(key, q + 1);
      else if (act === 'dec') setQty(key, Math.max(1, q - 1));
      else if (act === 'rm') removeLine(key);
      renderDrawerBody();
      updateBadge();
    };
    if (sumEl) sumEl.textContent = formatMoney(cartSum(lines));
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function addFromCardForm(form) {
    var pid = form.getAttribute('data-product-id');
    if (!pid) return;
    var titleEl = form.querySelector('.card-title');
    var title = titleEl ? titleEl.textContent.trim() : 'Товар';
    var priceEl = form.querySelector('.card-bottom-price-cur');
    var rub0 = rubFromPriceText(priceEl && priceEl.textContent);
    var price = finalPriceRubs(pid, 0, rub0);
    var img = form.querySelector('.card-image img');
    var link = form.querySelector('a.card-title') || form.querySelector('a.card-image');
    var url = link ? link.getAttribute('href') || '' : '';
    addItem({
      productId: pid,
      variantId: 0,
      quantity: 1,
      price: price,
      productName: title,
      url: url,
      image: img ? img.getAttribute('src') || '' : '',
    });
  }

  function addFromProductForm(form) {
    var productEl = form.closest('.product') || document.querySelector('.product[data-product-id]');
    if (!productEl) return;
    var pid = productEl.getAttribute('data-product-id');
    var json = null;
    try {
      json = JSON.parse(productEl.getAttribute('data-product-json') || 'null');
    } catch (e1) {
      json = null;
    }
    var variantSel = form.querySelector('select[name="variant_id"]');
    var vid = variantSel ? variantSel.value : '0';
    var titleEl = form.querySelector('h1.product__title');
    var title = (titleEl && titleEl.textContent.trim()) || (json && json.title) || 'Товар';
    var variantLabel = '';
    var priceKzt = 0;
    if (json && json.variants && variantSel) {
      var v = json.variants.find(function (x) {
        return String(x.id) === String(vid);
      });
      if (v) {
        priceKzt =
          parseFloat(v.base_price) ||
          parseFloat(v.price) ||
          (v.old_prices && parseFloat(v.old_prices.min_price)) ||
          0;
        if (v.option_values && v.option_values.length) {
          variantLabel = v.option_values
            .map(function (ov) {
              return ov.title;
            })
            .join(', ');
        }
      }
    }
    var rub = 0;
    if (priceKzt) {
      rub = kztValueToRub(priceKzt);
    } else {
      var pc = form.querySelector('.product__price-cur');
      rub = rubFromPriceText(pc && pc.textContent);
    }
    var price = finalPriceRubs(pid || (json && json.id), vid || 0, rub);
    var name = variantLabel ? title + ' (' + variantLabel + ')' : title;
    var img =
      json && json.images && json.images[0]
        ? json.images[0].medium_url || json.images[0].url || ''
        : '';
    addItem({
      productId: pid || (json && json.id),
      variantId: vid || 0,
      quantity: 1,
      price: price,
      productName: name,
      url: location.pathname + location.search,
      image: img,
    });
  }

  function onCartFormSubmit(e, form) {
    e.preventDefault();
    if (form.classList.contains('product-form') || form.classList.contains('product__area-form')) {
      addFromProductForm(form);
    } else if (form.classList.contains('card')) {
      addFromCardForm(form);
    } else {
      if (form.querySelector('.product__title')) {
        addFromProductForm(form);
      } else if (form.getAttribute('data-product-id')) {
        addFromCardForm(form);
      }
    }
    updateBadge();
    openOverlay();
  }

  function bindOpenCart() {
    document.addEventListener(
      'click',
      function (e) {
        var a = e.target.closest('a.open-cart');
        if (!a) return;
        e.preventDefault();
        openOverlay();
      },
      true
    );
  }

  function bindFormSubmits() {
    document.addEventListener(
      'submit',
      function (e) {
        var form = e.target;
        if (!(form instanceof HTMLFormElement)) return;
        var act = (form.getAttribute('action') || '').toLowerCase();
        if (act.indexOf('cart_items') === -1) return;
        onCartFormSubmit(e, form);
      },
      true
    );
  }

  function blockQuickCheckout() {
    document.addEventListener(
      'click',
      function (e) {
        var t = e.target.closest('[data-quick-checkout]');
        if (t) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        t = e.target.closest('.product__buy-one-click .button');
        if (t && !t.classList.contains('formfix-product-add-btn')) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true
    );
  }

  function enhanceProductPages() {
    var forms = document.querySelectorAll('form.product-form, form.product__area-form');
    forms.forEach(function (form) {
      // заменить “Оформить заказ” на “Добавить в корзину”
      var qc = form.querySelector('[data-quick-checkout]');
      if (qc && !form.querySelector('.formfix-product-add-btn')) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'button button_wide formfix-product-add-btn';
        btn.textContent = 'Добавить в корзину';
        btn.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          addFromProductForm(form);
          updateBadge();
          openOverlay();
        });
        qc.replaceWith(btn);
      }

      // Матрасы: скрываем варианты “Новый/Уцененный” (оставляем размеры)
      var productEl = form.closest('.product');
      var title = '';
      if (productEl) {
        try {
          var pj = JSON.parse(productEl.getAttribute('data-product-json') || 'null');
          title = (pj && pj.title) || '';
        } catch (_) {}
      }
      if (title && title.toLowerCase().indexOf('матрас') >= 0) {
        var sel = form.querySelector('select[name=\"variant_id\"]');
        if (sel && !sel.getAttribute('data-formfix-trimmed')) {
          var opts = Array.prototype.slice.call(sel.options || []);
          opts.forEach(function (o) {
            var t = (o.text || '').toLowerCase();
            if (t.indexOf('уцен') >= 0) o.remove();
            else if (t.indexOf('загряз') >= 0) o.remove();
            else if (t.indexOf('излом') >= 0) o.remove();
          });
          sel.setAttribute('data-formfix-trimmed', '1');
        }
      }

      var vSel = form.querySelector('select[name=\"variant_id\"]');
      if (vSel && !vSel.getAttribute('data-formfix-price-refresh')) {
        vSel.setAttribute('data-formfix-price-refresh', '1');
        vSel.addEventListener('change', function () {
          var pe = form.closest('.product');
          if (pe) updateProductPriceDisplay(pe);
        });
      }

      ensureNativeVariantSelectVisible(form);
    });
  }

  function enhanceCards() {
    document.querySelectorAll('form.card[data-product-id]').forEach(function (form) {
      var bottom = form.querySelector('.card-bottom');
      if (!bottom || form.querySelector('.formfix-card-add-btn')) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'button button_primary formfix-card-add-btn';
      btn.textContent = 'В корзину';
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (cardNeedsVariantChoiceOnSite(form)) {
          var link = form.querySelector('a.card-title') || form.querySelector('a.card-image');
          var h = link && link.getAttribute('href');
          if (h) {
            try {
              var u = new URL(h, location.href);
              u.hash = 'product-detail-buy-area';
              location.assign(u.href);
            } catch (e6) {}
          }
          return;
        }
        addFromCardForm(form);
        updateBadge();
        openOverlay();
      });
      bottom.insertBefore(btn, bottom.firstChild);
    });
  }

  function bindEventBus() {
    if (!window.EventBus || typeof window.EventBus.subscribe !== 'function') return;
    try {
      window.EventBus.subscribe('add_items:insales:cart', function (data) {
        if (!data || !data.action || !data.action.currentItems || !data.action.currentItems.length) return;
        var it = data.action.currentItems[0];
        var pKzt =
          parseFloat(it.price) ||
          (parseFloat(it.total_price) && parseFloat(it.quantity)
            ? parseFloat(it.total_price) / (parseFloat(it.quantity) || 1)
            : 0);
        var rubE = kztValueToRub(pKzt);
        var price = finalPriceRubs(it.product_id, it.variant_id, rubE);
        addItem({
          productId: it.product_id,
          variantId: it.variant_id,
          quantity: parseInt(it.quantity, 10) || 1,
          price: price,
          productName: it.title || it.product_title || 'Товар',
          url: it.product_url || location.href,
          image: it.image_url || '',
        });
        updateBadge();
      });
    } catch (e2) {
      /* ignore */
    }
  }

  function renderCartPage() {
    if (document.body.getAttribute('data-formfix-cart-page') !== '1') return;
    var root = document.getElementById('formfix-cart-page-root');
    var checkout = document.getElementById('formfix-checkout-block');
    if (!root) return;
    var lines = loadCart();
    if (lines.length === 0) {
      root.innerHTML =
        '<p>Корзина пуста. <a href="index.html">Перейти в каталог</a></p>';
      if (checkout) checkout.hidden = true;
      return;
    }
    var rows = '';
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      var key = lineKey(l);
      var sub = (Number(l.price) || 0) * (Number(l.quantity) || 1);
      rows +=
        '<tr data-key="' +
        key +
        '"><td>' +
        escapeHtml(l.productName) +
        '</td><td>' +
        formatMoney(Number(l.price) || 0) +
        '</td><td><button type="button" class="button formfix-pg-dec" data-k="' +
        key +
        '">-</button> ' +
        (Number(l.quantity) || 1) +
        ' <button type="button" class="button formfix-pg-inc" data-k="' +
        key +
        '">+</button></td><td>' +
        formatMoney(sub) +
        '</td><td><button type="button" class="button formfix-pg-rm" data-k="' +
        key +
        '">Удалить</button></td></tr>';
    }
    root.innerHTML =
      '<table class="formfix-cart-table"><thead><tr><th>Товар</th><th>Цена</th><th>Кол-во</th><th>Сумма</th><th></th></tr></thead><tbody>' +
      rows +
      '</tbody></table>' +
      '<p><strong>Товары: ' +
      formatMoney(cartSum(lines)) +
      '</strong></p>' +
      '<p><strong>Доставка: ' +
      formatMoney(calcDeliveryFee(cartSum(lines))) +
      '</strong></p>' +
      '<p><strong>Итого к оплате: ' +
      formatMoney(cartGrandTotal(lines)) +
      '</strong></p>' +
      renderDeliveryInfo();
    if (checkout) checkout.hidden = false;

    root.onclick = function (e) {
      var b = e.target.closest('button[data-k]');
      if (!b) return;
      var key = b.getAttribute('data-k');
      var cur = loadCart().find(function (x) {
        return lineKey(x) === key;
      });
      if (!cur) return;
      var q = Number(cur.quantity) || 1;
      if (b.classList.contains('formfix-pg-inc')) setQty(key, q + 1);
      else if (b.classList.contains('formfix-pg-dec')) setQty(key, Math.max(1, q - 1));
      else if (b.classList.contains('formfix-pg-rm')) removeLine(key);
      renderCartPage();
      updateBadge();
    };
  }

  function renderDeliveryInfo() {
    return (
      '<section class="formfix-delivery">' +
      '<h3 class="formfix-delivery__title">Доставка по СНГ</h3>' +
      '<p class="formfix-delivery__lead">Отправка со склада в Красноярске. Бесплатно от 10 000 ₽, ниже 10 000 ₽ — фиксированная доставка 590 ₽.</p>' +
      '<ul class="formfix-delivery__list">' +
      '<li><strong>СДЭК:</strong> ПВЗ/курьер по РФ и СНГ, Москва и МО 3-5 дней, регионы 3-10 дней.</li>' +
      '<li><strong>Передача в ТК:</strong> до 11:00 МСК — в тот же день, после 11:00 — на следующий рабочий.</li>' +
      '<li><strong>Курьер:</strong> рабочие дни, ориентир 09:00/10:00-18:00. Выходные заказы уходят в ближайший рабочий.</li>' +
      '<li><strong>Хранение в ПВЗ:</strong> СДЭК 14 дней, DPD 7 дней, FedEx 7 дней.</li>' +
      '</ul>' +
      '</section>'
    );
  }

  function bindCheckoutForm() {
    var form = document.getElementById('formfix-checkout-form');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var errEl = document.getElementById('formfix-checkout-error');
      if (errEl) {
        errEl.hidden = true;
        errEl.textContent = '';
      }
      var name = (document.getElementById('formfix-co-name') || {}).value || '';
      var phone = (document.getElementById('formfix-co-phone') || {}).value || '';
      var comment = (document.getElementById('formfix-co-comment') || {}).value || '';
      var agree = document.getElementById('formfix-co-agree');
      if (!agree || !agree.checked) {
        if (errEl) {
          errEl.textContent = 'Подтвердите согласие на обработку данных';
          errEl.hidden = false;
        }
        return;
      }
      if (!name.trim()) {
        if (errEl) {
          errEl.textContent = 'Укажите имя';
          errEl.hidden = false;
        }
        return;
      }
      if (!phone.trim()) {
        if (errEl) {
          errEl.textContent = 'Укажите телефон';
          errEl.hidden = false;
        }
        return;
      }
      var lines = loadCart();
      if (!lines.length) {
        if (errEl) {
          errEl.textContent = 'Корзина пуста';
          errEl.hidden = false;
        }
        return;
      }
      redirectToPaymentAfterCheckout(name, phone, comment);
    });
  }

  function init() {
    bindOpenCart();
    bindFormSubmits();
    blockQuickCheckout();
    bindGoCardScroll();
    bindEventBus();
    enhanceProductPages();
    enhanceCards();
    refreshVisiblePrices();
    scheduleHousekeeping();
    updateBadge();
    renderCartPage();
    bindCheckoutForm();
    window.addEventListener('formfix-prices-ready', function () {
      refreshVisiblePrices();
    });
    window.addEventListener('formfix-cart-change', function () {
      updateBadge();
      if (document.getElementById('formfix-cart-overlay') && document.getElementById('formfix-cart-overlay').classList.contains('is-open')) {
        renderDrawerBody();
      }
      if (document.body.getAttribute('data-formfix-cart-page') === '1') {
        renderCartPage();
      }
    });

    var mo = new MutationObserver(function () {
      scheduleRefreshVisiblePrices();
      scheduleHousekeeping();
    });
    mo.observe(document.body, { childList: true, subtree: true });

    window.addEventListener('hashchange', function () {
      if (location.hash === '#product-detail-buy-area') {
        setTimeout(scrollToProductBuyArea, 50);
      }
    });
    if (location.hash === '#product-detail-buy-area') {
      setTimeout(scrollToProductBuyArea, 120);
    }
  }

  function start() {
    function onReady() {
      Promise.all([loadPriceOverrides(), loadSiteSettings()]).finally(function () {
        init();
      });
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', onReady, { once: true });
    } else {
      onReady();
    }
  }

  start();
})();
