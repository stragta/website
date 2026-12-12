import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const origin = 'https://www.stragta.com';
const index = '/es/noticias/';
const artPath = '/assets/images/noticias/';
const home = join(root, 'es/index.html');
const html = await readFile(home, 'utf8');
const footer = html.match(/<footer\b[^>]*>[\s\S]*?<\/footer>/i)?.[0];
if (!footer) throw new Error('No se encontró el footer original en la portada española');
const entries = JSON.parse(await readFile(join(root, 'agent/editorial-es.json'), 'utf8'));
const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
const esc = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const dateLabel = (date, options) => new Intl.DateTimeFormat('es-ES', {
  ...options, timeZone: 'UTC',
}).format(new Date(date + 'T00:00:00Z'));
const time = date => `<time datetime="${date}">${dateLabel(date, { dateStyle: 'long' })}</time>`;
const articlePath = entry => index + entry.slug + '/';
const image = ([file, alt], loading = 'lazy') =>
  `<img src="${artPath}${esc(file)}" alt="${esc(alt)}" loading="${loading}" decoding="async" />`;
const coverLabel = entry => `<div class="editorial-cover"><span aria-hidden="true">${esc(entry.category)}</span></div>`;

const slugs = new Set();
for (const entry of sorted) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug) || slugs.has(entry.slug)) {
    throw new Error('Identificador de noticia inválido o duplicado: ' + entry.slug);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date) || new Date(entry.date).toISOString().slice(0, 10) !== entry.date) {
    throw new Error('Fecha inválida: ' + entry.date);
  }
  slugs.add(entry.slug);
  for (const [, url] of entry.sources) {
    if (new URL(url).protocol !== 'https:') throw new Error('La fuente debe usar HTTPS');
  }
  for (const [file] of entry.art ?? []) {
    if (!/^[a-z0-9-]+\.(png|webp|jpe?g)$/.test(file)) throw new Error('Nombre de arte inválido');
    await access(join(root, artPath, file));
  }
}

function card(entry) {
  return `<a class="news-card" href="${articlePath(entry)}">
  <div class="editorial-cover">${entry.art?.length ? image(entry.art[0], 'lazy') : `<span aria-hidden="true">${esc(entry.category)}</span>`}</div>
  <div class="news-body">
    <div class="news-meta"><span class="news-cat">${esc(entry.category)}</span><span class="news-date">${time(entry.date)}</span></div>
    <h3 class="news-headline">${esc(entry.title)}</h3>
    <p class="news-summary">${esc(entry.summary)}</p>
  </div>
</a>`;
}

function page({ title, summary, path, body, cover, detail = false }) {
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)} | STRAGTA</title>
  <meta name="description" content="${esc(summary)}" />
  <link rel="canonical" href="${origin + path}" />
  <meta property="og:type" content="${detail ? 'article' : 'website'}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(summary)}" />
  <meta property="og:url" content="${origin + path}" />
  <meta property="og:image" content="${origin + (cover ? artPath + esc(cover) : '/assets/images/og-cover2.jpg')}" />
  <link rel="icon" href="/assets/favicons/favicon.ico?v=3" />
  <link rel="stylesheet" href="/assets/css/styles.css" />
</head>
<body>
  <nav id="main-nav" aria-label="Navegación principal">
    <a class="nav-logo" href="/es/"><img class="nav-logo-image" src="/assets/images/logo-stragta-mini.png" alt="Stragta" /></a>
    <div class="nav-right"><a class="nav-lang" href="${index}">Noticias</a><a class="nav-cta" href="/es/contacto/">Hablemos</a></div>
  </nav>
  <main class="editorial-page">${body}</main>
  ${footer}
</body>
</html>
`;
}

async function save(path, html) {
  const dir = join(root, path);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'index.html'), html);
}

const bySlug = new Map(sorted.map(entry => [entry.slug, entry]));
function relatedReading(entry) {
  const links = (entry.related ?? []).map(slug => {
    const target = bySlug.get(slug);
    if (!target || target === entry) throw new Error('Lectura relacionada inválida: ' + slug);
    return `<li><a class="editorial-link" href="${articlePath(target)}">${esc(target.title)}</a></li>`;
  });
  return links.length
    ? `<section class="editorial-related" aria-labelledby="related-title">
        <h2 id="related-title">Lecturas relacionadas</h2>
        <ul>${links.join('')}</ul>
      </section>`
    : '';
}

for (const entry of sorted) {
  const related = relatedReading(entry);
  const body = `
    <article class="editorial-story">
      <a class="editorial-link" href="${index}">← Archivo de noticias</a>
      <h1>${esc(entry.title)}</h1>
      <p>${time(entry.date)} · ${esc(entry.category)}</p>
      ${entry.art?.length ? `<div class="editorial-art">${image(entry.art[0], 'eager')}</div>` : coverLabel(entry)}
      <p><strong>${esc(entry.summary)}</strong></p>
      ${entry.paragraphs.map(paragraph => `<p>${esc(paragraph)}</p>`).join('\n      ')}
      <p class="editorial-byline">Redacción: <strong>Vicky</strong><br /><small>Agente editorial</small></p>
      <h2>Fuentes</h2>
      ${entry.sources.map(([label, url]) => `<p><a class="editorial-link" href="${esc(url)}">${esc(label)} ↗</a></p>`).join('\n      ')}${related ? '\n      ' + related : ''}
    </article>`;
  await save(articlePath(entry), page({
    title: entry.title, summary: entry.summary, path: articlePath(entry), body, cover: entry.art?.[0][0], detail: true,
  }));
}

const months = Map.groupBy(sorted, entry => entry.date.slice(0, 7));
const archive = [...months].map(([month, items]) => `
    <section>
      <h2 class="editorial-month">${dateLabel(month + '-01', { month: 'long', year: 'numeric' })}</h2>
      <div class="news-grid editorial-grid">${items.map(card).join('\n')}</div>
    </section>`).join('');
await save(index, page({
  title: 'Archivo de noticias', summary: 'Noticias de tecnología e innovación de STRAGTA, organizadas por fecha.',
  path: index, body: `\n    <h1>Archivo de noticias</h1>${archive}\n  `,
}));

if (!process.argv.includes('--archive-only')) {
  const start = '<!-- editorial:start -->';
  const end = '<!-- editorial:end -->';
  const first = html.indexOf(start);
  const last = html.indexOf(end);
  if (first < 0 || last < first) throw new Error('No se encontró la sección editorial de portada');
  const cards = sorted.slice(0, 3).map(card).join('\n');
  await writeFile(home, html.slice(0, first + start.length) + '\n' + cards + '\n      ' + html.slice(last));
}
