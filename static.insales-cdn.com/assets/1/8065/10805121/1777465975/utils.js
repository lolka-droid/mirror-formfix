window._HELPERS = {};

// XHR запрос
window._HELPERS.xhr = function xhr(method, url, config, body, formData) {
  var xhrRequest;
  var option;
  var value;
  var headers;
  var headerName;
  var headerValue;
  var _body;

  xhrRequest = new XMLHttpRequest();
  xhrRequest.open(method, url, true);
  xhrRequest.timeout = 15000;

  if (config) {
    for (var _i = 0, _a = Object.entries(config); _i < _a.length; _i++) {
      var _b = _a[_i];
      option = _b[0];
      value = _b[1];

      if (option === 'headers') {
        headers = value;

        for (var _c = 0, _d = Object.entries(headers); _c < _d.length; _c++) {
          var _e = _d[_c];
          headerName = _e[0];
          headerValue = _e[1];
          xhrRequest.setRequestHeader(headerName, headerValue);
        }

        continue;
      }

      xhrRequest[option] = value;
    }
  } else if (method === 'POST') {
    xhrRequest.setRequestHeader('Content-Type', 'application/json');
  }

  if (body) {
    _body = JSON.stringify(body);
  } else if (formData) {
    _body = formData;
  }

  return new Promise(function (res, rej) {
    xhrRequest.onload = function () {
      if (this.status === 200) {
        if (this.responseType === 'arraybuffer') {
          res(this);
        } else {
          res(this.response);
        }
      } else {
        rej(this.response);
      }
    };

    xhrRequest.onerror = function (e) {
      rej(e);
    };

    xhrRequest.send(_body || null);
  });
};

// Ожидание нужных элементов
window._HELPERS.waitForOtherElements = function waitForOtherElements(
  cb,
  searchInEl,
  tickCap,
  intervalMs,
  waitSelectors,
  checkElCb
) {
  var tick = 0;

  return new Promise(function (res) {
    var interval = setInterval(function () {
      if (++tick > tickCap) {
        clearInterval(interval);
        return res();
      }

      var readyEls = [];
      var lastEl = null;

      if (!Array.isArray(waitSelectors)) {
        waitSelectors = [waitSelectors];
      }

      for (var i = 0; i < waitSelectors.length; i++) {
        var selector = waitSelectors[i];
        if (!selector) continue;

        var element = searchInEl.querySelector(selector);
        if (!element) return;

        var isReady = checkElCb ? checkElCb(element, i) : element;
        if (!isReady) return;

        readyEls.push(element);
        lastEl = element;
      }

      clearInterval(interval);
      return res(cb(null, readyEls, lastEl));
    }, intervalMs);
  });
};

// Debounce
window._HELPERS.debounce = function debounce(cb) {
  var timer = null;

  return function () {
    var args = [];

    for (var _i = 0; _i < arguments.length; _i++) {
      args[_i] = arguments[_i];
    }

    if (timer) {
      clearTimeout(timer);
    }

    timer = setTimeout(function () {
      return cb.apply(void 0, args);
    }, 500);
  };
};

// Отслеживание перерисовки элемента
window._HELPERS.addMutationObserver = function addMutationObserver(
  selector,
  doAfter,
  config,
  findIn
) {
  if (findIn === void 0) {
    findIn = document;
  }

  var callback = function (mutationList) {
    doAfter(mutationList);
  };

  var localObserver = new MutationObserver(callback);
  var targetNode = null;

  if (Object.prototype.hasOwnProperty.call(selector, 'id')) {
    targetNode = findIn.getElementById(selector.id);
  } else if (Object.prototype.hasOwnProperty.call(selector, 'className')) {
    var collection = findIn.getElementsByClassName(selector.className);
    if (collection && collection[0]) {
      targetNode = collection[0];
    }
  } else if (Object.prototype.hasOwnProperty.call(selector, 'querySelector')) {
    targetNode = findIn.querySelector(selector.querySelector);
  }

  if (!targetNode) {
    return null;
  }

  var observerConfig = config || {
    attributes: true,
    childList: true,
    subtree: true,
    characterData: true
  };

  localObserver.observe(targetNode, observerConfig);
  return localObserver;
};

window._HELPERS.getCookies = function getCookies(keys) {
  var cookies = document.cookie.split(';');
  var extractedCookies = {};

  for (var i = 0; i < cookies.length; i++) {
    var parts = cookies[i].trim().split('=');
    var key = parts[0];
    var value = parts.slice(1).join('=');

    if (keys.indexOf(key) !== -1) {
      try {
        extractedCookies[key] = decodeURIComponent(value || '');
      } catch (e) {
        extractedCookies[key] = value || '';
      }

      if (keys.length === Object.keys(extractedCookies).length) {
        return extractedCookies;
      }
    }
  }

  return extractedCookies;
};

window._HELPERS.getSessionItems = function getSessionItems(keys, store) {
  var storage = store || (window.sessionStorage ? window.sessionStorage : null);
  var extracted = {};
  if (!storage || !keys || !keys.length) return extracted;

  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    var raw = null;

    try {
      raw = storage.getItem(k);
    } catch (error) {
      continue;
    }

    if (raw !== null) {
      try {
        extracted[k] = decodeURIComponent(raw);
      } catch (e) {
        extracted[k] = raw;
      }

      if (Object.keys(extracted).length === keys.length) {
        return extracted;
      }
    }
  }

  return extracted;
};

window._HELPERS.setSessionItems = function setSessionItems(obj, store) {
  var storage = store || (window.sessionStorage ? window.sessionStorage : null);
  if (!storage || !obj) return;

  try {
    var keys = Object.keys(obj);

    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var value = obj[key];

      if (value !== undefined && value !== null) {
        storage.setItem(key, String(value));
      }
    }
  } catch (err) {
    console.error(err);
  }
};

window._HELPERS.getQueryParams = function getQueryParams(keys, url) {
  var extracted = {};
  if (!keys || !keys.length) return extracted;

  var search = '';

  if (typeof url === 'string') {
    var qIndex = url.indexOf('?');
    if (qIndex !== -1) search = url.slice(qIndex + 1);
  } else if (typeof window !== 'undefined' && window.location && window.location.search) {
    search = window.location.search.slice(1);
  }

  if (typeof URLSearchParams !== 'undefined') {
    var params = new URLSearchParams(search);

    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (params.has(k)) {
        extracted[k] = params.get(k);
        if (Object.keys(extracted).length === keys.length) return extracted;
      }
    }

    return extracted;
  }

  var pairs = search ? search.split('&') : [];
  for (var j = 0; j < pairs.length; j++) {
    if (!pairs[j]) continue;

    var kv = pairs[j].split('=');
    var key = decodeURIComponent(kv[0].replace(/\+/g, ' '));

    if (keys.indexOf(key) !== -1 && !(key in extracted)) {
      var value = kv.length > 1 ? kv.slice(1).join('=') : '';
      extracted[key] = decodeURIComponent(value.replace(/\+/g, ' '));

      if (Object.keys(extracted).length === keys.length) {
        return extracted;
      }
    }
  }

  return extracted;
};
