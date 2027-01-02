// Writes site/docs/ from the documents of the package, so the site and the repository say the same thing.
//
//   node docs-site.mjs           write the pages
//   node docs-site.mjs --check   fail if they are out of date
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const check = process.argv.includes('--check');
const read = (...at) => fs.readFileSync(path.join(root, ...at), 'utf8');
const version = read('ppl', 'package.blood').match(/version: "([^"]+)"/)[1];
const source = `https://github.com/redam94/blood-draw/blob/v${version}/belief-portfolio/`;

// Each page: where it is, the document it is made from, and what it is called.
const PAGES = [
  { dir: '', file: 'ppl/README.md', name: 'Get started', h1: 'Build with Blood Draw', about: 'Use the Blood Draw language in a program of your own. How to install the package, a first model, and what is in it.' },
  { dir: 'guide/', file: 'ppl/docs/guide.md', name: 'Guide', about: 'Recipes for fitting, checking, comparing and forecasting with the ppl package, each with a Blood program that runs.' },
  { dir: 'language/', file: 'ppl/docs/language.md', name: 'Language', about: 'Everything a Blood Draw model can say: every distribution, every function, and the limits.' },
  { dir: 'math/', file: 'ppl/docs/math.md', name: 'Mathematics', about: 'Every density, covariance, kernel and convergence check in the Blood Draw language written out, how the Gaussian process approximation works, and what models cost.' },
  { dir: 'cleaning/', file: 'ppl/docs/cleaning.md', name: 'Cleaning data', about: 'Every step for cleaning and joining tables in plain words, before they are modelled.' },
  { dir: 'api/', file: 'ppl/docs/api.md', name: 'API reference', about: 'Every supported type and function of the ppl package, with its signature, its fields and what it does.' },
];

const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const plain = (s) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[`*]/g, '');
/** The same places GitHub gives to headings, so a link works in both. */
const places = () => {
  const taken = new Map();
  return (heading) => {
    const place = heading.toLowerCase().replace(/[^a-z0-9_ -]/g, '').replaceAll(' ', '-');
    const n = taken.get(place) ?? 0;
    taken.set(place, n + 1);
    return n ? `${place}-${n}` : place;
  };
};

// Every name in the API, and where it is described.
const described = new Map();
{
  const place = places();
  for (const [, , heading] of read('ppl/docs/api.md').matchAll(/^(#+) (.+)$/gm)) {
    const at = place(heading);
    if (heading.startsWith('ppl.')) described.set(heading, at);
  }
}
/** Where a name in code is described, as seen from `space`. Short lower-case names are left alone: they may be anything. */
function found(word, space) {
  if (word.startsWith('ppl.')) return described.get(word);
  if (!/^(?:[a-z_]+\.)?[A-Z]/.test(word)) return undefined;
  return described.get(`${space}.${word}`) ?? described.get(`ppl.${word}`);
}

/** A signature, line by line, so that a long line wraps under its own beginning and not at the edge. */
const hang = (html) => html.split('\n').map((line) => {
  const deep = line.match(/^(?:<i class="c">)? */)[0].replace(/<.*>/, '').length;
  return `<span style="--in:${deep}">${line.replace(/^ +/, '')}</span>`;
}).join('');

const KEYWORDS = new Set('as assert break const continue else enum fails false fn for if impl in is let loop match move mut namespace priv provide pub return struct true while'.split(' '));
/** Colour for code. Names that have a description are links to it. */
function ink(text, lang, link) {
  const model = lang === '';
  const token = model ? /#.*|"[^"\n]*"|[A-Za-z_][\w.]*|\d[\d_.]*|[\s\S]/g : /\/\/.*|r#"[\s\S]*?"#|"(?:[^"\\]|\\.)*"|[A-Za-z_][\w.]*|\d[\d_]*(?:\.\d+)?|[\s\S]/g;
  const paint = (kind, s) => `<i class="${kind}">${esc(s)}</i>`;
  let before = '';
  return text.replace(token, (s) => {
    const last = before;
    if (s.trim()) before = s;
    if (model ? s[0] === '#' : s.startsWith('//')) return paint('c', s);
    if (s[0] === '"' || s.startsWith('r#"')) return paint('s', s);
    if (/^\d/.test(s)) return paint('n', s);
    if (model) return s === '~' || (/^[a-z]/.test(s) && last === '~') ? paint('k', s) : esc(s);
    if (KEYWORDS.has(s)) return paint('k', s);
    const to = /^[A-Za-z]/.test(s) && link(s);
    return to ? `<a href="${to}">${esc(s)}</a>` : esc(s);
  });
}

const problems = [];
function page({ dir, file, name, h1, about }) {
  const up = dir ? '../' : '';
  const isApi = dir === 'api/';
  let space = 'ppl';
  let own = '';
  /** Turn a link between documents into one between pages, or into the source on GitHub. */
  const turn = (to) => {
    if (/^(https?:|#)/.test(to)) return to;
    const [where, place] = to.split('#');
    const at = path.posix.join(path.posix.dirname(file), where);
    const other = PAGES.find((p) => p.file === at);
    if (other) return (up + other.dir || './') + (place ? '#' + place : '');
    if (!fs.existsSync(path.join(root, at))) problems.push(`${file} links to ${to}, which isn't there`);
    return source + at;
  };
  const link = (word) => {
    const at = found(word, space);
    return at && at !== described.get(own) && `${isApi ? '' : up + 'api/'}#${at}`;
  };
  const inline = (s) => s.replace(/`([^`]+)`|\[((?:`[^`]*`|[^\]])+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|[^`[*]+|[\s\S]/g, (all, code, label, to, bold) => {
    if (code !== undefined) {
      const at = link(code);
      return at ? `<a href="${at}"><code>${esc(code)}</code></a>` : `<code>${esc(code)}</code>`;
    }
    if (label !== undefined) return `<a href="${esc(turn(to))}">${label[0] === '`' ? `<code>${esc(label.slice(1, -1))}</code>` : esc(label)}</a>`;
    if (bold !== undefined) return `<b>${esc(bold)}</b>`;
    return esc(all);
  });

  const lines = read(file).split('\n').filter((l) => !/^<!-- .* -->$/.test(l) && !l.startsWith('They are also [on the site]'));
  const place = places();
  const out = [];
  const contents = [];
  const index = [];
  let item = null;
  for (let i = 0; i < lines.length; ) {
    const l = lines[i];
    const heading = l.match(/^(#+) (.+)$/);
    if (!l.trim()) i++;
    else if (heading) {
      const [, marks, words] = heading;
      const at = place(words);
      if (marks.length === 1) out.push(`<h1>${esc(h1 ?? words)}</h1>`);
      else {
        if (marks.length === 2) contents.push([at, plain(words)]);
        if (isApi) {
          item = null;
          if (marks.length === 2) index.push({ at, words, items: [] });
          else {
            item = { at, words, about: '' };
            index.at(-1).items.push(item);
            own = words;
            space = words.split('.').filter((part, n) => n === 0 || (/^[a-z]/.test(part) && ['nuts', 'graph', 'diagnose', 'dist', 'recover', 'loo', 'rewrite'].includes(part))).join('.');
          }
        }
        const label = isApi && marks.length === 3 ? `<code>${esc(words)}</code>` : inline(words);
        out.push(`<h${marks.length} id="${at}">${label} <a class="here" href="#${at}" aria-label="Link to ${esc(plain(words))}">#</a></h${marks.length}>`);
      }
      i++;
    } else if (l.startsWith('```')) {
      const lang = l.slice(3).trim();
      let to = i + 1;
      while (!lines[to].startsWith('```')) to++;
      const text = lines.slice(i + 1, to).join('\n');
      const body = lang === 'blood' || lang === '' ? (isApi ? hang : String)(ink(text, lang, link)) : esc(text);
      out.push(`<pre tabindex="0"${lang === 'sh' ? ' class="sh"' : ''}><code>${body}</code></pre>`);
      i = to + 1;
    } else if (l.startsWith('|')) {
      const rows = [];
      while (lines[i]?.startsWith('|')) rows.push(lines[i++]);
      const cells = (row) => row.slice(1, -1).split(/(?<!\\)\|/).map((c) => inline(c.trim().replaceAll('\\|', '|')));
      const head = cells(rows[0]);
      out.push(`<div class="scroll" tabindex="0" role="region" aria-label="Table"><table>${head.some(Boolean) ? `<thead><tr>${head.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead>` : ''}<tbody>\n${rows.slice(2).map((r) => `<tr>${cells(r).map((c, n) => (n ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`).join('\n')}\n</tbody></table></div>`);
    } else if (/^(-|\d+\.) /.test(l)) {
      const items = [];
      const ordered = /^\d/.test(l);
      while (/^(-|\d+\.) /.test(lines[i] ?? '') || /^ {2,}\S/.test(lines[i] ?? '')) {
        if (/^ /.test(lines[i])) items[items.length - 1] += ' ' + lines[i].trim();
        else items.push(lines[i].replace(/^(-|\d+\.) /, ''));
        i++;
      }
      // The API's own index becomes one that can be searched.
      if (isApi && !index.length) out.push('<!-- index -->');
      else out.push(`<${ordered ? 'ol' : 'ul'}>\n${items.map((t) => `<li>${inline(t)}</li>`).join('\n')}\n</${ordered ? 'ol' : 'ul'}>`);
    } else {
      const words = [];
      while (lines[i]?.trim() && !/^(#+ |```|\||- |\d+\. )/.test(lines[i])) words.push(lines[i++]);
      const text = words.join(' ');
      if (!text) throw new Error(`${file}:${i + 1} is something this can't turn into a page: ${l}`);
      if (item && !item.about) item.about = plain(text).match(/^.*?[.?!](?= |$)|^.*$/)[0];
      out.push(`<p${text.startsWith('Source: ') ? ' class="source"' : ''}>${inline(text)}</p>`);
    }
  }
  let body = out.join('\n');
  if (isApi) {
    const find = `<form id="find" role="search"><label for="find-word">Find a type or function</label> <input id="find-word" type="search" autocomplete="off" spellcheck="false" placeholder="warnings"> <output for="find-word"></output></form>`;
    const all = index.map((s) => `<section><p><a href="#${s.at}">${esc(s.words)}</a></p>\n<ul>\n${s.items.map((n) => `<li><a href="#${n.at}"><code>${esc(n.words.replace(/^ppl\./, ''))}</code></a> <span>${esc(n.about)}</span></li>`).join('\n')}\n</ul></section>`).join('\n');
    body = body.replace('<!-- index -->', () => `${find}\n<div id="index">\n${all}\n</div>`);
  }
  const site = dir ? '../../' : '../';
  const title = h1 ?? name;
  const url = `https://redam94.github.io/blood-draw/docs/${dir}`;
  const shell = read('site', 'examples', 'index.html');
  const mark = shell.match(/<svg viewBox="0 0 64 64"[\s\S]*?<\/svg>/)[0];
  const foot = shell.match(/<footer>[\s\S]*?<\/footer>/)[0];
  const n = PAGES.findIndex((p) => p.dir === dir);
  const after = PAGES[n + 1];
  return `<!doctype html>
<!-- Written by docs-site.mjs from ${file}. Change that file, not this one. -->
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} | Blood Draw</title>
  <meta name="description" content="${esc(about)}">
  <meta name="theme-color" content="#0a0a0a">
  <link rel="icon" href="${site}favicon.png" sizes="48x48">
  <link rel="icon" href="${site}favicon.svg" type="image/svg+xml" sizes="any">
  <link rel="apple-touch-icon" href="${site}apple-touch-icon.png">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Blood Draw">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${esc(about)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="https://redam94.github.io/blood-draw/social.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Blood Draw. Bayesian models in your browser. Beside the words, a hill of dots made by a fitted model.">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="${site}theme.css">
  <link rel="stylesheet" href="${site}tour.css">
  <link rel="stylesheet" href="${site}docs/docs.css">
  <script type="module" src="${site}docs/docs.js"></script>
</head>
<body>
  <a class="skip" href="#doc">Skip to the text</a>
  <header class="top">
    <a class="brand" href="${site}">${mark}Blood Draw</a>
    <nav class="pages" aria-label="Pages">
      <a href="${site}">Tutorial</a>
      <a href="${site}examples/">Examples</a>
      <a href="${site}inside/">Engine</a>
      <a href="${up || './'}" aria-current="${dir ? 'true' : 'page'}">Docs</a>
      <a href="${site}lab/">Lab</a>
    </nav>
  </header>
  <div class="page">
    <nav aria-label="Documents"><ul>
${PAGES.map((p) => `      <li><a href="${up + p.dir || './'}"${p.dir === dir ? ' aria-current="page"' : ''}>${p.name}</a>${p.dir === dir ? `\n        <ul>\n${contents.map(([at, words]) => `          <li><a href="#${at}">${esc(words)}</a></li>`).join('\n')}\n        </ul>\n      ` : ''}</li>`).join('\n')}
    </ul></nav>
    <main id="doc" tabindex="-1">
      <article${isApi ? ' class="api"' : ''}>
${body}
${after ? `<p class="ends"><a class="go" href="${up + after.dir}">Next: ${after.name}</a></p>` : ''}
      </article>
      ${foot}
    </main>
  </div>
</body>
</html>
`;
}

for (const p of PAGES) {
  const at = path.join(root, 'site', 'docs', p.dir, 'index.html');
  const text = page(p);
  if (fs.existsSync(at) && fs.readFileSync(at, 'utf8') === text) continue;
  if (check) problems.push(`site/docs/${p.dir} is out of date. Run node docs-site.mjs`);
  else {
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, text);
  }
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(check ? 'The pages match the documents.' : 'Written.');
