// nft.gift — © 2026 sun-dive — Licensed under the Business Source License 1.1 (see LICENSE).
// Builds the video pages from videos-src/: a page per video at videos/<name>/, with YouTube's own player, its words and
// a Make a card button, and the list of them at videos/, newest first. A video's page is made once, when the video is
// new; a page already made is left as it is (to make one again, delete its folder first). The list is made each time.
// A video is one file, videos-src/<name>.md: its details between two +++ lines (key = "text", or date = 2026-12-04),
// then its words in Markdown (paragraphs, ## headings, lists, **bold**, *italic*, [links](https://...)). Its picture,
// in videos-src/ too, is the list's, a shared link's and Google's picture of the video.
//   node build-videos.mjs
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url)), SRC = join(HERE, 'videos-src'), OUT = join(HERE, 'videos')
const SITE = 'https://nft.gift'
const YOUTUBE = /^https:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})$/
const NEEDS = {
  title: 'its title', description: 'a sentence or two, for the list and for search engines',
  date: 'the day it went up on YouTube, date = 2026-12-04', video: 'its YouTube address, https://www.youtube.com/watch?v=...',
  image: 'its picture, a file in videos-src/', image_alt: 'what its picture shows, for someone who cannot see it',
}
const refuse = (where, why) => { console.error(`${where}: ${why}`); process.exit(1) }
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const day = date => new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

// ── A video's file ──
function read(file) {
  const m = readFileSync(join(SRC, file), 'utf8').match(/^\+\+\+\n([\s\S]*?)\n\+\+\+\n([\s\S]*)$/)
  if (!m) refuse(file, 'it starts with its details between two +++ lines')
  const v = { name: file.slice(0, -3) }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v.name)) refuse(file, 'its name is its address: small letters, digits and dashes')
  for (const line of m[1].split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    const kv = line.match(/^(\w+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|(\d{4}-\d{2}-\d{2}))\s*$/)
    if (!kv) refuse(file, `a detail is key = "text" or key = a date, not: ${line}`)
    v[kv[1]] = kv[2] !== undefined ? JSON.parse(`"${kv[2]}"`) : kv[3]
  }
  for (const [k, why] of Object.entries(NEEDS)) if (!v[k]) refuse(file, `it needs its ${k}: ${why}`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date)) refuse(file, 'date is written date = 2026-12-04, without quotes')
  if (!YOUTUBE.test(v.video)) refuse(file, 'video is a YouTube address, https://www.youtube.com/watch?v=...')
  if (!existsSync(join(SRC, v.image))) refuse(file, `its picture ${v.image} is not in videos-src/`)
  v.clip = v.video.match(YOUTUBE)[1]
  v.words = markdown(m[2], file)
  return v
}

// ── Its words: Markdown's paragraphs, ## and ### headings, - and 1. lists, **bold**, *italic* and links ──
function markdown(text, file) {
  const out = []
  // a heading is a block of its own, with or without blank lines round it
  for (const block of text.replace(/^(#{2,3}\s.*)$/gm, '\n$1\n').trim().split(/\n\s*\n/)) {
    const lines = block.split('\n'), h = lines[0].match(/^(#{2,3})\s+(.*)$/)
    if (h) { out.push(`<h${h[1].length}>${inline(h[2], file)}</h${h[1].length}>`); continue }
    const marker = /^[-*]\s+/.test(lines[0]) ? /^[-*]\s+/ : /^\d+\.\s+/.test(lines[0]) ? /^\d+\.\s+/ : null
    if (marker) {
      const items = []
      for (const line of lines) marker.test(line) ? items.push(line.replace(marker, '')) : items[items.length - 1] += ' ' + line.trim()
      const tag = marker.source.includes('d') ? 'ol' : 'ul'
      out.push(`<${tag}>${items.map(x => `<li>${inline(x.trim(), file)}</li>`).join('')}</${tag}>`)
      continue
    }
    out.push(`<p>${inline(lines.map(x => x.trim()).join(' '), file)}</p>`)
  }
  return out.join('\n')
}
function inline(text, file) {
  // escaped first, so nothing typed can become HTML, and no quote can end an attribute
  return esc(text)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, words, url) => {
      if (!/^(https?:\/\/|\/|#|\.\.?\/)/.test(url)) refuse(file, `the link ${url}: links are https://, http://, /, ../ or #`)
      return `<a href="${url}">${words}</a>`
    })
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])/g, '<em>$1</em>')
}

// ── The pages ──
const STYLE = `
  :root{--paper:#efe4cd;--card:#fff7e6;--line:#e0d2b2;--ink:#2b2118;--dim:#8a7a5f;--coral:#ff5a5f;--gold:#f0a316;--mint:#2bb673;
    --font:"Trebuchet MS","Segoe UI",system-ui,-apple-system,sans-serif}
  @media (prefers-color-scheme:dark){:root{--paper:#211b12;--card:#2b2418;--line:#4a3d28;--ink:#f6ecd8;--dim:#b6a483;--coral:#ff7a7e;--gold:#ffc24d;--mint:#4bd492}}
  :root[data-theme="light"]{--paper:#efe4cd;--card:#fff7e6;--line:#e0d2b2;--ink:#2b2118;--dim:#8a7a5f;--coral:#ff5a5f;--gold:#f0a316;--mint:#2bb673}
  :root[data-theme="dark"]{--paper:#211b12;--card:#2b2418;--line:#4a3d28;--ink:#f6ecd8;--dim:#b6a483;--coral:#ff7a7e;--gold:#ffc24d;--mint:#4bd492}
  *{box-sizing:border-box}
  body{margin:0;font-family:var(--font);color:var(--ink);background:var(--paper);line-height:1.6;
    background-image:radial-gradient(color-mix(in srgb,var(--line) 70%,transparent) .9px,transparent .9px);background-size:22px 22px}
  header{display:flex;align-items:center;justify-content:space-between;padding:16px clamp(16px,5vw,44px)}
  .logo{font-weight:800;font-size:22px;text-decoration:none;color:inherit} .logo b{color:var(--coral)}
  header nav a{text-decoration:none;color:#fff;font-weight:800;font-size:15px;padding:9px 16px;border-radius:12px;background:var(--coral);border:2px solid color-mix(in srgb,var(--coral) 60%,#000)}
  header nav{display:flex;align-items:center;gap:4px} header nav a.quiet{color:var(--dim);font-weight:700;background:none;border-color:transparent}
  .logo,header nav a{white-space:nowrap}
  @media (max-width:400px){.logo{font-size:20px} header nav a{font-size:14px;padding:8px 14px} header nav a.quiet{padding:8px 8px}}
  main{max-width:760px;margin:0 auto;padding:12px clamp(16px,5vw,44px) 64px}
  h1{font-size:clamp(30px,5.5vw,44px);line-height:1.15;margin:10px 0 8px;letter-spacing:-.02em}
  .sub{color:var(--dim);font-size:18px;margin:0 0 22px;font-weight:600}
  .back{margin:0;font-weight:700} .back a{color:var(--dim);text-decoration:none}
  h2{font-size:24px;margin:30px 0 10px}
  p{margin:0 0 12px} strong{color:var(--ink)}
  main a{color:var(--coral)}
  .video{margin:0 0 8px;aspect-ratio:16/9;border-radius:16px;overflow:hidden;border:2px solid var(--line);background:#000}
  .video iframe{display:block;width:100%;height:100%;border:0}
  main ol{list-style:none;counter-reset:step;padding:0;margin:8px 0 14px}
  main ol li{counter-increment:step;position:relative;padding:2px 0 0 46px;min-height:32px;margin:9px 0;font-size:18px}
  main ol li::before{content:counter(step);position:absolute;left:0;top:0;display:grid;place-items:center;width:32px;height:32px;
    border-radius:11px;background:var(--gold);color:#3a2a06;font-weight:800;font-size:16px;transform:rotate(-4deg)}
  main ol strong{color:var(--coral)}
  ul{margin:8px 0 12px;padding-left:22px} li{margin:5px 0}
  .cta{display:inline-flex;gap:9px;align-items:center;text-decoration:none;font-weight:800;font-size:18px;color:#fff;background:var(--coral);
    border:2.5px solid color-mix(in srgb,var(--coral) 60%,#000);border-radius:16px;padding:14px 26px;box-shadow:0 5px 0 color-mix(in srgb,var(--coral) 55%,#000)}
  main a.cta{color:#fff} .cta:hover{transform:translateY(-2px) rotate(-1.5deg)}
  .go{margin:28px 0 0}
  .videos{list-style:none;padding:0;margin:0;display:grid;gap:24px}
  .videos li{margin:0;background:var(--card);border:2px solid var(--line);border-radius:18px;overflow:hidden}
  .videos a{display:block;text-decoration:none;color:inherit}
  .videos img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;border-bottom:2px solid var(--line)}
  .videos .title{display:block;font-size:22px;font-weight:800;line-height:1.25;margin:14px 18px 6px}
  .videos p{margin:0 18px 4px} .videos time{display:block;margin:0 18px 16px;color:var(--dim);font-size:13.5px;font-weight:700}
  footer{max-width:760px;margin:0 auto;padding:20px clamp(16px,5vw,44px) 40px;color:var(--dim);font-size:13.5px;border-top:2px dashed var(--line)}
  footer a{color:var(--dim)}`

const WEBSITE = { '@type': 'WebSite', name: 'nft.gift', url: SITE + '/' }
const page = ({ title, description, url, image, alt, type, date, ld, up, body }) => `<!doctype html>
<html lang="en">
<head>
<!-- nft.gift — © 2026 sun-dive — Licensed under the Business Source License 1.1 (see LICENSE). Made by build-videos.mjs from videos-src/. -->
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='84'>🎁</text></svg>">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="nft.gift">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:alt" content="${esc(alt)}">
${date ? `<meta property="article:published_time" content="${date}">\n` : ''}<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${esc(alt)}">
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...ld }).replace(/</g, '\\u003c')}</script>
<style>${STYLE}
</style>
</head>
<body>
  <header>
    <a class="logo" href="${up}">🎁 nft<b>.gift</b></a>
    <nav><a class="quiet" href="${up}videos/">🎬 Videos</a> <a href="${up}make/">🖍️ Make a card</a></nav>
  </header>
  <main>
${body}
  </main>
  <footer>🌿 Made by you, for someone you love. · <a href="${up}">nft.gift</a> · <a href="${up}videos/">Videos</a> · <a href="${up}privacy/">Privacy</a></footer>
</body>
</html>
`

const videos = readdirSync(SRC).filter(f => f.endsWith('.md')).sort().map(read)
  .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name))
if (!videos.length) refuse('videos-src/', 'there is no video in it yet (a <name>.md file)')

const made = []
for (const v of videos) {
  if (existsSync(join(OUT, v.name, 'index.html'))) continue
  made.push(v.name)
  const url = `${SITE}/videos/${v.name}/`, image = url + encodeURI(v.image)
  mkdirSync(join(OUT, v.name), { recursive: true })
  copyFileSync(join(SRC, v.image), join(OUT, v.name, v.image))
  writeFileSync(join(OUT, v.name, 'index.html'), page({
    title: `${v.title} · nft.gift`, description: v.description, url, image, alt: v.image_alt, type: 'article', date: v.date, up: '../../',
    // a page with one video, its details given, can be one of Google's video results
    ld: { '@type': 'VideoObject', name: v.title, description: v.description, thumbnailUrl: image, uploadDate: v.date,
      embedUrl: `https://www.youtube.com/embed/${v.clip}`, url, isPartOf: WEBSITE },
    body: `    <p class="back"><a href="../">← All videos</a></p>
    <h1>${esc(v.title)}</h1>
    <p class="sub">${esc(v.description)}</p>
    <figure class="video"><iframe src="https://www.youtube.com/embed/${v.clip}" title="${esc(v.title)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></figure>
${v.words}
    <p class="go"><a class="cta" href="../../make/">🖍️ Make a card →</a></p>`,
  }))
}

const newest = videos[0], listUrl = `${SITE}/videos/`
writeFileSync(join(OUT, 'index.html'), page({
  title: 'Videos: how to make a card · nft.gift', description: 'Watch a greeting card being drawn, step by step, then make your own, free.',
  url: listUrl, image: `${listUrl}${newest.name}/${encodeURI(newest.image)}`, alt: newest.image_alt, type: 'website', up: '../',
  ld: { '@type': 'CollectionPage', name: 'Videos', url: listUrl, isPartOf: WEBSITE },
  body: `    <h1>Videos 🎬</h1>
    <p class="sub">Watch a card being drawn, step by step. Then make your own, free.</p>
    <ul class="videos">
${videos.map(v => `      <li><a href="${v.name}/"><img src="${v.name}/${encodeURI(v.image)}" alt="${esc(v.image_alt)}" loading="lazy" decoding="async"><span class="title">${esc(v.title)}</span></a>
        <p>${esc(v.description)}</p><time datetime="${v.date}">${day(v.date)}</time></li>`).join('\n')}
    </ul>`,
}))
console.log(`✓ ${made.length ? 'new: ' + made.join(', ') : 'no new video'}; the list has ${videos.length}, newest ${newest.name}`)
