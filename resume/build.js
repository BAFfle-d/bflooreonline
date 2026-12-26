/* ============================================================
   resume.bfloore.online — build
   node build.js writes a static site to dist/.
   Cloudflare Pages: root directory `resume`, output `dist`.
   ============================================================ */
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const CFG = require('./site.config');
const CONTENT = require('./content');
const { vcard } = require('./vcard');
const RS = require('./state');
const R = require('./render');
const guard = require('./contact-guard');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'dist');
const esc = R.esc;

function rmrf(p) { fs.rmSync(p, { recursive: true, force: true }); }
function write(rel, body) {
  const f = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, body);
}
function safeInline(js) {
  return js.replace(/<\/script/gi, '<\\/script');
}

function chatWidgetTag() {
  const widget = CFG.chatWidget;
  if (!widget || widget.enabled !== true) return '';
  const id = String(widget.widgetId || '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) {
    throw new Error('chatWidget.widgetId must be a UUID while the chat widget is enabled.');
  }
  return '<script defer src="https://wajo.ai/widget/loader.js" data-wajo-widget="' + id + '"></script>';
}

function page({ title, desc, canonical, body, jsonld, boot, end }) {
  const full = title ? title + ' · ' + CFG.siteTitle : CFG.siteTitle;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="author" content="${esc(CFG.person.full)}">
<link rel="canonical" href="${esc(CFG.siteUrl + canonical)}">
<meta property="og:site_name" content="${esc(CFG.siteTitle)}">
<meta property="og:title" content="${esc(title || CFG.siteTitle)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(CFG.siteUrl + canonical)}">
<meta property="og:type" content="website">
<meta property="og:image" content="${esc(CFG.siteUrl + '/og.png')}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="b. floore">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title || CFG.siteTitle)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(CFG.siteUrl + '/og.png')}">
<meta name="twitter:image:alt" content="b. floore">
<meta name="theme-color" content="#050607">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32x32.png" type="image/png" sizes="32x32">
<link rel="icon" href="/favicon-16x16.png" type="image/png" sizes="16x16">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Unbounded:wght@700&family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;700&display=swap" rel="stylesheet">
<style>${fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8')}</style>
${jsonld || ''}
<script defer src="/_vercel/insights/script.js"></script><script defer src="/_vercel/speed-insights/script.js"></script></head>
<body>
<a class="skip" href="#name">Skip to resume</a>
<div class="statusbar">
  <p class="status-brand">SYS.BFLOORE // RESUME</p>
  <nav><a href="#contact">Contact</a><a href="${esc(CFG.hubUrl)}">bfloore.online</a></nav>
</div>
${body}
<footer class="foot">
  <p>${esc(CFG.person.full)} · Jacksonville, Florida · ${esc(CFG.person.remote)}</p>
  <p><a href="/#contact">Contact</a> · <a href="${esc(CFG.calendlyUrl)}">Book a time</a> · <a href="${esc(CFG.person.linkedin)}">LinkedIn</a> · <a href="${esc(CFG.hubUrl)}">bfloore.online</a></p>
</footer>
${boot || ''}
${end || ''}
</body>
</html>`;
}

async function main() {
  const card = vcard(CFG);
  let qr = await QRCode.toString(card, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 2,
    color: { dark: '#111111', light: '#ffffff' }
  });
  qr = qr.replace(/<\?xml[^>]*>\s*/g, '').replace(/<svg /, '<svg aria-hidden="true" focusable="false" ');
  const modules = Number((qr.match(/viewBox="0 0 (\d+)/) || [])[1] || 0);
  if (!modules || modules > 73) throw new Error('QR is too dense to scan off a screen (' + modules + ' modules).');

  const payload = {
    siteTitle: CFG.siteTitle,
    siteUrl: CFG.siteUrl,
    hubUrl: CFG.hubUrl,
    calendlyUrl: CFG.calendlyUrl,
    person: R.sealPerson(CFG.person),
    identity: CONTENT.identity,
    hero: CONTENT.hero,
    portfolios: CFG.portfolios,
    remixes: CONTENT.remixes,
    modules: CONTENT.modules,
    variantMap: CONTENT.variantMap,
    presets: CONTENT.presets,
    moduleIds: CONTENT.moduleIds,
    qrSvg: qr
  };
  const json = JSON.stringify(payload).replace(/</g, '\\u003c');
  const defaultState = RS.parseState('', { moduleIds: CONTENT.moduleIds, presets: CONTENT.presets });
  const boot = `<script type="application/json" id="resume-data">${json}</script>
<script>
${safeInline(fs.readFileSync(path.join(ROOT, 'state.js'), 'utf8'))}
${safeInline(fs.readFileSync(path.join(ROOT, 'render.js'), 'utf8'))}
${safeInline(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8'))}
bootResume(JSON.parse(document.getElementById('resume-data').textContent));
</script>`;

  const body = `<main class="wrap">
  <div class="layout">
    <div class="column">
      <header class="who card" id="who">${R.whoHtml(payload)}</header>
      <div id="sections">${R.sectionsHtml(payload, defaultState)}</div>
      <section class="block card" id="contact" aria-label="Contact">${R.contactHtml(payload)}</section>
    </div>
    <div class="rail-backdrop" id="rail-backdrop" hidden></div>
    <aside class="rail card" id="rail" aria-label="Resume versions">
      <div class="rail-top">
        <p class="kicker">Versions</p>
        <button type="button" class="rail-close" id="versions-close">Close</button>
      </div>
      <p class="lede" id="deck">${esc(R.deckText(payload, defaultState))}</p>
      <div class="chips" id="remixes" role="group" aria-label="Resume remix">${R.remixesHtml(payload, defaultState)}</div>
      <div class="adjust" id="adjust" hidden></div>
      <p class="kicker" id="sec-label">Sections</p>
      <div class="chips" id="toggles" role="group" aria-labelledby="sec-label">${R.togglesHtml(payload, defaultState)}</div>
      <button type="button" class="btn" id="cv" aria-pressed="false">Full CV</button>
      <p class="hint" id="pdf-hint">Download PDF opens the print dialog. Choose Save as PDF and turn off headers and footers for a clean page. Earlier roles and Show all are expanded in the file. The vCard is a separate download.</p>
    </aside>
  </div>
  <noscript><p class="note">Remixes, PDF export, the contact form, and the vCard download use JavaScript. Book a time still works, and the QR code still saves a contact card.</p></noscript>
</main>`;

  const jsonld = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: CFG.person.full,
    alternateName: CFG.person.alternateName,
    address: {
      '@type': 'PostalAddress',
      addressLocality: CFG.person.city,
      addressRegion: CFG.person.region,
      addressCountry: 'US'
    },
    url: CFG.hubUrl,
    sameAs: [CFG.person.linkedin, CFG.hubUrl, CFG.siteUrl],
    description: CFG.siteTagline
  }).replace(/</g, '\\u003c')}</script>`;

  const widgetTag = chatWidgetTag();
  const html = page({
    title: 'Barry Floore — resume',
    desc: CFG.siteTagline,
    canonical: '/',
    body: body,
    jsonld: jsonld,
    boot: boot,
    end: widgetTag
  });

  if (/download full cv/i.test(html)) throw new Error('The page must not offer a full-CV download.');
  if (!html.includes('Download PDF') || !html.includes('Download vCard') || !html.includes('Book a time') || !html.includes('id="contact-form"')) {
    throw new Error('PDF, vCard, booking, or contact form actions are missing.');
  }
  if (/mailto:|href=["']tel:|href=["']sms:/i.test(html)) {
    throw new Error('Page source still contains a mailto, tel, or sms link.');
  }
  CONTENT.remixes.forEach(function (remix) {
    if (!html.includes('data-remix="' + remix.id + '"')) throw new Error('Missing remix chip ' + remix.id);
  });
  if (guard.personalHits(html).length) throw new Error('Page source still contains a personal contact.');
  if (guard.sealedPhoneHits(html).length) throw new Error('Page source still contains the business line in plaintext.');
  if (widgetTag) {
    if (html.split(widgetTag).length !== 2) throw new Error('The chat widget loader should appear once on the resume page.');
    if (html.indexOf(widgetTag) < html.lastIndexOf('bootResume(')) {
      throw new Error('The chat widget loader must follow the resume boot script.');
    }
    if (!html.includes(widgetTag + '\n</body>')) throw new Error('The chat widget loader must sit at the end of the body.');
  }

  rmrf(OUT);
  fs.mkdirSync(OUT, { recursive: true });
  const missing = page({
    title: 'Not found',
    desc: 'That page does not exist.',
    canonical: '/404',
    body: '<main class="page-hero"><p class="kicker">// 404</p><h1>Nothing here.</h1><p class="lede"><a href="/">Back to the resume →</a></p></main>'
  });
  if (missing.includes('widget/loader.js') || missing.includes('data-wajo-widget')) {
    throw new Error('The chat widget must load on the resume page only.');
  }

  write('index.html', html);
  write('404.html', missing);
  write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${CFG.siteUrl}/sitemap.xml\n`);
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${esc(CFG.siteUrl)}/</loc></url>
</urlset>
`);
  write('_routes.json', JSON.stringify({
    version: 1,
    include: ['/api/*'],
    exclude: []
  }, null, 2) + '\n');
  write('site.webmanifest', JSON.stringify({
    name: 'b. floore resume',
    short_name: 'b. floore',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }
    ],
    theme_color: '#050607',
    background_color: '#050607',
    display: 'standalone'
  }, null, 2) + '\n');

  const brand = path.join(ROOT, 'brand');
  fs.readdirSync(brand).forEach(function (name) {
    const src = path.join(brand, name);
    if (!fs.statSync(src).isFile()) return;
    fs.copyFileSync(src, path.join(OUT, name));
  });

  function scanTree(dir) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (ent) {
      const file = path.join(dir, ent.name);
      if (ent.isDirectory()) { scanTree(file); return; }
      if (/\.(png|jpg|jpeg|ico|woff2?)$/i.test(ent.name)) return;
      const text = fs.readFileSync(file).toString('utf8');
      if (guard.personalHits(text).length) throw new Error(file + ' contains a personal contact');
      if (guard.sealedPhoneHits(text).length) throw new Error(file + ' contains the business line in plaintext');
    });
  }
  scanTree(OUT);

  console.log('Built resume into dist/.');
  console.log('vCard ' + card.length + ' bytes · QR svg ' + qr.length + ' bytes · ' + CONTENT.modules.length + ' modules.');
}

main().catch(function (err) {
  console.error(err);
  process.exit(1);
});
