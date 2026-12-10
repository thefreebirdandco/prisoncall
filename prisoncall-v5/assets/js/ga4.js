/**
 * GA4 events and checkout linker.
 *
 * The base gtag snippet is injected by functions/_middleware.js on
 * prisoncall.com.au and www.prisoncall.com.au only. This file is loaded
 * from that snippet.
 *
 * view_item_list fires once on /choose-plan.
 * begin_checkout fires when a page calls pcGoToGaCheckout before a
 * JavaScript redirect to Shopify. gtag only decorates ordinary <a> clicks,
 * so the _gl linker parameter is appended to the checkout URL here.
 *
 * Do not pass names, emails, phone numbers, or prison details.
 */
(function () {
  'use strict';

  /* Destination inside Google tag GT-MQRDJHWF.
     gtag('get') resolves client_id and session_id for this ID.
     The same calls time out for GT-MQRDJHWF, and linker_param is not returned. */
  var GA_ID = 'G-3GM2MTF9M7';
  var viewSent = false;

  function isChoosePlan() {
    var path = window.location.pathname || '/';
    return /(?:^|\/)choose-plan(?:\.html)?\/?$/i.test(path);
  }

  function trackViewItemList() {
    if (viewSent || !isChoosePlan()) return;
    if (typeof window.gtag !== 'function') return;
    viewSent = true;
    window.gtag('event', 'view_item_list', { item_list_name: 'choose_plan' });
  }

  function appendLinker(url, linkerParam) {
    if (!linkerParam || linkerParam.indexOf('_gl=') === -1) return url;
    if (url.indexOf('_gl=') !== -1) return url;
    var hash = '';
    var hashAt = url.indexOf('#');
    if (hashAt !== -1) {
      hash = url.slice(hashAt);
      url = url.slice(0, hashAt);
    }
    return url + (url.indexOf('?') === -1 ? '?' : '&') + linkerParam + hash;
  }

  var LINKER_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.';

  function encodeLinker(value) {
    var out = [];
    var text = String(value);
    for (var i = 0; i < text.length; i += 3) {
      var has1 = i + 1 < text.length;
      var has2 = i + 2 < text.length;
      var c0 = text.charCodeAt(i);
      var c1 = has1 ? text.charCodeAt(i + 1) : 0;
      var c2 = has2 ? text.charCodeAt(i + 2) : 0;
      var n1 = (c0 >> 2);
      var n2 = ((c0 & 3) << 4) | (c1 >> 4);
      var n3 = ((c1 & 15) << 2) | (c2 >> 6);
      var n4 = c2 & 63;
      if (!has2) {
        n4 = 64;
        if (!has1) n3 = 64;
      }
      out.push(LINKER_ALPHABET.charAt(n1), LINKER_ALPHABET.charAt(n2), LINKER_ALPHABET.charAt(n3), LINKER_ALPHABET.charAt(n4));
    }
    return out.join('');
  }

  function linkerChecksum(payload) {
    var table = linkerChecksum.table;
    if (!table) {
      table = new Array(256);
      for (var i = 0; i < 256; i++) {
        var crc = i;
        for (var bit = 0; bit < 8; bit++) {
          crc = (crc & 1) ? ((crc >>> 1) ^ 3988292384) : (crc >>> 1);
        }
        table[i] = crc;
      }
      linkerChecksum.table = table;
    }
    var material = [
      navigator.userAgent,
      String(new Date().getTimezoneOffset()),
      navigator.language || navigator.userLanguage || '',
      String(Math.floor(Date.now() / 60000)),
      payload
    ].join('*');
    var sum = 4294967295;
    for (var n = 0; n < material.length; n++) {
      sum = (sum >>> 8) ^ table[(sum ^ material.charCodeAt(n)) & 255];
    }
    return ((sum ^ -1) >>> 0).toString(36);
  }

  function readCookie(name) {
    var match = document.cookie.match(new RegExp('(?:^|; )' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)'));
    return match ? decodeURIComponent(match[1]) : '';
  }

  function gtagGet(field, done) {
    var finished = false;
    function finish(value) {
      if (finished) return;
      finished = true;
      done(value);
    }
    try {
      window.gtag('get', GA_ID, field, function (value) { finish(value); });
    } catch (e) {
      finish(undefined);
    }
    window.setTimeout(function () { finish(undefined); }, 1500);
  }

  /* linker_param is not implemented by the current Google tag script.
     client_id and session_id do resolve for G-3GM2MTF9M7. The _gl payload
     uses the client id plus the GA session cookie (which contains that session id). */
  function linkerFromIds(clientId, sessionId) {
    if (!clientId) return '';
    var sessionCookie = readCookie('_ga_' + GA_ID.slice(2));
    var sessionValue = sessionCookie ? sessionCookie.replace(/^GS\d+\.\d+\./, '') : '';
    if (!sessionValue && sessionId) sessionValue = 's' + sessionId;
    if (sessionId && sessionValue.indexOf(String(sessionId)) === -1 && sessionCookie) {
      sessionValue = sessionCookie.replace(/^GS\d+\.\d+\./, '');
    }
    if (!sessionValue) return '';
    var payload = ['_ga', encodeLinker(clientId), '_ga_' + GA_ID.slice(2), encodeLinker(sessionValue)].join('*');
    return '_gl=1*' + linkerChecksum(payload) + '*' + payload;
  }

  function decorateCheckoutUrl(url, done) {
    var finished = false;
    function finish(linkerParam) {
      if (finished) return;
      finished = true;
      done(appendLinker(url, linkerParam || ''));
    }

    if (typeof window.gtag !== 'function') {
      finish('');
      return;
    }

    gtagGet('linker_param', function (linkerParam) {
      if (linkerParam && String(linkerParam).indexOf('_gl=') !== -1) {
        finish(String(linkerParam));
        return;
      }
      gtagGet('client_id', function (clientId) {
        gtagGet('session_id', function (sessionId) {
          finish(linkerFromIds(clientId, sessionId));
        });
      });
    });
  }

  /**
   * Send begin_checkout, append _gl, then redirect.
   * params: { currency, value, items: [{ item_name, price? }] }
   * Falls through to a plain redirect if gtag is unavailable.
   */
  window.pcGoToGaCheckout = function (url, params) {
    if (!url) return;

    if (typeof window.gtag === 'function') {
      var items = params && params.items && params.items.length
        ? params.items
        : [{ item_name: 'Prisoncall plan' }];
      var payload = { currency: 'AUD', items: items, transport_type: 'beacon' };
      if (params && params.value != null && isFinite(Number(params.value))) {
        payload.value = Number(params.value);
      }
      window.gtag('event', 'begin_checkout', payload);
    }

    decorateCheckoutUrl(url, function (next) {
      window.location.href = next;
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', trackViewItemList);
  } else {
    trackViewItemList();
  }
})();
