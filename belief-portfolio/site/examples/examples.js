// The browser half of the examples. The words, the fits and the pictures come from lab/lab.wasm, which is written in
// Blood. This file shows one example at a time, runs its four chains and hands the hill to WebGL.
import { still } from "../motion.js";
import { paint, place, scene } from "../stage.js";

const $ = s => document.querySelector(s);
const decoder = new TextDecoder();
const encoder = new TextEncoder();
const CHAINS = 4;
const WARMUP = 500;
const DRAWS = 1000;
/** Let each chain say whether scaling unknowns together helps, as the lab does unless told otherwise. */
const CHOOSE = 8;
let wasm;
let module;
let cases;
let patches = [];
let dead = false;
let hill;
/** What the workers are to be given. */
let model = "";
let data = "";
let target = 0.9;
let at = -1;
let changed = false;

const read = (ptr, len) => decoder.decode(new Uint8Array(wasm.memory.buffer, ptr >>> 0, len >>> 0));
const env = {
  lab_patch: (op, opLen, where, whereLen, value, valueLen) => patches.push([read(op, opLen), read(where, whereLen), read(value, valueLen)]),
  lab_drawn() {},
  lab_wants: () => 0,
  lab_moved() {},
  lab_draw: (ptr, len, background) => paint(wasm.memory, ptr, len, background),
};

function apply([op, where, value]) {
  if (op === "model") return (model = value);
  if (op === "hand") return ([data, target] = [value, Number(where)]);
  const el = $(where);
  if (!el) return;
  if (op === "html") el.innerHTML = value;
  else if (op === "text") el.textContent = value;
  else if (op === "place") place(el, value);
  else el.setAttribute(op.slice(1), value);
}

/** Call into Blood, then carry out what it asked for. */
function call(name, ...args) {
  if (dead) return;
  let result;
  try {
    result = wasm[name](...args);
  } catch (error) {
    // An instance that has trapped must not be used again.
    dead = true;
    $("#broken").hidden = false;
    throw error;
  }
  patches.splice(0).forEach(apply);
  return result;
}

/** Lend Blood these arrays for the length of one call. */
function lend(arrays, use) {
  const held = arrays.map(a => {
    const ptr = wasm.blood_alloc(a.byteLength || 1, 16) >>> 0;
    if (!ptr) throw new Error("out of memory");
    new Uint8Array(wasm.memory.buffer, ptr, a.byteLength).set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    return [ptr, a.byteLength, a.length];
  });
  use(...held.flatMap(([ptr, , length]) => [ptr, length]));
  for (const [ptr, size] of held) wasm.blood_free(ptr, size || 1);
}

let workers = [];
let round = 0;

/** A worker can't be interrupted, only replaced. */
function halt() {
  round++;
  if (workers.some(w => w.busy)) {
    workers.forEach(w => w.terminate());
    workers = [];
  }
}

function crew() {
  while (workers.length < CHAINS) {
    const w = new Worker("../lab/worker.js");
    w.postMessage({ module });
    workers.push(w);
  }
}

function progress(share, words) {
  const bar = $("#progress");
  bar.toggleAttribute("data-done", share === 1);
  bar.style.setProperty("--done", `${Math.round(share * 100)}%`);
  // Said once, and not at every step.
  const said = bar.querySelector("span");
  if (said.textContent !== words) said.textContent = words;
}

function fit() {
  halt();
  crew();
  const mine = round;
  const results = [];
  const done = Array(CHAINS).fill(0);
  const start = performance.now();
  let left = CHAINS;
  $("#example").dataset.busy = "";
  progress(0, "Four chains are running.");
  const fail = () => {
    if (mine !== round) return;
    halt();
    progress(0, "The sampler stopped. Reload the page to try again.");
  };
  workers.forEach((w, i) => {
    w.busy = true;
    w.onerror = fail;
    w.onmessage = ({ data: { result, news, done: far } }) => {
      if (mine !== round) return;
      if (news) {
        done[i] = far;
        return progress(Math.min(0.99, done.reduce((a, b) => a + b) / CHAINS / (WARMUP + DRAWS)), "Four chains are running.");
      }
      w.busy = false;
      if (!result) return fail();
      results[i] = result;
      done[i] = WARMUP + DRAWS;
      if (!--left) show(results, performance.now() - start);
    };
    w.postMessage({ model: encoder.encode(model), data: encoder.encode(data), seed: i + 1, warmup: WARMUP, draws: DRAWS, target, depth: 10, ways: CHOOSE, prior: false, pace: 120 });
  });
}

function show(results, ms) {
  call("lab_cases_begin", cases);
  for (const { arrays, capped, gradients, reach } of results) lend(arrays, (...lent) => call("lab_cases_chain", cases, ...lent, capped, gradients, reach));
  call("lab_cases_finish", cases, ms);
  $("#over").hidden = !$("#fitted").textContent;
  const made = call("lab_cases_hill", cases, still ? 1 : 0);
  $("#result").toggleAttribute("data-level", !made);
  $("#hill-words").hidden = !made;
  hill.show(made);
  delete $("#example").dataset.busy;
  progress(1, "The fit is done.");
}

/** Show an example, and fit it. */
function open(n, change = false) {
  at = n;
  changed = change;
  call("lab_cases_open", cases, n, change ? 1 : 0);
  fit();
}

const links = () => [...document.querySelectorAll("#list a")];

/** Follow the address: each example has one of its own. */
function follow() {
  const all = links();
  const here = all.find(a => a.hash === location.hash) ?? all[0];
  const n = Number(here.dataset.n);
  if (n === at) return;
  for (const a of all) a.removeAttribute("aria-current");
  here.setAttribute("aria-current", "page");
  // Keep it in view in the list, without moving the page.
  const list = $(".page nav");
  const top = here.offsetTop - list.clientHeight / 2;
  if (here.offsetTop < list.scrollTop || here.offsetTop > list.scrollTop + list.clientHeight - 40) list.scrollTop = top;
  $("#pick").value = here.hash;
  const after = all[(all.indexOf(here) + 1) % all.length];
  $("#next").href = after.hash;
  $("#next").textContent = `Next: ${after.firstChild.textContent.trim()}`;
  // What the last one gave is not about this one.
  for (const part of ["#verdict", "#keys", "#took", "#fitted"]) $(part).replaceChildren();
  hill.show(0n);
  $("#hill-kept").textContent = "";
  $("#over").hidden = false;
  const first = at < 0;
  open(n);
  document.title = `${$("#name").textContent} | Blood Draw`;
  if (!first) {
    scrollTo(0, 0);
    $("#example").focus({ preventScroll: true });
  }
}

try {
  const response = await fetch("../lab/lab.wasm");
  if (!response.ok) throw new Error("lab.wasm: " + response.status);
  module = await WebAssembly.compile(await response.arrayBuffer());
  wasm = new WebAssembly.Instance(module, { env }).exports;
  wasm.__wasm_call_ctors?.();
  cases = call("lab_cases");
  hill = scene($("#hill"), call);
  for (const group of document.querySelectorAll("#list > li")) {
    const some = document.createElement("optgroup");
    some.label = group.querySelector("b").textContent;
    for (const a of group.querySelectorAll("a")) some.append(new Option(a.firstChild.textContent.trim(), a.hash));
    $("#pick").append(some);
  }
  $("#pick").addEventListener("change", e => (location.hash = e.target.value));
  $("#change").addEventListener("click", () => open(at, !changed));
  $("#fitted").addEventListener("click", e => {
    const way = e.target.closest("[data-act='fit-view']");
    if (!way || "busy" in $("#example").dataset) return;
    call("lab_cases_view", cases, Number(way.dataset.n));
    // The buttons were drawn again, so the one that was pressed needs the focus back.
    document.getElementById(way.id)?.focus();
  });
  addEventListener("hashchange", follow);
  follow();
} catch (error) {
  $("#broken").hidden = false;
  throw error;
}
