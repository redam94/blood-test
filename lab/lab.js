// The browser half of the lab. The language, the sampler and the page's words are in lab.wasm, which is
// written in Blood. This file forwards what the visitor does and runs one worker per chain.
import { paint, place, scene } from "../stage.js";

const $ = s => document.querySelector(s);
const decoder = new TextDecoder();
const encoder = new TextEncoder();
let wasm;
let app;
let workers = [];
let patches = [];
/** What to run, and the visitor's settings as Blood writes them down. */
let plan;
let settings = "";
/** The steps that clean the data, and the text they leave. Null while the original goes in as it is. */
let recipe = "";
/** The sources beside the main table, each with its steps, as Blood hands them over. */
let tables = "";
let cleaned = null;
/** The fits that were given a name, as Blood writes them down. */
let fits = "";
/** The sources that the model reads from itself, to go behind the main table. */
let beside = "";

const read = (ptr, len) => decoder.decode(new Uint8Array(wasm.memory.buffer, ptr >>> 0, len >>> 0));
const env = {
  lab_patch: (op, opLen, target, targetLen, value, valueLen) => patches.push([read(op, opLen), read(target, targetLen), read(value, valueLen)]),
  lab_drawn() {},
  lab_wants: () => 0,
  lab_moved() {},
  lab_draw: (ptr, len, background) => paint(wasm.memory, ptr, len, background),
};

function apply([op, target, value]) {
  if (op === "keep") return keep(value);
  if (op === "draft") return keep(value);
  if (op === "settings") return (settings = value);
  if (op === "recipe") return (recipe = value);
  if (op === "tables") return (tables = value);
  if (op === "fits") return (fits = value);
  if (op === "beside") return (beside = value);
  if (op === "cleaned") return (cleaned = value);
  if (op === "original") return (cleaned = null);
  if (op === "plan") {
    const [chains, warmup, draws, target, depth, seed, local, scaling, method] = value.split(" ").map(Number);
    return (plan = { chains, warmup, draws, target, depth, seed, ways: local | ((scaling === 1) << 1) | ((method === 1) << 2) | ((scaling === 2) << 3) | ((method === 2) << 4) });
  }
  // Once this call into Blood is over.
  if (op === "priors") return queueMicrotask(() => priors(false));
  if (op === "budget") return queueMicrotask(() => value ? budget(target.split(" ").map(Number), value) : shred());
  if (op === "recover") return queueMicrotask(() => recover(...value.split(" ").map(Number)));
  if (op === "file") return save(target, value);
  // These change the text, which calls Blood again.
  if (op === "goto") return queueMicrotask(() => goTo(Number(target)));
  if (op === "whole") return queueMicrotask(() => rewrite(value));
  if (op === "swap") return queueMicrotask(() => swap(...target.split(" ").map(Number), value));
  if (target === "#title" && value === "Your work") value = work?.name || origin || value;
  const el = $(target);
  // The part it belongs to may have gone since.
  if (!el) return;
  if (op === "html") {
    const across = target === "#sheet" ? $("#sheet .sheet")?.scrollLeft : 0;
    const held = el.contains(document.activeElement) && document.activeElement.id;
    el.innerHTML = value;
    if (held) document.getElementById(held)?.focus({ preventScroll: true });
    if (across) $("#sheet .sheet")?.scrollTo(across, 0);
  } else if (op === "@data-view" && el.dataset.view === value) return;
  else if (op === "text") el.textContent = value;
  else if (op === "place") place(el, value);
  else if (op === "value") el.value = value;
  else {
    // A step opens at its top.
    if (op === "@data-step" && el.dataset.step !== value) scrollTo(0, 0);
    el.setAttribute(op.slice(1), value);
  }
  // Controls on an old fit would mix its draws with the new model. The data and the priors are always current.
  if (op === "@data-stale" || op === "@data-step") $("#result").inert = $("#result").dataset.stale === "true" && Number(document.body.dataset.step) > 2;
}

/** Call into Blood, then carry out the patches it left behind. */
function call(name, ...args) {
  try {
    const result = wasm[name](...args);
    patches.splice(0).forEach(apply);
    rise();
    return result;
  } catch (error) {
    // A trapped instance must not be used again.
    workers.forEach(w => w.terminate());
    running = false;
    busy(false);
    $("#broken").hidden = false;
    $("#editor").inert = true;
    throw error;
  }
}

/** The hill under Closer look. There is one for the whole visit, which moves into each new answer. */
const solid = $("#solid");
let hill;

function rise() {
  const detail = $("#detail");
  if (!detail || solid.parentNode === detail || !detail.textContent) return;
  solid.hidden = false;
  detail.append(solid);
  hill ??= scene($("#hill"), call);
  // Worked out when someone gets to see it.
  hill.before = () => {
    hill.before = undefined;
    const made = call("lab_hill", app, still.matches ? 1 : 0);
    solid.hidden = !made;
    hill.show(made);
  };
  hill.wake();
}

/** Lend Blood a copy of some bytes for the length of one call. */
function lend(arrays, use) {
  const lent = arrays.map(a => {
    const ptr = wasm.blood_alloc(a.byteLength || 1, 16) >>> 0;
    if (!ptr) throw new Error("out of memory");
    new Uint8Array(wasm.memory.buffer, ptr, a.byteLength).set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    return [ptr, a.length];
  });
  const result = use(...lent.flat());
  lent.forEach(([ptr], i) => wasm.blood_free(ptr, arrays[i].byteLength || 1));
  return result;
}

/** The visitor's own work stays in this browser, between visits: the last few pieces, newest first. */
const SHELF = "model-lab"; // The old name of the site. Changing it would lose what visitors have saved.
const PIECES = 6;
const LARGEST = 20_000_000;
/** Up to this many letters, saving takes no time worth noticing. */
const QUICK = 500_000;
let shelf = [];
/** How long the text is that they are saved as. */
let shelved = 0;
/** The piece being edited, and the file it came from. */
let work = null;
let origin = "";

function recall() {
  try {
    const text = localStorage.getItem(SHELF);
    shelved = text?.length ?? 0;
    const found = JSON.parse(text);
    // The first version kept a single piece.
    shelf = Array.isArray(found) ? found : found ? [{ id: 1, name: "Earlier work", ...found }] : [];
  } catch {
    shelf = [];
  }
  list();
}

function list() {
  $("#saved").hidden = !shelf.length;
  $("#reopen").replaceChildren(
    ...shelf.map(p => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      Object.assign(button, { type: "button", textContent: p.name, title: p.name });
      Object.assign(button.dataset, { act: "reopen", n: p.id });
      item.append(button);
      return item;
    }),
  );
}

/** Save these pieces. If they don't all fit, nothing changes: earlier work is never dropped to make room. */
function store(pieces) {
  try {
    const text = JSON.stringify(pieces);
    localStorage.setItem(SHELF, text);
    shelved = text.length;
  } catch {
    return false;
  }
  shelf = pieces;
  list();
  return true;
}

/** A lesson from the tutorial as it was opened, until the visitor makes it their own. */
let lent = null;
let visiting = false;
const asItIs = () => JSON.stringify([$("#model").value, $("#data").value, settings, recipe, tables, fits]);

/** A lesson the tutorial handed over, once. */
function lesson() {
  try {
    const text = sessionStorage.getItem("model-lab-open");
    sessionStorage.removeItem("model-lab-open");
    const { name, model, data } = JSON.parse(text) ?? {};
    return typeof model === "string" && typeof data === "string" ? { name: String(name), model, data } : null;
  } catch {
    return null;
  }
}

function keep(name) {
  // Another tab may have saved something since.
  recall();
  work ??= { id: Date.now(), name: origin || name };
  // A lesson from the tutorial is saved once it is changed, so that looking at it or fitting it never pushes out
  // earlier work.
  if (visiting || lent === asItIs()) return;
  lent = null;
  const piece = { ...work, model: $("#model").value, data: $("#data").value, settings, recipe, tables, fits };
  const others = shelf.filter(p => p.id !== work.id);
  const put = piece => store([piece, ...others].slice(0, PIECES));
  const whole = put(piece);
  // The work itself matters more than one more kept fit.
  const without = !whole && put({ ...piece, fits: shelf.find(p => p.id === work.id)?.fits ?? "" });
  $("#fits-full").hidden = !without;
  unkept(!whole && !without);
}

/** Say when the work on the page is not being saved. */
function unkept(yes) {
  $("#unkept").hidden = !yes;
  $("#about").hidden = yes;
}

function save(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** Show the start or the workspace. */
function show(where) {
  if (document.body.dataset.at !== where) scrollTo(0, 0);
  document.body.dataset.at = where;
  // The drawings of the examples can wait until someone sees them.
  if (where === "home" && app) act("shelf", 0, "");
}

/** Put the visitor's work in the editor. An empty model asks Blood to write one. */
function bring(model, data, name = "", piece = null) {
  halt();
  show("work");
  origin = name;
  work = piece;
  unkept(false);
  // Before the work is read, which saves it again.
  fits = piece?.fits ?? "";
  $("#fits-full").hidden = true;
  act("plan", 0, piece?.settings ?? "");
  act("tables", 0, piece?.tables ?? "");
  act("recipe", 0, piece?.recipe ?? "");
  $("#fit").disabled = !lend([encoder.encode(model), encoder.encode(data)], (...text) => call("lab_bring", app, ...text));
  if (fits) act("fits", 0, fits);
}

/** An example is opening, so the next change starts a new piece of work. */
function leave() {
  origin = "";
  work = null;
  fits = "";
  $("#fits-full").hidden = true;
  unkept(false);
}

async function openFile(file) {
  if (!file) return;
  if (file.size > LARGEST) {
    show("work");
    $("#status").textContent = "That file is over 20 MB, which is more than the lab can take.";
    $("#status").dataset.state = "bad";
    return;
  }
  bring("", await file.text(), file.name);
}

/** Add a file to the sources, or put it in the place of the one that is open. Its steps stay. */
async function addSource(file, instead) {
  if (!file) return;
  const large = file.size > LARGEST;
  const text = large ? "" : await file.text();
  const open = $("#sources-list [aria-pressed=true]");
  halt();
  // The main table's original is the text on the page.
  if (instead && !large && text.trim() && (!open || open.id === "source0")) $("#data").value = text;
  else act("other", large ? 1 : instead ? 2 : 0, `${file.name}\n${text}`);
  check();
  $("#sources").scrollIntoView({ block: "nearest" });
}

const act = (name, n, value) => lend([encoder.encode(name), encoder.encode(value)], (...text) => call("lab_act", app, ...text, n));

/** What was typed, for Blood to read and clean. */
const typed = () => [encoder.encode($("#model").value), encoder.encode($("#data").value)];
/** What a chain works on: the model, and the data as the steps leave them, with any sources it reads from. */
const source = () => [encoder.encode($("#model").value), encoder.encode((cleaned ?? $("#data").value) + beside)];

function check() {
  clearTimeout(pause);
  pause = undefined;
  const ready = lend(typed(), (...text) => call("lab_edit", app, ...text));
  $("#fit").disabled = !ready;
  return ready;
}

/** Swap Fit and Stop, keeping keyboard focus on whichever takes the other's place. */
function busy(on) {
  const [from, to] = on ? [$("#fit"), $("#stop")] : [$("#stop"), $("#fit")];
  const focused = document.activeElement === from;
  to.hidden = false;
  from.hidden = true;
  if (focused) to.focus({ preventScroll: true });
}

/** Have at least this many workers ready, replacing any that failed. */
function crew(size) {
  if (workers.some(w => w.dead)) dismiss();
  while (workers.length < size) {
    const w = new Worker("./worker.js");
    // The script itself could not load or start.
    w.onerror = () => {
      w.dead = true;
      if (running) fail(true);
      else if (testing) halt();
      else if (quiet) w.onmessage({ data: {} });
    };
    w.postMessage({ module });
    workers.push(w);
  }
}

function dismiss() {
  workers.forEach(w => w.terminate());
  workers = [];
}

let running = false;
let trying;
/** Set while the priors are being sampled. */
let quiet = false;
/** Set while the fit is being tested on data it made. */
let testing = false;
let pause;
/** Set once the live view is up. */
let live = false;
const still = matchMedia("(prefers-reduced-motion: reduce)");

/** Drop any fit in progress. A worker cannot be interrupted, only replaced. */
function halt() {
  shred();
  if (testing) {
    testing = false;
    dismiss();
    crew(4);
    lend([new Float64Array()], (...none) => call("lab_trial", app, ...none, 0, 1));
  }
  if (running) {
    dismiss();
    crew(4);
  } else if (quiet) workers.pop().terminate();
  quiet = false;
  // A half-drawn animation says nothing once its chains are gone.
  if (running && live) $("#result").replaceChildren();
  running = false;
  live = false;
  busy(false);
}

function fail(crashed) {
  halt();
  call("lab_failed", app, crashed ? 1 : 0);
}

/** Fit the model with the settings Blood hands over when sampling begins. */
function fit() {
  clearTimeout(pause);
  halt();
  if (!check()) return;
  call("lab_begin", app);
  const { chains, warmup, draws, target, depth, seed, ways } = plan;
  crew(chains);
  running = true;
  busy(true);
  const [model, data] = source();
  const start = performance.now();
  const results = [];
  let next = 0;
  let painted = 0;
  live = false;
  workers.slice(0, chains).forEach((w, i) => {
    w.onmessage = ({ data: { result, crashed, news, done, failed } }) => {
      if (!running) return;
      if (news) {
        if (!live) call("lab_live", app);
        live = true;
        lend([news, failed], (rows, n, lost, o) => call("lab_news", app, rows, n, i, done, lost, o));
        if (painted) return;
        painted = requestAnimationFrame(() => {
          painted = 0;
          if (!running) return;
          call("lab_paint", app, performance.now() - start, warmup, warmup + draws);
        });
        return;
      }
      if (!result) return fail(crashed);
      // Hand them over in order, so that chain 3 is chain 3 wherever it is named.
      results[i] = result;
      // A quick chain may never have spoken, so give the live view its whole record.
      lend([new Float64Array(), result.arrays[4]], (rows, n, lost, o) => call("lab_news", app, rows, n, i, warmup + draws, lost, o));
      while (results[next]) {
        const { arrays, capped, gradients, reach } = results[next];
        results[next++] = undefined;
        lend(arrays, (...lent) => call("lab_chain", app, ...lent.slice(0, 10), capped, gradients, ...lent.slice(10), reach));
      }
      if (next < chains) return;
      running = false;
      busy(false);
      call("lab_finish", app, performance.now() - start);
    };
    // Chains of different seeds never share a stream.
    w.postMessage({ model, data, seed: (seed - 1) * 1000 + i + 1, warmup, draws, target, depth, ways, prior: false, pace: still.matches ? 1000 : 60 });
  });
}

/** Sample the priors without the data: on its own when `alone`, or quietly behind a finished fit. */
function priors(alone) {
  if (alone) {
    clearTimeout(pause);
    halt();
    if (!check()) return;
  }
  // The last worker, so that a fit started meanwhile still finds the others warm.
  crew(5);
  const worker = workers.at(-1);
  quiet = true;
  if (alone) {
    busy(true);
    $("#status").textContent = "Drawing from the priors.";
  }
  const none = new Float64Array();
  worker.onmessage = ({ data: { result, news } }) => {
    if (news || !quiet) return;
    quiet = false;
    if (alone) busy(false);
    const [draws, , , fits, lost] = result ? result.arrays : Array(5).fill(none);
    lend([draws, fits, lost], (...lent) => call("lab_priors", app, ...lent, alone ? 1 : 0));
  };
  const [model, data] = source();
  worker.postMessage({ model, data, seed: 977, warmup: 500, draws: 1000, target: 0.95, depth: 10, prior: true, pace: 1e9 });
}

/** The worker that holds a fit to plan spending from, and what it was made for. */
let planner = null;
let planning = "";
/** Plans asked for and not in yet. Only the last one still matters. */
let waiting = 0;
function shred() {
  if (!planner) return;
  planner.terminate();
  planner = null;
  const none = new Float64Array();
  lend([none, none, new Uint8Array()], (...parts) => call("lab_planned", app, ...parts));
}

function budget([warmup, draws, target, depth, seed, ways, size, reach], names) {
  const fresh = !planner || planning !== names;
  if (fresh) {
    planner?.terminate();
    waiting = 0;
    planner = new Worker("./worker.js");
    planner.postMessage({ module });
    planning = names;
  }
  const none = new Float64Array();
  const tell = (curves, plan, words) => lend([curves, plan, encoder.encode(words)], (...parts) => call("lab_planned", app, ...parts));
  const broken = () => {
    planning = "";
    tell(none, none, "The plan stopped unexpectedly. Try again.");
  };
  planner.onerror = broken;
  planner.onmessage = ({ data: { news, done, stuck, crashed } }) => {
    if (crashed) return broken();
    if (stuck) {
      planning = "";
      return tell(none, none, stuck);
    }
    if (!news) return;
    if (!done) tell(news, none, "");
    else if (--waiting === 0) tell(none, news, "");
  };
  waiting++;
  const [model, data] = source();
  // The first chain of the fit on the page, draw for draw.
  planner.postMessage({ model, data, seed: (seed - 1) * 1000 + 1, warmup, draws, target, depth, ways, pace: 1e9, budget: { names: fresh && encoder.encode(names), size, reach } });
}

/** Fit data that the model made, over and over, to see whether it finds what it was made from. */
function recover(rounds, warmup, draws, target, depth, seed, ways) {
  halt();
  crew(4);
  testing = true;
  busy(true);
  const [model, data] = source();
  const crewed = workers.slice(0, 4);
  let left = crewed.length;
  crewed.forEach((w, i) => {
    w.onmessage = ({ data: { news, done, over, crashed } }) => {
      if (!testing) return;
      if (news) return lend([news], (...ranks) => call("lab_trial", app, ...ranks, done, 0));
      if (crashed) return halt();
      if (!over || --left) return;
      testing = false;
      busy(false);
      lend([new Float64Array()], (...none) => call("lab_trial", app, ...none, 0, 1));
    };
    w.postMessage({ model, data, seed: (seed - 1) * 1000 + 501 + i, warmup, draws, target, depth, ways, recover: Math.ceil((rounds - i) / crewed.length) });
  });
}

/** Have a worker look for a form of the model that samples better, then fit that. */
function ease() {
  halt();
  if (!check()) return;
  crew(5);
  const worker = workers.at(-1);
  quiet = true;
  busy(true);
  $("#status").textContent = "Trying other forms of the model.";
  const [model, data] = source();
  worker.onmessage = ({ data: { eased } }) => {
    if (!quiet) return;
    // The worker always says what it found, so silence means it crashed.
    if (!eased) return fail(true);
    quiet = false;
    busy(false);
    const { changes } = eased;
    if (changes) {
      $("#model").value = eased.model;
      check();
    }
    lend([new TextEncoder().encode(changes)], (...lent) => call("lab_eased", app, ...lent));
    if (changes) fit();
  };
  worker.postMessage({ model, data, ease: true });
}

/** Where a line and column of the model are in its text. Blood counts columns in bytes. */
function offset(line, col) {
  const lines = $("#model").value.split("\n");
  const before = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0);
  return before + decoder.decode(encoder.encode(lines[line - 1] ?? "").slice(0, col - 1)).length;
}

/** Type over part of the model, so that it can be undone like any other typing. */
function type(from, to, text) {
  const box = $("#model");
  box.focus();
  box.setSelectionRange(from, to);
  if (document.execCommand("insertText", false, text)) return;
  box.setRangeText(text, from, to, "end");
  box.dispatchEvent(new Event("input", { bubbles: true }));
}

function swap(line, col, end, text) {
  type(offset(line, col), offset(line, end), text);
  check();
}

/** Put a kept fit's model in the place of the one on the page. */
function rewrite(text) {
  halt();
  type(0, $("#model").value.length, text);
  check();
}

const LINE = 22;
/** Bring what the last step changed into view, if it is off to the side. */
function reveal() {
  const table = $("#sheet .sheet");
  const changed = table?.querySelector(".fresh, .new");
  if (!changed) return;
  const right = changed.offsetLeft + changed.offsetWidth;
  if (changed.offsetLeft < table.scrollLeft || right > table.scrollLeft + table.clientWidth) table.scrollLeft = right - table.clientWidth + 24;
}

/** Change the steps that clean the data, and read everything again with them. */
function clean(name, n) {
  halt();
  const at = document.activeElement?.id;
  act(name, n, name === "step-add" ? $("#step").value : "");
  check();
  reveal();
  // Someone typing goes on typing. The button that was pressed may have gone with its step.
  if (name === "step-add" && at !== "add") $("#step")?.focus({ preventScroll: true });
  else if (at && !document.getElementById(at)) $("#recipe button, #tool-pick")?.focus({ preventScroll: true });
}

function goTo(line) {
  const box = $("#model");
  const from = offset(line, 1);
  box.focus();
  box.setSelectionRange(from, from + ($("#model").value.split("\n")[line - 1] ?? "").length);
  box.scrollTop = Math.max(0, (line - 1) * LINE - box.clientHeight / 2);
  box.scrollLeft = 0;
}

/** Keep the coloured copy and the line numbers under the letters. */
function align() {
  const { scrollLeft, scrollTop } = $("#model");
  $("#ink").style.transform = `translate(${-scrollLeft}px, ${-scrollTop}px)`;
  $("#gutter").style.transform = `translateY(${-scrollTop}px)`;
}

/** Offer words for what is being typed, just under it. */
function suggest(asked) {
  const box = $("#model");
  if (box.selectionStart !== box.selectionEnd) return hush();
  const before = box.value.slice(0, box.selectionStart);
  act("words", asked ? 1 : 0, before);
  const list = $("#words");
  if (!list.children.length) return hush();
  const line = before.split("\n");
  const over = Number(list.firstElementChild.dataset.over);
  const style = getComputedStyle(box);
  const pen = document.createElement("canvas").getContext("2d");
  pen.font = `${style.fontSize} ${style.fontFamily}`;
  const home = box.getBoundingClientRect();
  const left = home.left + parseFloat(style.paddingLeft) + pen.measureText(line.at(-1).slice(0, line.at(-1).length - over)).width - box.scrollLeft;
  const top = home.top + 12 + line.length * LINE - box.scrollTop + 4;
  list.style.left = `${Math.max(12, Math.min(left, innerWidth - list.offsetWidth - 12))}px`;
  list.style.top = `${top + list.offsetHeight > innerHeight ? top - list.offsetHeight - LINE - 8 : top}px`;
  picked = false;
  box.setAttribute("aria-activedescendant", "word0");
}

/** Whether the visitor has moved to a word, so that Enter means that word and not a new line. */
let picked = false;
function hush() {
  $("#words").replaceChildren();
  $("#model").removeAttribute("aria-activedescendant");
}

function accept(item) {
  const at = $("#model").selectionStart;
  const { word, over } = item.dataset;
  hush();
  type(at - Number(over), at, word);
}

/** Keys that belong to the list of words while it is open. */
function choose(e) {
  if (e.key === " " && e.ctrlKey) {
    e.preventDefault();
    return suggest(true);
  }
  const items = [...$("#words").children];
  if (!items.length) return;
  const at = items.findIndex(i => i.getAttribute("aria-selected") === "true");
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    const to = (at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items.forEach((item, i) => item.setAttribute("aria-selected", i === to));
    items[to].scrollIntoView({ block: "nearest" });
    $("#model").setAttribute("aria-activedescendant", items[to].id);
    picked = true;
  } else if ((e.key === "Tab" && !e.shiftKey) || (e.key === "Enter" && picked && !e.metaKey && !e.ctrlKey)) {
    e.preventDefault();
    accept(items[Math.max(at, 0)]);
  } else if (e.key === "Escape" || e.key === "ArrowLeft" || e.key === "ArrowRight") hush();
}

/** Turn the pages of simulated data until the button is pressed again or goes away. */
let flipping;
function play(button) {
  const on = !flipping;
  clearInterval(flipping);
  flipping = on ? setInterval(() => (button.isConnected && button.offsetParent ? act("flip", 0, "") : play(button)), 700) : undefined;
  button.setAttribute("aria-pressed", on);
  button.textContent = on ? "Stop" : "Flip through them";
}

/** Read a chart where the pointer is: the nearest mark if it has any, or else the values on its axes. */
const short = x => Number(x.toPrecision(3)).toLocaleString("en-US", { maximumFractionDigits: 6 });
function readAt(figure, x, y, key = 0) {
  const box = figure.querySelector("svg").getBoundingClientRect();
  const range = figure.dataset.range.split(" ").map(Number);
  figure.marks ??= (figure.dataset.marks ?? "").split("|").filter(Boolean).map(m => {
    const [, px, py, say] = m.match(/^(\S+) (\S+) (.*)$/s);
    return { x: Number(px), y: Number(py), say };
  });
  let says;
  if (figure.marks.length) {
    if (key) {
      figure.inOrder ??= [...figure.marks].sort((a, b) => a.x - b.x);
      figure.at = Math.min(figure.inOrder.length - 1, Math.max(0, (figure.at ?? (key > 0 ? -1 : figure.inOrder.length)) + key));
    }
    const far = m => Math.hypot((m.x - x) * box.width, (m.y - y) * box.height);
    const mark = key ? figure.inOrder[figure.at] : figure.marks.reduce((a, b) => (far(b) < far(a) ? b : a));
    ({ x, y, say: says } = mark);
  } else {
    if (key) x = figure.at = Math.min(1, Math.max(0, (figure.at ?? 0.5) + key * 0.02));
    const [up, over] = [...figure.querySelectorAll(".axis")].map(a => a.textContent);
    says = `${over} ${short(range[0] + x * (range[1] - range[0]))}`;
    if (range[2] !== range[3] && !key) says += `, ${up} ${short(range[2] + y * (range[3] - range[2]))}`;
  }
  let tip = figure.querySelector("output");
  if (!tip) {
    tip = document.createElement("output");
    tip.append(document.createElement("b"));
    figure.append(tip);
  }
  tip.firstChild.textContent = says;
  const home = figure.getBoundingClientRect();
  const left = box.left - home.left + x * box.width;
  tip.style.setProperty("--x", `${left}px`);
  tip.style.setProperty("--y", `${box.top - home.top + (1 - y) * box.height}px`);
  tip.style.setProperty("--h", `${box.height}px`);
  tip.style.setProperty("--top", `${box.top - home.top}px`);
  tip.dataset.side = left > home.width / 2 ? "left" : "right";
  tip.dataset.mark = figure.marks.length > 0;
}

let module;
// Someone with saved work goes straight back to it.
if (localStorage.getItem(SHELF)?.length > 2) document.body.dataset.at = "work";
try {
  module = await WebAssembly.compile(await (await fetch("./lab.wasm")).arrayBuffer());
  wasm = (await WebAssembly.instantiate(module, { env })).exports;
  wasm.__wasm_call_ctors?.();
  crew(4);
  app = call("lab_new");
  document.addEventListener("click", e => {
    const button = e.target.closest("button[data-act], g[data-act], a[data-act]");
    // The lab is this page: go to its start without loading it again, which would lose the fit.
    if (button?.matches("a")) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
    }
    if (!button) return;
    const { act: name, n } = button.dataset;
    if (name === "home") {
      show("home");
    } else if (name === "reopen") {
      const piece = shelf.find(p => p.id === Number(n));
      if (piece) bring(piece.model, piece.data, piece.name, piece);
    } else if (name === "mine") {
      bring("", "");
      $("#data").focus();
    } else if (name === "forget") {
      recall();
      store(shelf.filter(p => p.id !== work?.id));
      show("home");
      list();
    } else if (name.startsWith("step-") && name !== "step-edit") {
      clean(name, Number(n ?? 0));
    } else if (name === "priors") {
      priors(true);
    } else if (name === "ease") {
      ease();
    } else if (name === "play") {
      play(button);
    } else if (name === "careful" || name === "adapt" || name === "full") {
      act(name, 0, "");
      fit();
    } else {
      if (name === "example" || name === "write") halt();
      if (name === "example") {
        leave();
        show("work");
      }
      act(name, Number(n ?? 0), "");
      if (name === "column") $("#tool").scrollIntoView({ block: "nearest" });
      if (name === "tab") $("#result-tabs [aria-pressed=true]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (name === "write" || name === "example") check();
      // The row that was pressed has given way to the closer look.
      if (name === "focus" && !document.activeElement?.offsetParent) $("#tab1")?.focus();
      if (name === "focus") $("#result-tabs").scrollIntoView({ block: "nearest" });
      if (name === "go") $("#rail [aria-current]").scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  });
  document.addEventListener("change", e => {
    const { act: name, n } = e.target.dataset;
    if (!name || e.target.type === "range") return;
    if (e.target.type === "checkbox") return clean(name, Number(n));
    // These have been followed letter by letter.
    if (name === "part" && e.target.localName === "input") return;
    const writes = ["outcome", "role", "likely", "sure"].includes(name);
    const before = $("#model").value;
    act(name, Number(n ?? 0), e.target.value);
    if (name === "peek") reveal();
    if (!writes || $("#model").value === before) return;
    // The form has written another model. Blood has already cleared the old one's live view away.
    live = false;
    halt();
    check();
  });
  document.addEventListener("input", e => {
    if (e.target.type === "range") act(e.target.dataset.act, 0, e.target.value);
    if (e.target.id !== "step" && !e.target.matches("input[data-act='part']")) return;
    // Trying a step on a long table takes a moment, so wait for a pause.
    clearTimeout(trying);
    trying = setTimeout(() => e.target.isConnected && (e.target.id === "step" ? act("try", 0, e.target.value) : act("part", Number(e.target.dataset.n), e.target.value)), 120);
  });
  const charted = e => e.target.closest?.("figure[data-range]");
  document.addEventListener("pointermove", e => {
    const figure = charted(e);
    document.querySelectorAll("figure > output").forEach(o => o.parentElement !== figure && !o.parentElement.contains(document.activeElement) && o.remove());
    if (!figure) return;
    const box = figure.querySelector("svg").getBoundingClientRect();
    const [x, y] = [(e.clientX - box.left) / box.width, (box.bottom - e.clientY) / box.height];
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) readAt(figure, x, y);
    else figure.querySelector("output")?.remove();
  });
  // Show what a part of the graph hangs on before it is pressed.
  const trace = e => {
    const n = e.target.closest?.(".node")?.dataset.n;
    document.querySelectorAll("#map .link").forEach(l => l.toggleAttribute("data-lit", n !== undefined && (l.dataset.from === n || l.dataset.to === n)));
  };
  $("#map").addEventListener("pointerover", trace);
  $("#map").addEventListener("focusin", trace);
  $("#map").addEventListener("pointerleave", trace);
  $("#map").addEventListener("keydown", e => {
    if ((e.key !== "Enter" && e.key !== " ") || !e.target.matches("g[data-act]")) return;
    e.preventDefault();
    e.target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  $("#model").addEventListener("scroll", () => {
    align();
    hush();
  });
  $("#model").addEventListener("blur", hush);
  $("#model").addEventListener("keydown", choose);
  $("#model").addEventListener("click", () => act("words", 0, $("#model").value.slice(0, $("#model").selectionStart)) ?? hush());
  // Pressing a word must not take the caret out of the text.
  $("#words").addEventListener("pointerdown", e => {
    e.preventDefault();
    const item = e.target.closest("li");
    if (item) accept(item);
  });
  document.addEventListener("focusout", e => charted(e)?.querySelector("output")?.remove());
  document.addEventListener("keydown", e => {
    const key = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!key || !e.target.matches("figure[data-range]")) return;
    e.preventDefault();
    readAt(e.target, 0, 0.5, key);
  });
  for (const id of ["other", "swap"]) {
    $(`#${id}`).addEventListener("change", e => {
      addSource(e.target.files[0], id === "swap");
      e.target.value = "";
    });
  }
  $("#file").addEventListener("change", e => {
    openFile(e.target.files[0]);
    e.target.value = "";
  });
  const box = document.body;
  addEventListener("dragover", e => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    box.dataset.over = "true";
  });
  addEventListener("dragleave", e => {
    if (!e.relatedTarget) delete box.dataset.over;
  });
  addEventListener("drop", e => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    delete box.dataset.over;
    openFile(e.dataTransfer.files[0]);
  });
  $("#editor").addEventListener("submit", e => {
    e.preventDefault();
    fit();
  });
  $("#editor").addEventListener("input", e => {
    // The menus are answered when they change, and leave the text alone.
    if (e.target.localName !== "textarea") return;
    halt();
    if (e.target.id === "model") {
      act("ink", 0, e.target.value);
      align();
      if (e.isTrusted) suggest(false);
    }
    // Firefox loses what is first saved while a page is closing, so don't leave it until then.
    if (shelved + $("#data").value.length + tables.length + fits.length < QUICK) act("draft", e.target.id === "data" ? 1 : 0, e.target.value);
    // Half a word is not a mistake, so wait for a pause in the typing before saying so. Fit reads the text
    // again itself, so nobody has to wait for this.
    clearTimeout(pause);
    $("#fit").disabled = false;
    pause = setTimeout(check, 350);
  });
  $("#clean").addEventListener("keydown", e => {
    if (e.key !== "Enter" || e.metaKey || e.ctrlKey || !e.target.matches("input[type='text']")) return;
    // Enter would press Fit.
    e.preventDefault();
    clearTimeout(trying);
    if (e.target.id !== "step") act("part", Number(e.target.dataset.n), e.target.value);
    clean("step-add", 0);
  });
  $("#editor").addEventListener("keydown", e => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) fit();
  });
  // Whatever was typed last may not have been read yet, and it is saved when it is.
  const leaving = () => pause && check();
  addEventListener("pagehide", leaving);
  document.addEventListener("visibilitychange", () => document.hidden && leaving());
  $("#stop").addEventListener("click", () => {
    halt();
    check();
  });
  recall();
  const [last] = shelf;
  const sent = lesson();
  // The page that explains the examples links to them by number.
  const named = location.hash.match(/^#example-(\d{1,3})$/);
  if (named) history.replaceState(null, "", location.pathname);
  if (sent) {
    visiting = true;
    bring(sent.model, sent.data, sent.name);
    visiting = false;
    lent = asItIs();
  } else if (named && Number(named[1]) < $("#examples").querySelectorAll("[data-act=example]").length) {
    leave();
    show("work");
    act("example", Number(named[1]), "");
    check();
  } else if (last) bring(last.model, last.data, last.name, last);
  else show("home");
} catch (error) {
  $("#broken").hidden = false;
  throw error;
}
