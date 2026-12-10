/**
 * Site-wide Meta Pixel for the static Cloudflare Pages storefront.
 * There is no Next.js root layout; this middleware is the single injection
 * point for every HTML page on prisoncall.com.au.
 *
 * The official snippet loads fbevents.js with async, so it does not block
 * first paint (the same idea as next/script strategy="afterInteractive").
 *
 * InitiateCheckout, AddPaymentInfo and Purchase are not sent from here.
 * Shopify's Facebook & Instagram app already sends those from checkout.
 */

const PIXEL_ID = '571543008913201';

const PIXEL_SNIPPET = `
<!-- Meta Pixel Code -->
<script>
!function(w,d){
  /* No consent banner exists today. If one is added, set
     window.pcAllowMarketing = false, or a pc_cookie_consent cookie of
     "denied", before paint to stop the pixel. */
  function marketingAllowed(){
    if (w.pcAllowMarketing === false) return false;
    try {
      var match = d.cookie.match(/(?:^|; )pc_cookie_consent=([^;]*)/);
      if (!match) return true;
      var value = decodeURIComponent(match[1]).toLowerCase();
      if (value === 'denied' || value === '0' || value === 'false') return false;
      if (/marketing[^a-z0-9]+(false|denied|0)/.test(value)) return false;
    } catch (e) {}
    return true;
  }
  if (!marketingAllowed()) return;
  !function(f,b,e,v,n,t,s)
  {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};
  if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
  n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];
  s.parentNode.insertBefore(t,s)}(w,d,'script',
  'https://connect.facebook.net/en_US/fbevents.js');
  fbq('init', '${PIXEL_ID}');
  fbq('track', 'PageView');
}(window, document);
</script>
<script src="/assets/js/meta-pixel.js" defer></script>
<noscript><img height="1" width="1" style="display:none" alt="" src="https://www.facebook.com/tr?id=${PIXEL_ID}&amp;ev=PageView&amp;noscript=1"/></noscript>
<!-- End Meta Pixel Code -->
`;

/**
 * GA4 is injected beside the pixel, but only on the live storefront.
 * Preview (*.pages.dev) and local wrangler hosts are skipped so test
 * visits are not recorded.
 */
/* G-3GM2MTF9M7 was merged into this Google tag.
   gtag/js?id=G-3GM2MTF9M7 returns 404; the tag script still sends tid=G-3GM2MTF9M7. */
const GA_MEASUREMENT_ID = 'GT-MQRDJHWF';

const GA_PRODUCTION_HOSTS = new Set([
  'prisoncall.com.au',
  'www.prisoncall.com.au',
]);

const GA4_SNIPPET = `
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  if (!window.__pcGa4) {
    window.__pcGa4 = true;
    gtag('js', new Date());
    gtag('config', '${GA_MEASUREMENT_ID}', {
      linker: {
        domains: ['prisoncall.com.au', 'checkout.prisoncall.com.au'],
        accept_incoming: true
      }
    });
  }
</script>
<script src="/assets/js/ga4.js" defer></script>
<!-- End Google tag (gtag.js) -->
`;

const GA_CSP_SOURCES = {
  'script-src': ['https://www.googletagmanager.com'],
  'script-src-elem': ['https://www.googletagmanager.com'],
  'connect-src': [
    'https://www.googletagmanager.com',
    'https://www.google-analytics.com',
    'https://*.google-analytics.com',
    'https://*.analytics.google.com',
  ],
  'img-src': [
    'https://www.googletagmanager.com',
    'https://www.google-analytics.com',
    'https://*.google-analytics.com',
    'https://*.analytics.google.com',
  ],
};

export function isProductionGaHost(hostname) {
  const host = String(hostname || '').trim().toLowerCase().replace(/\.$/, '');
  return GA_PRODUCTION_HOSTS.has(host);
}

export function withGa4Csp(csp) {
  if (!csp || typeof csp !== 'string') return csp;

  const parts = csp.split(';').map((part) => part.trim()).filter(Boolean);
  const directives = new Map();
  const order = [];

  for (const part of parts) {
    const space = part.indexOf(' ');
    const name = (space === -1 ? part : part.slice(0, space)).toLowerCase();
    const value = space === -1 ? '' : part.slice(space + 1).trim();
    if (!directives.has(name)) order.push(name);
    directives.set(name, value);
  }

  const fallback = directives.get('default-src');

  for (const [name, sources] of Object.entries(GA_CSP_SOURCES)) {
    if (!directives.has(name)) {
      if (fallback == null) continue;
      directives.set(name, fallback);
      order.push(name);
    }
    const tokens = new Set(directives.get(name).split(/\s+/).filter(Boolean));
    for (const source of sources) tokens.add(source);
    directives.set(name, Array.from(tokens).join(' '));
  }

  return order.map((name) => {
    const value = directives.get(name);
    return value ? `${name} ${value}` : name;
  }).join('; ');
}

function requestHostname(request) {
  try {
    return new URL(request.url).hostname;
  } catch (e) {
    return '';
  }
}

export async function onRequest(context) {
  const response = await context.next();
  if (!response) return response;

  const status = response.status;
  if (status < 200 || status >= 300) return response;

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) return response;

  const loadGa = isProductionGaHost(requestHostname(context.request));
  let gaInjected = false;

  let rewritten = new HTMLRewriter()
    .on('head', {
      element(element) {
        element.append(PIXEL_SNIPPET, { html: true });
        if (!loadGa || gaInjected) return;
        gaInjected = true;
        element.append(GA4_SNIPPET, { html: true });
      },
    })
    .transform(response);

  if (loadGa) {
    const csp = rewritten.headers.get('Content-Security-Policy');
    if (csp) {
      const headers = new Headers(rewritten.headers);
      headers.set('Content-Security-Policy', withGa4Csp(csp));
      rewritten = new Response(rewritten.body, {
        status: rewritten.status,
        statusText: rewritten.statusText,
        headers,
      });
    }
  }

  return rewritten;
}
