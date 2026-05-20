document.addEventListener('DOMContentLoaded', function () {
  var orderCustomFieldsDict = {
    esm_url: '126729721',
    esm_ip_address: '126729729',
    esm_useragent: '126748321',
    esm_meta_fbc: '126748097',
    esm_meta_fbp: '126748105',
    esm_meta_fbclid: '126748113',
    esm_tiktok_ttclid: '126748121',
    esm_tiktok_ttp: '126748129',
    esm_utm_source: '126748345',
    esm_utm_campaign: '126748337',
    esm_utm_content: '126748329',
    esm_yandex_metrika_ym_uid: '126748353',
    esm_ga4_sessionid: '126770657',
    esm_ga4_clientid: '126770665'
  };

  var fieldSelectors = [];
  var keys = Object.keys(orderCustomFieldsDict);

  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    var value = orderCustomFieldsDict[key];

    if (value !== undefined && value !== null) {
      fieldSelectors.push('#order_field_' + value);
    }
  }

  var fieldSelector = fieldSelectors.join(',');

  function markOneInput(el) {
    el.classList.toggle('esm_hidden', !!el.querySelector(fieldSelector));
  }

  function markQuickCheckoutInputs(root) {
    var elements = (root || document).querySelectorAll('.m-input');
    for (var i = 0; i < elements.length; i++) {
      markOneInput(elements[i]);
    }
  }

  var interval = setInterval(function () {
    markQuickCheckoutInputs(document);
  }, 2000);

  setTimeout(function () {
    clearInterval(interval);
  }, 20000);

  var observer = new MutationObserver(function (mutations) {
    mutations.forEach(function (mutation) {
      mutation.addedNodes.forEach(function (node) {
        if (node.nodeType !== 1) return;

        if (node.matches && node.matches('.m-input')) {
          markOneInput(node);
        } else if (node.querySelector && node.querySelector('.m-input')) {
          markQuickCheckoutInputs(node);
        }
      });
    });
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
});
