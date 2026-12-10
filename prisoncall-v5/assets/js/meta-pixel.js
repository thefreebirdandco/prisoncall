/**
 * Meta Pixel events beyond the base PageView.
 *
 * PageView on the first load is sent by the base snippet in _middleware.js.
 * This file sends PageView again only after a client-side route change.
 *
 * ViewContent fires on the plan page once the live plan price is known.
 * InitiateCheckout, AddPaymentInfo and Purchase are intentionally absent —
 * Shopify's Facebook & Instagram app sends those from checkout.
 */
(function () {
  'use strict';

  if (typeof window.fbq !== 'function') return;

  var lastUrl = location.pathname + location.search;
  var lastViewKey = '';

  function isPlanPage() {
    var path = location.pathname || '/';
    return /(?:^|\/)choose-plan(?:\.html)?$/i.test(path) || /\/products\//i.test(path);
  }

  function planPrice(plan) {
    if (!plan || plan.price == null) return null;
    var amount = typeof plan.price === 'number' ? plan.price : parseFloat(plan.price);
    return Number.isFinite(amount) ? amount : null;
  }

  function trackViewContent() {
    if (!isPlanPage()) return;

    function send() {
      var pricing = window.PRICING;
      if (!pricing || !pricing.plans) return false;

      var key = window.selectedPlan && pricing.plans[window.selectedPlan]
        ? window.selectedPlan
        : (pricing.plans.monthly ? 'monthly' : null);
      if (!key) {
        var keys = Object.keys(pricing.plans);
        key = keys.length ? keys[0] : null;
      }
      var plan = key ? pricing.plans[key] : null;
      var value = planPrice(plan);
      if (!plan || value == null) return false;

      var contentName = plan.label || key;
      var viewKey = location.pathname + '|' + contentName + '|' + value;
      if (viewKey === lastViewKey) return true;
      lastViewKey = viewKey;

      window.fbq('track', 'ViewContent', {
        content_name: contentName,
        value: value,
        currency: 'AUD'
      });
      return true;
    }

    if (send()) return;

    if (typeof window.whenPricingReady === 'function') {
      window.whenPricingReady(function (ok) {
        if (ok) send();
      });
      return;
    }

    var tries = 0;
    var timer = window.setInterval(function () {
      tries += 1;
      if (typeof window.whenPricingReady === 'function') {
        window.clearInterval(timer);
        window.whenPricingReady(function (ok) {
          if (ok) send();
        });
      } else if (send() || tries > 80) {
        window.clearInterval(timer);
      }
    }, 100);
  }

  function onRouteChange() {
    var url = location.pathname + location.search;
    if (url === lastUrl) return;
    lastUrl = url;
    lastViewKey = '';
    window.fbq('track', 'PageView');
    trackViewContent();
  }

  var originalPushState = history.pushState;
  history.pushState = function () {
    originalPushState.apply(history, arguments);
    onRouteChange();
  };

  var originalReplaceState = history.replaceState;
  history.replaceState = function () {
    originalReplaceState.apply(history, arguments);
    onRouteChange();
  };

  window.addEventListener('popstate', onRouteChange);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', trackViewContent);
  } else {
    trackViewContent();
  }
})();
