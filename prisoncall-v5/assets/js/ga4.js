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

    try {
      window.gtag('get', GA_ID, 'linker_param', function (linkerParam) {
        finish(linkerParam || '');
      });
    } catch (e) {
      finish('');
    }

    window.setTimeout(function () { finish(''); }, 1500);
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
