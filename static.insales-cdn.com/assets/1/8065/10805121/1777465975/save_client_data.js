(function () {
  try {
    var paths = ['/new_order', '/orders', '/cart_items', '/cart'];

    for (var i = 0; i < paths.length; i++) {
      if (window.location.pathname.indexOf(paths[i]) !== -1) {
        return;
      }
    }

    var queryParams = ['ttclid', 'fbclid', 'utm_source', 'utm_campaign', 'utm_content'];
    var queryExtracted = window._HELPERS.getQueryParams(queryParams) || {};

    queryExtracted.landing_url = window.location.href;

    window._HELPERS.setSessionItems(queryExtracted);
  } catch (err) {
    console.error(err);
  }
})();
