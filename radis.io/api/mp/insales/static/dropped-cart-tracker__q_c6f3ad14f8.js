/**
 * Трекер брошенной корзины для InSales.
 * Подключается на сайте магазина, использует EventBus и ajaxAPI (окружение InSales).
 *
 * Вариант 1 — автозапуск по параметрам в URL (достаточно одного тега):
 *   <script src="https://YOUR_MP_HOST/insales/static/dropped-cart-tracker.js?endpoint=https://YOUR_MP_HOST/insales/webhooks&client_id=XXX&config_id=YYY"></script>
 *
 * Вариант 2 — ручной вызов:
 *   <script src="https://YOUR_MP_HOST/insales/static/dropped-cart-tracker.js"></script>
 *   <script>
 *   startDroppedCartTrack({ endpoint: "...", client_id: "XXX", config_id: "YYY" });
 *   </script>
 */

(function () {
    "use strict";

    var countTrying = 0;
    var MAX_TRIES = 10;
    var RETRY_DELAY_MS = 200;

    function sendToBackend(url, payload) {
        try {
            var json = JSON.stringify(payload);
            if (navigator.sendBeacon) {
                navigator.sendBeacon(url, new Blob([json], { type: "application/json" }));
            } else {
                var xhr = new XMLHttpRequest();
                xhr.open("POST", url, true);
                xhr.setRequestHeader("Content-Type", "application/json");
                xhr.send(json);
            }
        } catch (e) {
            console.log("DroppedCartTrack: send error", e);
        }
    }

    function buildCartPayload(cart) {
        var items = [];
        (cart.items || []).forEach(function (item) {
            items.push({
                product_id: item.product_id,
                stock_item_id: item.stock_item_id,
                external_id: item.product_id + "-" + item.stock_item_id,
                quantity: item.quantity,
                sale_price: item.sale_price
            });
        });
        return {
            cart_id: (cart.order && cart.order.client_info && cart.order.client_info.id)
                ? Date.now().toString() + cart.order.client_info.id
                : Date.now().toString(),
            items: items
        };
    }

    function run(config) {
        try {
            var pathname = (window.location && window.location.pathname || "").toLowerCase();
            if (pathname.indexOf("/checkout") === 0 || pathname.indexOf("/checkouts") === 0) {
                return;
            }
        } catch (e) {
        }

        if (typeof ajaxAPI === "undefined" || typeof EventBus === "undefined") {
            if (countTrying >= MAX_TRIES) return;
            countTrying += 1;
            setTimeout(function () { run(config); }, RETRY_DELAY_MS);
            return;
        }

        var urlCart = [config.endpoint.replace(/\/$/, ""), config.client_id, config.config_id, "dropped_cart"].join("/");

        function sendOpenCart() {
            if (window.location.pathname !== "/cart_items") return;
            ajaxAPI.shop.client.get()
                .done(function (client) {
                    if (!client) return;
                    ajaxAPI.cart.get().done(function (cart) {
                        var payload = buildCartPayload(cart);
                        payload.client_id = client.id;
                        if (client.email) payload.email = client.email;
                        payload.event = "open_cart";
                        payload.site_url = window.location.origin;
                        sendToBackend(urlCart, payload);
                    });
                })
                .fail(function () {});
        }

        function sendCartChange() {
            ajaxAPI.cart.get()
                .done(function (cart) {
                    if (!cart.items || cart.items.length === 0) return;
                    var payload = buildCartPayload(cart);
                    payload.event = "cart";
                    payload.site_url = window.location.origin;
                    ajaxAPI.shop.client.get()
                        .done(function (client) {
                            if (client) {
                                payload.client_id = client.id;
                                if (client.email) payload.email = client.email;
                            }
                            sendToBackend(urlCart, payload);
                        })
                        .fail(function () {
                            sendToBackend(urlCart, payload);
                        });
                })
                .fail(function () {});
        }

        sendOpenCart();
        EventBus.subscribe("always:insales:cart", sendCartChange);
    }

    window.startDroppedCartTrack = function (config) {
        if (!config || !config.endpoint || !config.client_id || !config.config_id) {
            console.log("DroppedCartTrack: нужны endpoint, client_id, config_id");
            return;
        }
        run(config);
    };

    function parseQuery(url) {
        var query = (url || "").split("?")[1] || "";
        var params = {};
        query.split("&").forEach(function (pair) {
            var p = pair.split("=");
            if (p[0]) params[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || "").replace(/\+/g, " "));
        });
        return params;
    }

    var script = document.currentScript || (function () {
        var scripts = document.getElementsByTagName("script");
        return scripts[scripts.length - 1];
    }());
    if (script && script.src) {
        var q = parseQuery(script.src);
        if (q.endpoint && q.client_id && q.config_id) {
            run({ endpoint: q.endpoint, client_id: q.client_id, config_id: q.config_id });
        }
    }
})();
