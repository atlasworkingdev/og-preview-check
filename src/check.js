import { finalize } from './report.js';
import { parseHead, imageSize } from './html.js';

const UA = 'Mozilla/5.0 (compatible; og-preview-check; +https://github.com/atlasworkingdev/og-preview-check)';

async function fetchWithTimeout(url, timeoutMs, init = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { redirect: 'follow', ...init, signal: controller.signal, headers: { 'User-Agent': UA, ...init.headers } });
  } finally {
    clearTimeout(timer);
  }
}

export async function check(url, { timeoutMs = 10000 } = {}) {
  let res;
  try {
    res = await fetchWithTimeout(url, timeoutMs);
  } catch (err) {
    throw new Error(`Could not reach ${url}: ${err.cause?.code ?? err.message}`);
  }
  const finalUrl = res.url || url;
  const html = await res.text();
  const { meta, links, title, lang, spaShell } = parseHead(html);
  const findings = [];
  const add = (f) => findings.push({ location: finalUrl, ...f });

  const ogTitle = meta['og:title'] ?? null;
  const ogDesc = meta['og:description'] ?? null;
  const ogImage = meta['og:image'] ?? meta['og:image:url'] ?? meta['twitter:image'] ?? null;
  const description = meta.description ?? null;
  const card = meta['twitter:card'] ?? null;

  if (!res.ok) add({ id: 'OG000', severity: 'high', title: `The page answers HTTP ${res.status}`, detail: 'Previews are built from what crawlers receive: an error page means no preview.', fix: 'Make sure the URL you share returns 200 without login.' });

  if (spaShell && !ogTitle) {
    add({
      id: 'OG001',
      severity: 'high',
      title: 'The HTML is an empty app shell',
      detail: 'Link preview crawlers (X, LinkedIn, WhatsApp, Slack) do not run JavaScript. Tags added by React Helmet or similar after load are never seen, so every page shares the same bare preview.',
      fix: 'Put the Open Graph tags directly in index.html for the home page, and prerender or server-render pages that need their own preview.',
    });
  }
  if (!ogTitle) add({ id: 'OG002', severity: title ? 'medium' : 'high', title: 'No og:title', detail: title ? `Platforms fall back to <title> ("${title.slice(0, 60)}"), some show nothing.` : 'There is no <title> either: the preview shows the bare URL.', fix: '<meta property="og:title" content="What the page is, in a few words">' });
  if (!ogDesc && !description) add({ id: 'OG003', severity: 'medium', title: 'No description', detail: 'The preview has a title and nothing under it.', fix: '<meta property="og:description" content="One sentence that makes people click"> and the same in <meta name="description">' });
  else if (!ogDesc) add({ id: 'OG003', severity: 'low', title: 'No og:description', detail: 'Some platforms do not read the plain meta description.', fix: '<meta property="og:description" content="...">' });

  let image = null;
  if (!ogImage) {
    add({ id: 'OG004', severity: 'high', title: 'No preview image', detail: 'Links without an image get a fraction of the clicks and look broken next to other posts.', fix: '<meta property="og:image" content="https://your-site.com/og.png"> (1200 x 630 px, absolute URL)' });
  } else {
    let abs;
    try {
      abs = new URL(ogImage, finalUrl).href;
    } catch {
      abs = null;
    }
    if (!/^https?:\/\//.test(ogImage)) add({ id: 'OG005', severity: 'high', title: 'og:image is a relative URL', detail: `"${ogImage}" works in a browser but most crawlers need a full URL and will show no image.`, fix: `Use the absolute URL: ${abs ?? 'https://your-site.com/og.png'}` });
    if (abs) {
      try {
        const img = await fetchWithTimeout(abs, timeoutMs);
        const buf = Buffer.from(await img.arrayBuffer());
        const size = imageSize(buf);
        image = { url: abs, status: img.status, bytes: buf.length, type: img.headers.get('content-type'), ...size };
        if (!img.ok) add({ id: 'OG006', severity: 'high', title: `The preview image answers HTTP ${img.status}`, detail: abs, fix: 'Check the path and that the file is deployed and public.' });
        else if (!/^image\//.test(img.headers.get('content-type') ?? '') && !size) add({ id: 'OG006', severity: 'high', title: 'The preview image URL does not return an image', detail: `Content-Type: ${img.headers.get('content-type')}`, fix: 'Point og:image to the image file itself.' });
        else {
          if (size && (size.width < 600 || size.height < 315)) add({ id: 'OG007', severity: 'medium', title: `Preview image is small (${size.width} x ${size.height})`, detail: 'Below 600 x 315 most platforms show a tiny thumbnail instead of a large card.', fix: 'Use 1200 x 630 px.' });
          else if (size && Math.abs(size.width / size.height - 1.91) > 0.35) add({ id: 'OG007', severity: 'low', title: `Preview image ratio is ${(size.width / size.height).toFixed(2)}:1`, detail: 'Large cards are 1.91:1; other ratios get cropped, sometimes badly.', fix: 'Use 1200 x 630 px and keep text away from the edges.' });
          if (buf.length > 5 * 1024 * 1024) add({ id: 'OG008', severity: 'medium', title: `Preview image is ${(buf.length / 1048576).toFixed(1)} MB`, detail: 'X refuses images over 5 MB and WhatsApp skips heavy ones.', fix: 'Export it as JPEG or WebP under 1 MB.' });
          if (size?.type === 'webp') add({ id: 'OG009', severity: 'low', title: 'Preview image is WebP', detail: 'Some apps (older WhatsApp, some Slack clients) do not render WebP previews.', fix: 'Use a JPEG or PNG for og:image.' });
        }
      } catch (err) {
        add({ id: 'OG006', severity: 'high', title: 'The preview image could not be downloaded', detail: `${abs}: ${err.cause?.code ?? err.message}`, fix: 'Check the URL and that it is reachable without login.' });
      }
    }
  }

  if (!card) add({ id: 'OG010', severity: 'low', title: 'No twitter:card', detail: 'X shows a small summary card instead of the large image.', fix: '<meta name="twitter:card" content="summary_large_image">' });
  if (!meta['og:url'] && !links.some((l) => l.rel === 'canonical')) add({ id: 'OG011', severity: 'low', title: 'No og:url or canonical link', detail: 'Shares of the same page with different query strings are counted as different pages.', fix: `<link rel="canonical" href="${finalUrl.split('?')[0]}">` });
  if (!links.some((l) => /icon/.test(l.rel ?? ''))) add({ id: 'OG012', severity: 'low', title: 'No favicon declared', detail: 'Slack, Discord and Google show the site icon next to the link.', fix: '<link rel="icon" href="/favicon.png">' });
  if (!lang) add({ id: 'OG013', severity: 'low', title: 'No lang on <html>', detail: 'Helps search engines and screen readers.', fix: '<html lang="en">' });

  return finalize({
    tool: 'og-preview-check',
    header: [`${finalUrl} answered ${res.status}`],
    rows: [
      { label: 'TITLE', tone: ogTitle ? 'ok' : 'bad', text: ogTitle ?? title ?? '(none)' },
      { label: 'DESC', tone: ogDesc || description ? 'ok' : 'bad', text: (ogDesc ?? description ?? '(none)').slice(0, 90) },
      { label: 'IMAGE', tone: image?.width ? 'ok' : 'bad', text: image ? `${image.width ?? '?'} x ${image.height ?? '?'} ${image.type ?? ''}` : '(none)', note: image?.url },
      { label: 'CARD', tone: card ? 'ok' : 'warn', text: card ?? '(none)' },
    ],
    url: finalUrl,
    meta,
    image,
    findings,
    okMessage: 'The link preview has everything it needs.',
  });
}
