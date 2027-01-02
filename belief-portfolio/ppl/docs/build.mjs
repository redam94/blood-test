// Writes docs/api.md and the lists in docs/language.md and docs/cleaning.md from the source, and quotes the example programs.
//
//   node docs/build.mjs           write them
//   node docs/build.mjs --check   fail if they are out of date, or if something in the API has no description
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, '..', 'src');
const check = process.argv.includes('--check');

// What is promised to people who build on the package, in reading order. Anything else that is `pub` in the source is there for
// the engine's own files and may change without notice.
const API = [
  ['Fit a model', 'Start here. One call compiles, samples and summarises.', ['ppl.fit', 'ppl.Options', 'ppl.Bounds', 'ppl.Bounds.roomy', 'ppl.Options.chain', 'ppl.Fit', 'ppl.Fit.warnings', 'ppl.Fit.table', 'ppl.Fit.summary', 'ppl.Fit.draws', 'ppl.Fit.find', 'ppl.Fit.divergences', 'ppl.Fit.forecasts', 'ppl.Fit.score', 'ppl.Forecast', 'ppl.gather', 'ppl.Bad']],
  ['Compile a model', 'Turn text into something that can be sampled, or find out why it can\'t be.', ['ppl.compile', 'ppl.compile_prior', 'ppl.compile_within', 'ppl.Model', 'ppl.Model.report', 'ppl.Model.simulate', 'ppl.Model.outline', 'ppl.Record', 'ppl.Record.width', 'ppl.Spot', 'ppl.enclose', 'ppl.sources_of']],
  ['Check and describe a model', 'For editors: every mistake at once, where it is, and what the model says piece by piece.', ['ppl.review', 'ppl.review_within', 'ppl.Review', 'ppl.Flaw', 'ppl.Piece', 'ppl.Stand', 'ppl.words', 'ppl.head', 'ppl.nearest', 'ppl.find_word']],
  ['Run chains', 'For running chains side by side, or looking in on one.', ['ppl.nuts.Settings', 'ppl.nuts.run', 'ppl.nuts.start', 'ppl.nuts.Sampler', 'ppl.nuts.Sampler.advance', 'ppl.nuts.Sampler.now', 'ppl.nuts.Sampler.place', 'ppl.nuts.Sampler.worked', 'ppl.nuts.Sampler.finish', 'ppl.nuts.Run', 'ppl.nuts.Rng', 'ppl.nuts.Rng.new', 'ppl.nuts.Rng.uniform', 'ppl.nuts.Rng.normal']],
  ['Bring your own sampler', 'The log density and its slopes, for any method of your own.', ['ppl.graph.Graph', 'ppl.graph.Graph.gradient']],
  ['Summaries and convergence', '', ['ppl.diagnose.summarize', 'ppl.diagnose.Summary', 'ppl.diagnose.quantile']],
  ['Check the model against the data', 'Simulated outcomes, for posterior predictive checks.', ['ppl.Site', 'ppl.Site.measure', 'ppl.Site.shown', 'ppl.STATS', 'ppl.BINS', 'ppl.FITTED', 'ppl.MAX_FITTED', 'ppl.MAX_PREDICTED', 'ppl.dist.Support', 'ppl.recover.begin', 'ppl.recover.begin_within', 'ppl.recover.Rounds', 'ppl.recover.Rounds.next', 'ppl.recover.Round', 'ppl.recover.why']],
  ['Compare models', 'How well each one predicts values it hasn\'t seen (PSIS-LOO).', ['ppl.loo.score', 'ppl.loo.Score', 'ppl.loo.apart', 'ppl.loo.stacked', 'ppl.loo.nudged', 'ppl.loo.sensitivity', 'ppl.MAX_POINTS']],
  ['Find an easier form', '', ['ppl.rewrite.easier', 'ppl.rewrite.easier_within', 'ppl.rewrite.Easier', 'ppl.rewrite.worth']],
  ['Plan spending', 'For models of what channels bring in.', ['ppl.budget', 'ppl.budget_within', 'ppl.Budget', 'ppl.Budget.best', 'ppl.Spend', 'ppl.Budget.curves', 'ppl.CURVE', 'ppl.expected']],
  ['Clean data', 'Steps in plain words. [Cleaning data](cleaning.md) lists them all.', ['ppl.prepare', 'ppl.prepare_with', 'ppl.prepare_within', 'ppl.Cleaned', 'ppl.Cleaned.further', 'ppl.Cleaned.further_with', 'ppl.Done', 'ppl.Sheet', 'ppl.Sheet.csv', 'ppl.Sheet.find', 'ppl.Sheet.numbers', 'ppl.Sheet.concerns', 'ppl.Concern', 'ppl.Other', 'ppl.table_name', 'ppl.first_aid', 'ppl.live_steps', 'ppl.quoted', 'ppl.is_blank', 'ppl.formulas']],
];

// Types that are mostly the engine's own business, and the fields that are promised.
const ONLY = { 'ppl.graph.Graph': ['size'] };

const found = new Map();
for (const file of fs.readdirSync(src).filter((f) => f.endsWith('.blood') && !f.endsWith('_tests.blood'))) {
  const lines = fs.readFileSync(path.join(src, file), 'utf8').split('\n');
  const space = lines.find((l) => l.startsWith('namespace ')).slice(10).trim();
  lines.forEach((line, i) => {
    const m = line.match(/^pub (fn|struct|enum|const) ([A-Za-z_.]+)/);
    if (!m) return;
    let a = i;
    while (/^(\/\/\/|@)/.test(lines[a - 1] ?? '')) a--;
    const doc = lines.slice(a, i).filter((l) => l.startsWith('///')).map((l) => l.slice(4));
    let b = i;
    if (/struct|enum/.test(m[1]) && !line.endsWith('}')) while (lines[b] !== '}') b++;
    found.set(`${space}.${m[2]}`, { file, kind: m[1], doc, body: lines.slice(i, b + 1) });
  });
}

const problems = [];
/** The fields a caller can use, each with its comment. */
function fields(name, item) {
  const out = [];
  let hidden = false;
  let said = [];
  let covered = false;
  for (const l of item.body.slice(1, -1)) {
    if (/^\s*\/\//.test(l)) { if (/^\s*\/\/\//.test(l)) said.push(l.replace('///', '//')); continue; }
    if (item.kind === 'struct' && (!/^\s*pub /.test(l) || (ONLY[name] && !ONLY[name].some((f) => l.trim().startsWith(`pub ${f}:`))))) { hidden = true; said = []; covered = false; continue; }
    if (said.length) covered = true;
    if (!covered) problems.push(`${name}: ${l.trim()} has no description`);
    out.push(...said, l);
    said = [];
  }
  if (hidden && item.kind === 'struct') out.push(ONLY[name] ? '    // and fields that may change' : '    // and private fields');
  return out;
}

function shown(name, item) {
  const head = item.body[0].replace(/^pub /, '');
  if (item.body.length === 1) return item.kind === 'fn' ? head.replace(/^(.*?(?: fails \{[^}]*\})?) \{.*$/, '$1') : head;
  if (item.kind === 'fn') return head.replace(/ \{$/, '');
  return [head, ...fields(name, item), '}'].join('\n');
}

/** The place a heading gets on GitHub. `ppl.fit` and `ppl.Fit` would share one, so the second is numbered. */
const places = () => {
  const taken = new Map();
  return (heading) => {
    const place = heading.toLowerCase().replace(/[^a-z0-9_ -]/g, '').replaceAll(' ', '-');
    const n = taken.get(place) ?? 0;
    taken.set(place, n + 1);
    return n ? `${place}-${n}` : place;
  };
};
const at = new Map();
const next = places();
next('API reference');
for (const [title, , names] of API) for (const heading of [title, ...names]) at.set(heading, next(heading));
const api = ['# API reference', '', 'Every type and function you can rely on, written from the source. Anything else that is public is there for the package\'s own files and may change without notice.', ''];
for (const [title, about, names] of API) {
  api.push(`- [${title}](#${at.get(title)}): ${names.map((n) => `[\`${n.replace(/^ppl\./, '')}\`](#${at.get(n)})`).join(', ')}`);
}
for (const [title, about, names] of API) {
  api.push('', `## ${title}`);
  if (about) api.push('', about);
  for (const name of names) {
    const item = found.get(name);
    if (!item) { problems.push(`${name} is listed in docs/build.mjs and isn't public in the source`); continue; }
    if (!item.doc.length) problems.push(`${name} has no description`);
    api.push('', `### ${name}`, '', '```blood', shown(name, item), '```', '', ...item.doc, '', `Source: [\`${item.file}\`](../src/${item.file})`);
  }
}
const files = { 'api.md': api.join('\n') + '\n' };

/** The pairs in a list the source returns, such as `words()`. */
function pairs(name) {
  const text = fs.readFileSync(path.join(src, found.get(name).file), 'utf8');
  const from = text.indexOf(`pub fn ${name.split('.').pop()}()`);
  return [...text.slice(from, text.indexOf('\n}\n', from)).matchAll(/\("((?:[^"\\]|\\.)*)", "((?:[^"\\]|\\.)*)"(?:, (true|false))?\)/g)].map((m) => [m[1].replaceAll('\\"', '"'), m[2], m[3]]);
}
const table = (rows) => ['| Write | For |', '| --- | --- |', ...rows.map(([a, b]) => `| \`${a}\` | ${b} |`)].join('\n');
const lists = {
  distributions: () => table(pairs('ppl.words').filter((w) => w[2] === 'true')),
  functions: () => table(pairs('ppl.words').filter((w) => w[2] === 'false')),
  formulas: () => table(pairs('ppl.formulas')),
};
/** An example program, whole, or only the lines between two of its words. */
function quote(name) {
  return '```blood\n' + fs.readFileSync(path.join(here, '..', '..', 'examples', 'src', name + '.blood'), 'utf8').trim() + '\n```';
}
for (const file of ['../README.md', 'guide.md', 'language.md', 'cleaning.md']) {
  files[file] = fs.readFileSync(path.join(here, file), 'utf8').replace(/(<!-- (list|example): (\w+) -->\n)[\s\S]*?(<!-- end -->)/g, (_, open, kind, name, close) => `${open}${kind === 'list' ? lists[name]() : quote(name)}\n${close}`);
}

for (const [file, text] of Object.entries(files)) {
  const at = path.join(here, file);
  const old = fs.existsSync(at) ? fs.readFileSync(at, 'utf8') : '';
  if (old === text) continue;
  if (check) problems.push(`${path.basename(file)} is out of date. Run node docs/build.mjs`);
  else fs.writeFileSync(at, text);
}
// Links between the documents, and to places inside them.
for (const [file, text] of Object.entries(files)) {
  for (const [, to] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^https?:/.test(to)) continue;
    const [page, place] = to.split('#');
    const slug = places();
    const at = page ? path.join(here, path.dirname(file), page) : path.join(here, file);
    if (!fs.existsSync(at)) { problems.push(`${path.basename(file)} links to ${to}, which isn't there`); continue; }
    if (place && !fs.readFileSync(at, 'utf8').split('\n').some((l) => /^#+ /.test(l) && slug(l.replace(/^#+ /, '')) === place)) problems.push(`${path.basename(file)} links to ${to}, and there is no such heading`);
  }
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(check ? 'The documents match the source.' : 'Written.');
