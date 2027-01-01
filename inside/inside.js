// The browser half of the page about the engine. The figures come from lab/lab.wasm, which is written in Blood.
// This file passes on what the reader does, holds the stopwatch, and lets the page breathe while the samplers race.
const $ = s => document.querySelector(s);
const decoder = new TextDecoder();
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let wasm;
let inside;
let patches = [];
let dead = false;

const read = (ptr, len) => decoder.decode(new Uint8Array(wasm.memory.buffer, ptr >>> 0, len >>> 0));
const env = {
  lab_patch: (op, opLen, target, targetLen, value, valueLen) => patches.push([read(target, targetLen), read(value, valueLen)]),
  lab_drawn() {},
  lab_wants: () => 0,
  lab_moved() {},
  lab_draw() {},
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
  for (const [target, value] of batch) $(target).innerHTML = value;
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

function listen() {
  const slopes = () => call("lab_inside_slopes", inside, Number($("#slope0").value), Number($("#slope1").value));
  $("#slope0").addEventListener("input", slopes);
  $("#slope1").addEventListener("input", slopes);
  $("#stride").addEventListener("input", e => call("lab_inside_path", inside, Number(e.target.value)));
  $("#flick").addEventListener("click", () => call("lab_inside_path", inside, 0));
  $("#time").addEventListener("click", () => queue(time));
  $("#again").addEventListener("click", () => queue(race));
  // A browser may bring the sliders back where they were left.
  slopes();
  call("lab_inside_path", inside, Number($("#stride").value));

  // Each runs by itself the first time it is seen.
  const jobs = new Map([[$("#timed"), time], [$("#racers"), race]]);
  const near = new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      near.unobserve(target);
      queue(jobs.get(target));
    }
  });
  for (const target of jobs.keys()) near.observe(target);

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
