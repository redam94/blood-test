// The browser half of the tutorial. The lessons, the fits and the pictures come from lab/lab.wasm, which is written
// in Blood. This file forwards what the visitor does, runs the chains and hands the drawing to WebGL.
import { grains, morph, once, play, still } from "./motion.js";

const $ = s => document.querySelector(s);
const decoder = new TextDecoder();
const encoder = new TextEncoder();
const CHAINS = 4;
let wasm;
let tour;
let patches = [];
let dead = false;

const read = (ptr, len) => decoder.decode(new Uint8Array(wasm.memory.buffer, ptr >>> 0, len >>> 0));
const env = {
  lab_patch: (op, opLen, target, targetLen, value, valueLen) => patches.push([read(op, opLen), read(target, targetLen), read(value, valueLen)]),
  lab_drawn() {},
  lab_wants: () => 0,
  lab_moved() {},
  lab_draw: (ptr, len, background) => draw(ptr >>> 0, len >>> 0, background),
};

/** The lesson last asked for, with its name and data. */
let handed;

function apply([op, target, value]) {
  if (op === "hand") return (handed = { name: target, data: value });
  // Typing calls Blood again, so it waits until this call is over.
  if (op === "type") return queueMicrotask(() => type($(target), value));
  const el = $(target);
  if (!el) return;
  if (op === "place") {
    const [x, y] = value.split(" ");
    el.style.translate = `${x}px ${y}px`;
  } else if (op === "html") {
    // A button that was just pressed is written again with its neighbours.
    const held = el.contains(document.activeElement) ? document.activeElement.dataset.try : undefined;
    if (target.startsWith("#out")) morph(el, () => (el.innerHTML = value));
    else el.innerHTML = value;
    if (held !== undefined) (el.querySelector(`[data-try="${held}"]`) ?? el.querySelector("button"))?.focus({ preventScroll: true });
  } else if (op === "text") el.textContent = value;
  else if (op === "value") {
    el.value = value;
    grow(el);
  }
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
  const batch = patches;
  patches = [];
  batch.forEach(apply);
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
  const result = use(...held.flatMap(([ptr, , length]) => [ptr, length]));
  for (const [ptr, size] of held) wasm.blood_free(ptr, size || 1);
  return result;
}

/** Type over a model, so that it can be undone like any other typing. */
function type(box, text) {
  const back = document.activeElement;
  box.focus({ preventScroll: true });
  box.select();
  if (!document.execCommand("insertText", false, text)) {
    box.value = text;
    box.dispatchEvent(new Event("input", { bubbles: true }));
  }
  back?.focus({ preventScroll: true });
  settle(Number(box.closest("[data-lesson]").dataset.lesson));
}

/* Fits run one lesson at a time. Each keeps only its newest model. */
const pauses = {};
const queue = new Set();
let running = null;
let module;
let workers = [];

function crew() {
  while (workers.length < CHAINS + 1) {
    const w = new Worker("./lab/worker.js");
    w.onerror = () => fail();
    w.postMessage({ module });
    workers.push(w);
  }
}

function dismiss() {
  workers.forEach(w => w.terminate());
  workers = [];
}

/** Keep the editor as tall as its model, with a line to spare. */
function grow(box) {
  box.style.height = `${(box.value.trimEnd().split("\n").length + 1) * 23 + 32}px`;
}

/** Have Blood read a lesson's model as it stands. Returns whether it can be fitted. */
function look(i) {
  const ready = lend([encoder.encode($("#model" + i).value)], (ptr, n) => call("lab_tour_edit", tour, ptr, n, i));
  for (const dial of document.querySelectorAll(`[data-lesson="${i}"] [data-line]`)) {
    const held = number(dial);
    dial.disabled = !held;
    if (held) dial.value = held.value;
    $(`#${dial.id}-now`).textContent = held ? held.value : "not in this model";
  }
  return ready;
}

/** The number in a model that a slider stands for, and where it is written. */
function number(dial) {
  const text = $("#model" + dial.closest("[data-lesson]").dataset.lesson).value;
  const line = new RegExp(`^(${dial.dataset.line} *~ *\\w+\\()([^()]*)\\)`, "m").exec(text);
  const parts = line?.[2].split(",") ?? [];
  const mine = parts[dial.dataset.arg];
  if (!mine?.trim() || !Number.isFinite(Number(mine))) return;
  const from = line.index + line[1].length + parts.slice(0, dial.dataset.arg).join(",").length + (dial.dataset.arg > 0 ? 1 : 0) + (mine.length - mine.trimStart().length);
  return { value: Number(mine), from, to: from + mine.trim().length };
}

/** Write a slider's number into its model. The fit under way is let finish, so the picture keeps up with the hand. */
function steer(dial) {
  const held = number(dial);
  if (!held || held.value === Number(dial.value)) return;
  const i = Number(dial.closest("[data-lesson]").dataset.lesson);
  clearTimeout(pauses[i]);
  $("#model" + i).setRangeText(dial.value, held.from, held.to);
  if (!look(i)) return;
  $("#out" + i).dataset.stale = true;
  queue.add(i);
  next();
}

/** Read a lesson's model, and fit it if it can be. */
function settle(i) {
  clearTimeout(pauses[i]);
  grow($("#model" + i));
  const ready = look(i);
  if (running?.i === i) {
    // A worker can't be interrupted, only replaced.
    dismiss();
    running = null;
  }
  queue.delete(i);
  $("#out" + i).dataset.stale = true;
  if (ready) queue.add(i);
  next();
}

function fail() {
  if (!running) return;
  const { i } = running;
  dismiss();
  running = null;
  $("#trouble" + i).textContent = "This model stopped the sampler. Change it and it will run again.";
  next();
}

function next() {
  if (running || dead || !queue.size) return;
  const [i] = queue;
  queue.delete(i);
  crew();
  const text = $("#model" + i).value;
  const model = encoder.encode(text);
  call("lab_tour_hand", tour, i);
  const data = encoder.encode(handed.data);
  const mine = (running = { i });
  const results = [];
  const start = performance.now();
  let ms = 0;
  let left = CHAINS + 1;
  workers.forEach((w, k) => {
    const prior = k === CHAINS;
    w.onmessage = ({ data: { result, news } }) => {
      if (news || running !== mine) return;
      if (!result) return fail();
      results[k] = result;
      // The prior is for the picture, so it doesn't count as time spent fitting.
      if (!prior) ms = performance.now() - start;
      if (--left) return;
      running = null;
      show(i, model, results, ms);
      next();
    };
    w.postMessage({ model, data, seed: prior ? 977 : k + 1, warmup: 500, draws: 1000, target: prior ? 0.95 : 0.9, depth: 10, ways: 0, prior, pace: 1e9 });
  });
}

function show(i, model, results, ms) {
  lend([model], (ptr, n) => call("lab_tour_begin", tour, ptr, n, i));
  for (const { arrays, capped, gradients, reach } of results.slice(0, CHAINS)) lend(arrays, (...lent) => call("lab_tour_chain", tour, ...lent, capped, gradients, reach));
  lend([results[CHAINS].arrays[0]], (...lent) => call("lab_tour_priors", tour, ...lent));
  call("lab_tour_finish", tour, i, ms);
  // What is shown may already be out of date, if a slider has moved on.
  if (!queue.has(i)) delete $("#out" + i).dataset.stale;
}

/* The sampler at work. */
const canvas = $("#bowl");
const gl = canvas.getContext("webgl2", { antialias: true });

function startGl() {
  const program = gl.createProgram();
  const add = (kind, source) => {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, "#version 300 es\nprecision highp float;\n" + source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  };
  add(gl.VERTEX_SHADER, "layout(location=0) in vec4 p; layout(location=1) in vec4 c; out vec4 v; void main() { v = vec4(c.rgb * c.a, c.a); gl_Position = p; }");
  add(gl.FRAGMENT_SHADER, "in vec4 v; out vec4 o; void main() { o = v; }");
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.enableVertexAttribArray(0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
  gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 20, 16);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}

function draw(ptr, len, background) {
  if (!gl) return;
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor((background & 255) / 255, ((background >> 8) & 255) / 255, ((background >> 16) & 255) / 255, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(wasm.memory.buffer, ptr, len * 4), gl.STREAM_DRAW);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, len / 5);
}

let inView = false;
let queued = false;
let last = 0;

function wake() {
  if (!gl || queued || dead || !inView) return;
  queued = true;
  requestAnimationFrame(now => {
    queued = false;
    if (!inView) return;
    // The first frame after a rest must not jump.
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const { clientWidth: w, clientHeight: h } = canvas;
    const scale = Math.min(devicePixelRatio, 2);
    const [pw, ph] = [Math.round(w * scale), Math.round(h * scale)];
    if (canvas.width !== pw || canvas.height !== ph) [canvas.width, canvas.height] = [pw, ph];
    if (call("lab_tour_frame", tour, dt, w, h)) wake();
  });
}

function turn(what) {
  call("lab_tour_turn", tour, what);
  wake();
}

/* The graph, run forwards and then backwards. */
let passing = () => {};

function pass() {
  if (still) {
    $("#pass-now").textContent = "Forwards, each step is worked out from the ones above it. Backwards, each hands its slope to the steps it was made from.";
    return;
  }
  const svg = $("#drawn svg");
  const links = [...svg.querySelectorAll(".link")].map(g => ({ g, path: g.querySelector("path"), from: g.dataset.from, to: g.dataset.to }));
  // A link can only carry a value once every link into its start has.
  const depth = piece => Math.max(-1, ...links.filter(l => l.to === piece).map(l => depth(l.from))) + 1;
  for (const l of links) l.turn = depth(l.from);
  const turns = Math.max(...links.map(l => l.turn)) + 1;
  passing();
  svg.querySelectorAll(".bead").forEach(b => b.remove());
  for (const l of links) {
    l.long = l.path.getTotalLength();
    l.bead = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    l.bead.setAttribute("r", 5);
    l.bead.setAttribute("class", "bead");
    l.g.removeAttribute("data-lit");
    svg.append(l.bead);
  }
  const way = (back, then) => {
    $("#pass-now").textContent = back ? "Backwards: each step hands its slope to the steps it was made from." : "Forwards: each step is worked out from the ones above it.";
    passing = play(turns * 750, t => {
      for (const l of links) {
        const at = t * turns - (back ? turns - 1 - l.turn : l.turn);
        const on = at > 0 && at < 1;
        l.g.toggleAttribute("data-lit", at > 0);
        l.g.toggleAttribute("data-back", back);
        l.bead.style.opacity = on ? 1 : 0;
        if (!on) continue;
        const p = l.path.getPointAtLength(l.long * (back ? 1 - at : at));
        l.bead.setAttribute("cx", p.x);
        l.bead.setAttribute("cy", p.y);
      }
    }, then);
  };
  way(false, () => way(true, () => {
    for (const l of links) {
      l.bead.remove();
      l.g.removeAttribute("data-lit");
      l.g.removeAttribute("data-back");
    }
    $("#pass-now").textContent = "One pass each way, and every slope is known.";
  }));
}

/* Four chains, drawn as they run. */
let meeting = () => {};

function meet(split) {
  meeting();
  for (const b of document.querySelectorAll("[data-meet]")) b.setAttribute("aria-pressed", b.dataset.meet === String(Number(split)));
  call("lab_tour_meet", tour, split ? 1 : 0);
  if (still) return void call("lab_tour_follow", tour, 1000);
  let id;
  const frame = () => {
    if (!dead && call("lab_tour_follow", tour, 2)) id = requestAnimationFrame(frame);
  };
  id = requestAnimationFrame(frame);
  meeting = () => cancelAnimationFrame(id);
}

/** Take a lesson to the lab, as it stands. */
function open(i) {
  call("lab_tour_hand", tour, i);
  try {
    sessionStorage.setItem("model-lab-open", JSON.stringify({ ...handed, model: $("#model" + i).value }));
  } catch {
    // Without storage the lab opens at its start, where the same examples are.
  }
  location.href = "lab/";
}

function listen() {
  document.addEventListener("input", e => {
    const bench = e.target.closest("[data-lesson]");
    if (!bench) return;
    if (e.target.dataset.line) return steer(e.target);
    const i = Number(bench.dataset.lesson);
    clearTimeout(pauses[i]);
    grow(e.target);
    // The coloured copy has to keep up with every letter.
    look(i);
    pauses[i] = setTimeout(settle, 400, i);
  });
  document.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.try) call("lab_tour_change", tour, Number(b.closest("[data-lesson]").dataset.lesson), Number(b.dataset.try));
    else if (b.dataset.open) open(Number(b.dataset.open));
    else if (b.dataset.turn) turn(Number(b.dataset.turn));
    else if (b.dataset.meet) meet(b.dataset.meet === "1");
    else if (b.id === "pass") pass();
  });
  for (const box of document.querySelectorAll("textarea"))
    box.addEventListener("scroll", () => (box.previousElementSibling.style.translate = `${-box.scrollLeft}px ${-box.scrollTop}px`));

  // Belief can be taken hold of. The picture is redrawn under the hand, so what holds on is the box around it.
  const held = $("#out1");
  let grip;
  held.addEventListener("pointerdown", e => {
    const svg = e.target.closest(".belief svg");
    if (!svg || $("#guess").disabled) return;
    grip = { x: e.clientX, wide: svg.clientWidth, guess: Number($("#guess").value) };
    held.setPointerCapture(e.pointerId);
  });
  held.addEventListener("pointermove", e => {
    if (!grip) return;
    $("#guess").value = grip.guess + ((e.clientX - grip.x) / grip.wide) * 100;
    steer($("#guess"));
  });
  for (const end of ["pointerup", "pointercancel"]) held.addEventListener(end, () => (grip = undefined));

  grains($("#grains"));
  once($("#drawn"), pass);
  once($(".meet"), () => meet(false));

  // A lesson runs when it is about to be seen.
  const near = new IntersectionObserver(
    entries => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        near.unobserve(target);
        settle(Number(target.dataset.lesson));
      }
    },
    { rootMargin: "300px" },
  );
  document.querySelectorAll("[data-lesson]").forEach(b => near.observe(b));

  new IntersectionObserver(([{ isIntersecting }]) => {
    inView = isIntersecting;
    last = performance.now();
    wake();
  }).observe(canvas);
  new ResizeObserver(wake).observe(canvas);
  const point = kind => e => {
    const box = canvas.getBoundingClientRect();
    if (kind === 1) canvas.setPointerCapture(e.pointerId);
    call("lab_tour_touch", tour, kind, e.clientX - box.left, e.clientY - box.top);
    wake();
  };
  canvas.addEventListener("pointermove", point(0));
  canvas.addEventListener("pointerdown", point(1));
  for (const end of ["pointerup", "pointercancel"]) canvas.addEventListener(end, point(2));
  canvas.addEventListener("keydown", e => {
    const way = { ArrowLeft: 2, ArrowRight: 3, ArrowUp: 4, ArrowDown: 5 }[e.key];
    if (!way) return;
    e.preventDefault();
    turn(way);
  });
  canvas.addEventListener("webglcontextlost", e => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => (startGl(), wake()));

  // Say where in the page the reader is.
  const links = new Map([...document.querySelectorAll("nav a")].map(a => [$(a.hash), a]));
  const mark = () => {
    let here;
    for (const section of links.keys()) if (section.getBoundingClientRect().top < innerHeight * 0.35) here = section;
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) here = [...links.keys()].at(-1);
    for (const [section, a] of links) {
      if (section === here && !a.hasAttribute("aria-current")) {
        a.setAttribute("aria-current", "true");
        const list = a.closest("nav");
        list.scrollLeft = a.offsetLeft - (list.clientWidth - a.offsetWidth) / 2;
      } else if (section !== here) a.removeAttribute("aria-current");
    }
  };
  addEventListener("scroll", mark, { passive: true });
  mark();
}

try {
  const response = await fetch("./lab/lab.wasm");
  if (!response.ok) throw new Error("lab.wasm: " + response.status);
  const bytes = await response.arrayBuffer();
  $("#size").textContent = `${(bytes.byteLength / 1e6).toFixed(1)} MB`;
  module = await WebAssembly.compile(bytes);
  wasm = new WebAssembly.Instance(module, { env }).exports;
  wasm.__wasm_call_ctors?.();
  tour = call("lab_tour", still ? 1 : 0);
  if (gl) startGl();
  else canvas.closest(".bowl").dataset.flat = true;
  listen();
} catch (error) {
  $("#broken").hidden = false;
  throw error;
}
