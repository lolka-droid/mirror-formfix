(function () {
  var ORDER_CUSTOM_FIELDS = {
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

  var SESSION_TO_FIELD = {
    landing_url: 'esm_url',
    ttclid: 'esm_tiktok_ttclid',
    fbclid: 'esm_meta_fbclid',
    utm_source: 'esm_utm_source',
    utm_campaign: 'esm_utm_campaign',
    utm_content: 'esm_utm_content'
  };

  var COOKIE_TO_FIELD = {
    _fbc: 'esm_meta_fbc',
    _fbp: 'esm_meta_fbp',
    _ttp: 'esm_tiktok_ttp'
  };

  var STARTED = false;
  var IP_REQUEST_IN_FLIGHT = false;
  var RETRY_TIMEOUTS = [0, 1000, 2500, 5000, 8000];

  var GA4_tracker_id = "749ZKLM7J0";
  var YM_tracker_id = 91665238;

  function getSelectors(parameterName) {
    var selectors = [
      'div.co-input--' + parameterName + ' > input.co-input-field'
    ];

    var parameterCode = ORDER_CUSTOM_FIELDS[parameterName];
    if (parameterCode) {
      selectors.push(
        'input[name="order[fields_values_attributes][' + parameterCode + '][value]"]'
      );
    }

    return selectors;
  }

  function setValueBySelectors(selectors, value) {
    if (!selectors || !selectors.length || value === undefined || value === null || value === '') {
      return;
    }

    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el && el.value !== String(value)) {
        el.value = String(value);
      }
    }
  }

  function setField(parameterName, value) {
    if (!parameterName || value === undefined || value === null || value === '') {
      return;
    }

    setValueBySelectors(getSelectors(parameterName), value);
  }

  function fillSessionAndCookieFields() {
    var sessionKeys = ['ttclid', 'fbclid', 'utm_source', 'utm_campaign', 'utm_content', 'landing_url'];
    var sessionExtracted = window._HELPERS.getSessionItems(sessionKeys) || {};
    var cookiesExtracted = window._HELPERS.getCookies(['_fbc', '_fbp', '_ttp', '_ga', '_ga_' + GA4_tracker_id]) || {};

    var sessionKeysList = Object.keys(sessionExtracted);
    for (var i = 0; i < sessionKeysList.length; i++) {
      var sessionKey = sessionKeysList[i];
      var sessionField = SESSION_TO_FIELD[sessionKey];
      if (sessionField) {
        setField(sessionField, sessionExtracted[sessionKey]);
      }
    }

    var cookieKeysList = Object.keys(cookiesExtracted);
    for (var j = 0; j < cookieKeysList.length; j++) {
      var cookieKey = cookieKeysList[j];
      var cookieField = COOKIE_TO_FIELD[cookieKey];
      if (cookieField) {
        setField(cookieField, cookiesExtracted[cookieKey]);
      }
    }

    return cookiesExtracted;
  }

  function fillUserAgent() {
    setField('esm_useragent', navigator.userAgent || '');
  }

  function fillGa4ClientId(cookiesExtracted) {
    var gaClientId = '';
    var gaCookieValue = cookiesExtracted && cookiesExtracted._ga;

    if (gaCookieValue) {
      var gaParts = gaCookieValue.split('.');
      if (gaParts.length >= 4) {
        gaClientId = gaParts[2] + '.' + gaParts[3];
      }
    }

    setField('esm_ga4_clientid', gaClientId);
  }

  function fillGa4SessionId(cookiesExtracted) {
    var ga4SessionId = '';
    var gaSessionCookieValue = cookiesExtracted && cookiesExtracted["_ga_" + GA4_tracker_id];

    if (gaSessionCookieValue) {
      var match = gaSessionCookieValue.match(/(?:^|[.$])s(\d+)/);
      if (match && match[1]) {
        ga4SessionId = match[1];
      }
    }

    if (ga4SessionId) {
      setField('esm_ga4_sessionid', ga4SessionId);
    }
  }

  function fillYmClientId() {
    if (typeof ym !== 'function') {
      return;
    }

    try {
      ym(YM_tracker_id, 'getClientID', function (clientID) {
        if (clientID) {
          setField('esm_yandex_metrika_ym_uid', clientID);
        }
      });
    } catch (err) {
      console.error(err);
    }
  }

  function fillIpAddress() {
    var cachedIpData = window._HELPERS.getSessionItems(['esm_ip_address']) || {};
    var cachedIp = cachedIpData.esm_ip_address;
    if (cachedIp) {
      setField('esm_ip_address', cachedIp);
      return;
    }

    if (IP_REQUEST_IN_FLIGHT) {
      return;
    }

    IP_REQUEST_IN_FLIGHT = true;

    window._HELPERS.xhr('GET', 'https://elbrus.ecom-solutions-it.kz/api/get-client')
      .then(function (response) {
        try {
          var data = typeof response === 'string' ? JSON.parse(response || '{}') : response;
          var ipAddress = data && data.ip;

          if (ipAddress) {
            window._HELPERS.setSessionItems({ esm_ip_address: ipAddress });
            setField('esm_ip_address', ipAddress);
          }
        } catch (err) {
          console.error(err);
        }
      })
      .catch(function (err) {
        console.error(err);
      })
      .then(function () {
        IP_REQUEST_IN_FLIGHT = false;
      });
  }

  function fillTrackingFields() {
    var cookiesExtracted = fillSessionAndCookieFields();

    fillUserAgent();
    fillGa4ClientId(cookiesExtracted);
    fillGa4SessionId(cookiesExtracted);
    fillYmClientId();
    fillIpAddress();
  }

  function scheduleRetries() {
    for (var i = 0; i < RETRY_TIMEOUTS.length; i++) {
      (function (delay) {
        setTimeout(function () {
          fillTrackingFields();
        }, delay);
      })(RETRY_TIMEOUTS[i]);
    }
  }

  function start() {
    if (STARTED) {
      return;
    }

    STARTED = true;

    window._HELPERS.waitForOtherElements(
      function () {
        scheduleRetries();
      },
      document,
      100,
      200,
      'input.co-input-field, input[name^="order[fields_values_attributes]"]'
    );
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
