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

export async function onRequest(context) {
  const response = await context.next();
  if (!response) return response;

  const status = response.status;
  if (status < 200 || status >= 300) return response;

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) return response;

  return new HTMLRewriter()
    .on('head', {
      element(element) {
        element.append(PIXEL_SNIPPET, { html: true });
      },
    })
    .transform(response);
}
