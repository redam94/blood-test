// The browser half of the page about the engine. The figures come from lab/lab.wasm, which is written in Blood.
// This file passes on what the reader does, holds the stopwatch, and lets the page breathe while the samplers race.
import { morph, once, roll, still } from "../motion.js";
import { paint, place, scene } from "../stage.js";

const $ = s => document.querySelector(s);
const decoder = new TextDecoder();
let wasm;
let inside;
let patches = [];
let dead = false;

const read = (ptr, len) => decoder.decode(new Uint8Array(wasm.memory.buffer, ptr >>> 0, len >>> 0));
const env = {
  lab_patch: (op, opLen, target, targetLen, value, valueLen) => patches.push([read(op, opLen), read(target, targetLen), read(value, valueLen)]),
  lab_drawn() {},
  lab_wants: () => 0,
  lab_moved() {},
  lab_draw: (ptr, len, background) => paint(wasm.memory, ptr, len, background),
};

/** Call into Blood, then write what it asked for. */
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
  for (const [op, target, value] of batch) {
    const el = $(target);
    if (op === "value") el.value = value;
    else if (op === "place") place(el, value);
    else if (op === "text") el.textContent = value;
    else if (op !== "html") el.setAttribute(op.slice(1), value);
    else if (target === "#timed") morph(el, () => (el.innerHTML = value));
    else el.innerHTML = value;
  }
  return result;
}

const breath = () => new Promise(requestAnimationFrame);

/* One thing at a time, so that the race doesn't slow the stopwatch. */
let line = Promise.resolve();
const queue = work => (line = line.then(work).catch(error => console.error(error)));

/** Time both ways of doing each sum, turn and turn about, and keep the best of five. */
async function time() {
  $("#time").disabled = true;
  $("#time-now").textContent = "Timing.";
  const spend = (i, engine, times) => {
    const start = performance.now();
    call("lab_inside_work", inside, i, engine, times);
    return performance.now() - start;
  };
  for (let i = 0; i < 3 && !dead; i++) {
    // Some clocks tick once a millisecond, so each batch has to last for many ticks.
    const times = [8, 8];
    const best = [Infinity, Infinity];
    for (const k of [0, 1]) while (spend(i, k, times[k]) < 40 && times[k] < 1e6) times[k] *= 2;
    for (let round = 0; round < 5; round++) {
      await breath();
      for (const k of [0, 1]) best[k] = Math.min(best[k], (spend(i, k, times[k]) * 1000) / times[k]);
    }
    call("lab_inside_took", inside, i, ...best);
  }
  $("#time-now").textContent = "Timed just now, on this device.";
  $("#time").disabled = false;
}

async function race() {
  $("#again").disabled = true;
  $("#race-now").textContent = "Running.";
  const start = performance.now();
  call("lab_inside_race", inside);
  let more = true;
  while (more && !dead) {
    await breath();
    const until = performance.now() + 12;
    while (more && performance.now() < until) more = call("lab_inside_tick", inside);
    if (!still || !more) call("lab_inside_board", inside);
  }
  $("#race-now").textContent = `Finished in ${((performance.now() - start) / 1000).toFixed(1)} seconds, on this device.`;
  $("#again").disabled = false;
}

const wait = ms => new Promise(done => setTimeout(done, ms));
const clear = (where, ...names) => document.querySelectorAll(where).forEach(e => names.forEach(name => e.removeAttribute(name)));

/** Light up a step, the line it came from and the steps it is made from. */
function point(row) {
  clear("#list-model [data-on], #steps-list [data-on], #steps-list [data-need]", "data-on", "data-need");
  if (!row) return;
  row.dataset.on = "";
  $(`#list-model [data-line="${row.dataset.line}"]`).dataset.on = "";
  for (const id of row.dataset.needs.split(" ").filter(Boolean)) $(`#steps-list [data-step="${id}"]`)?.setAttribute("data-need", "");
}

/* Each of these can be asked for again while it is still going, and only the newest carries on. */
const turns = {};
const begin = name => {
  const mine = (turns[name] = (turns[name] ?? 0) + 1);
  return () => turns[name] === mine;
};

/** Go down the list. Rows are only held back for someone who asked to see it done. */
async function readList(hide) {
  const mine = begin("read");
  const rows = [...document.querySelectorAll("#steps-list tr")];
  clear("#steps-list tr", "data-read");
  if (!still) {
    $("#steps-list").dataset.reading = hide ? "hide" : "";
    for (const row of rows) {
      row.dataset.read = "";
      point(row);
      await wait(420);
      if (!mine()) return;
    }
  }
  delete $("#steps-list").dataset.reading;
  point();
}

async function walk(hide) {
  const mine = begin("walk");
  const table = $("#slopes");
  const column = n => [...table.querySelectorAll(`td:nth-child(${n})`)];
  clear("#slopes td", "data-read", "data-on");
  if (!still) {
    table.dataset.walk = hide ? "hide" : "";
    for (const [cells, words] of [[column(3), "Forwards, from the top."], [column(4).reverse(), "Backwards, from the bottom."]]) {
      $("#walk-now").textContent = words;
      for (const cell of cells) {
        clear("#slopes [data-on]", "data-on");
        cell.dataset.read = cell.dataset.on = "";
        await wait(520);
        if (!mine()) return;
      }
    }
  }
  stand();
  $("#walk-now").textContent = "Two passes, and both slopes are known.";
}

/** Show the whole table at once. */
function stand() {
  begin("walk");
  delete $("#slopes").dataset.walk;
  clear("#slopes [data-on]", "data-on");
  $("#walk-now").textContent = "";
}

async function lanes() {
  const mine = begin("lanes");
  if (still) return;
  const [one, two] = [...document.querySelectorAll("#lanes p")].map(p => [...p.children]);
  for (const i of [...one, ...two]) i.dataset.wait = "";
  for (let k = 0; k < 8; k++) {
    await wait(380);
    if (!mine()) return;
    delete one[k].dataset.wait;
    for (const i of two.slice(2 * k, 2 * k + 2)) delete i.dataset.wait;
  }
}

/* The funnel and the two speeds, with depth. */
let valley;
let pair;

/** Lay the two paths over the funnel as they are now. */
function lay() {
  call("lab_inside_show", inside, valley.handle);
  valley.wake();
}

const funnel = () => {
  roll([$("#fixed-path"), $("#local-path")]);
  lay();
};
const dish = () => roll([$("#dish-path")]);
const twins = () => roll([$("#twin-bowl"), $("#twin-funnel")]);
const more = (figure, a = 0, b = 0) => call("lab_inside_more", inside, figure, a, b);

/** Measure both forms on more and more data. Each amount takes a moment, so the page breathes in between. */
async function forms() {
  $("#forms-now").textContent = "Measuring.";
  for (let first = 1; !dead; first = 0) {
    await breath();
    if (!more(1, first)) break;
  }
  $("#forms-now").textContent = "";
}

/** Let the two rates follow their slopes to the top. */
async function uphill() {
  const mine = begin("uphill");
  for (let k = 0; k < 2000 && !dead; k++) {
    if (!more(5)) return;
    if (!still || k % 20 === 19) await breath();
    if (!mine()) return;
  }
}

const starts = [0, 0];

/** Climb one of the two surfaces, a stop at a time. */
async function climb(target, play) {
  const mine = begin("climb");
  const last = more(7, target, starts[target]++) - 1;
  $("#stage").max = last;
  for (let n = play && !still ? 0 : last; n <= last; n++) {
    $("#stage").value = n;
    more(8, n);
    await wait(n === last - 1 ? 900 : 380);
    if (!mine()) return;
  }
}

/** The figures about the other shortcuts. */
function shortcuts() {
  const value = id => Number($(id).value);
  const learn = figure => more(figure, value("#seen"), value("#together"));
  const shares = () => {
    begin("uphill");
    more(4, value("#rate0"), value("#rate1"));
  };
  const guide = () => more(6, value("#rows"), value("#spread"));
  const on = (ids, kind, work) => ids.forEach(id => $(id).addEventListener(kind, work));
  on(["#together", "#seen"], "input", () => learn(2));
  on(["#redraw"], "click", () => learn(3));
  on(["#rate0", "#rate1"], "input", shares);
  on(["#uphill"], "click", uphill);
  on(["#level-rates"], "click", () => {
    $("#rate0").value = $("#rate1").value = 3;
    shares();
  });
  on(["#rows", "#spread"], "input", guide);
  on(["#stage"], "input", () => {
    begin("climb");
    more(8, value("#stage"));
  });
  document.querySelectorAll("[data-look]").forEach(b => b.addEventListener("click", () => climb(Number(b.dataset.look), true)));
  on(["#twin-again"], "click", () => {
    more(0, 1);
    twins();
  });
  more(0);
  learn(2);
  shares();
  guide();
  climb(0, false);
  once($("#twin-bowl"), twins);
  // Only if nobody has moved a rate yet.
  const untouched = turns.uphill;
  once($("#sum-picture"), () => turns.uphill === untouched && uphill());
  once($("#look-picture"), () => {
    starts[0] = 0;
    climb(0, true);
  });
}

/** Let the ring at the end of an arrow be dragged, or moved with the arrow keys. */
function hold(tip) {
  const arena = Number(tip.dataset.arena);
  const go = [funnel, dish, twins][arena];
  let held = false;
  tip.addEventListener("pointerdown", e => {
    held = true;
    tip.setPointerCapture(e.pointerId);
  });
  tip.addEventListener("pointermove", e => {
    if (!held) return;
    const box = tip.parentElement.getBoundingClientRect();
    call("lab_inside_aim", inside, arena, (e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
  });
  for (const end of ["pointerup", "pointercancel"]) tip.addEventListener(end, () => {
    if (held) go();
    held = false;
  });
  tip.addEventListener("keydown", e => {
    const way = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
    if (way) {
      e.preventDefault();
      call("lab_inside_nudge", inside, arena, ...way);
    }
  });
  // Enter and the space bar press a button. A drag ends in a click as well, and has already rolled.
  tip.addEventListener("click", e => e.detail === 0 && go());
}

/** Keep a linked section in view while the figures above it fill in, until the visitor takes over. */
function arrive() {
  const there = location.hash && document.getElementById(location.hash.slice(1));
  // The page starts without smooth scrolling. WebKit would begin to glide to the section before this runs, and end up
  // where the section used to be.
  const glide = () => (document.documentElement.style.scrollBehavior = "");
  if (!there) return glide();
  const watch = new ResizeObserver(() => there.scrollIntoView({ behavior: "instant" }));
  watch.observe(document.querySelector("main"));
  const done = () => {
    watch.disconnect();
    glide();
  };
  for (const taken of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(taken, done, { once: true, passive: true });
  setTimeout(done, 4000);
}

/** Two balls, one push. The ring is dragged over the ground itself. */
function speeds() {
  pair = scene($("#speeds"), call, call("lab_scene", 0, still ? 1 : 0));
  pair.set(0, Number($("#pace").value));
  $("#pace").addEventListener("input", e => pair.set(0, Number(e.target.value)));
  $("#shove").addEventListener("click", () => pair.set(1));
  const tip = $("#speeds-tip");
  let held = false;
  tip.addEventListener("pointerdown", e => {
    held = true;
    tip.setPointerCapture(e.pointerId);
  });
  tip.addEventListener("pointermove", e => {
    if (!held) return;
    const box = $("#speeds").getBoundingClientRect();
    pair.aim(e.clientX - box.left, e.clientY - box.top);
  });
  for (const end of ["pointerup", "pointercancel"]) tip.addEventListener(end, () => (held = false));
  tip.addEventListener("keydown", e => {
    const way = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
    if (!way) return;
    e.preventDefault();
    pair.set(2, ...way);
  });
}

function listen() {
  valley = scene($("#funnel"), call, call("lab_scene", 1, still ? 1 : 0));
  speeds();
  const list = $("#steps-list");
  const pointed = e => {
    if ("reading" in list.dataset) return;
    point(e.target.closest("#steps-list tr"));
  };
  list.addEventListener("pointerover", pointed);
  list.addEventListener("pointerleave", () => "reading" in list.dataset || point());
  $("#read").addEventListener("click", () => readList(true));
  $("#walk").addEventListener("click", () => walk(true));
  $("#both-ways").addEventListener("click", lanes);
  arrive();
  document.querySelectorAll(".tip[data-arena]").forEach(hold);
  $("#leap").addEventListener("input", e => call("lab_inside_dish", inside, Number(e.target.value)));
  $("#leap").addEventListener("change", dish);
  $("#push").addEventListener("click", () => {
    call("lab_inside_dish", inside, 0);
    dish();
  });
  once(list, () => readList(false));
  once($("#slopes"), () => walk(false));
  once($("#lanes"), lanes);
  once($("#dish-path"), dish);
  once($("#fixed-path"), funnel);
  const slopes = () => {
    stand();
    call("lab_inside_slopes", inside, Number($("#slope0").value), Number($("#slope1").value));
  };
  $("#slope0").addEventListener("input", slopes);
  $("#slope1").addEventListener("input", slopes);
  $("#stride").addEventListener("input", e => call("lab_inside_path", inside, Number(e.target.value)));
  $("#stride").addEventListener("change", funnel);
  $("#flick").addEventListener("click", () => {
    call("lab_inside_path", inside, 0);
    funnel();
  });
  $("#time").addEventListener("click", () => queue(time));
  $("#again").addEventListener("click", () => queue(race));
  // A browser may bring the sliders back where they were left.
  slopes();
  call("lab_inside_path", inside, Number($("#stride").value));
  call("lab_inside_dish", inside, Number($("#leap").value));
  lay();

  // Each runs by itself the first time it is seen.
  shortcuts();
  const jobs = new Map([[$("#timed"), time], [$("#racers"), race], [$("#forms"), forms]]);
  const near = new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      near.unobserve(target);
      queue(jobs.get(target));
    }
  });
  for (const target of jobs.keys()) near.observe(target);

  // Say where in the page the reader is.
  const links = new Map([...document.querySelectorAll(".page nav a")].map(a => [$(a.hash), a]));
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
  const response = await fetch("../lab/lab.wasm");
  if (!response.ok) throw new Error("lab.wasm: " + response.status);
  wasm = (await WebAssembly.instantiate(await response.arrayBuffer(), { env })).instance.exports;
  wasm.__wasm_call_ctors?.();
  inside = call("lab_inside");
  listen();
} catch (error) {
  $("#broken").hidden = false;
  throw error;
}
