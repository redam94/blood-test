// Runs one chain at a time in its own copy of lab.wasm.
let wasm;
let result;
/** A fit that a budget is being planned from. */
let planner = 0n;
// When to speak next, and how long to wait between. Quick fits finish before the first word.
let next = 0;
let pace = 60;
// The arrays live in WebAssembly memory, so copy them out before Blood frees them.
const copy = (ptr, len) => new Float64Array(wasm.memory.buffer, ptr >>> 0, len >>> 0).slice();
const env = {
  lab_patch(op, n, model, m, changes, c) {
    const text = (ptr, len) => new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, ptr >>> 0, len >>> 0));
    if (text(op, n) === "stuck") postMessage({ stuck: text(model, m) });
    if (text(op, n) === "eased") postMessage({ eased: { model: text(model, m), changes: text(changes, c) } });
  },
  lab_drawn: (draws, n, checks, m, predictions, k, fits, l, lost, o, capped, gradients, records, r, reach) => {
    result = { arrays: [copy(draws, n), copy(checks, m), copy(predictions, k), copy(fits, l), copy(lost, o), copy(records, r)], capped, gradients, reach };
  },
  lab_wants() {
    const now = performance.now();
    if (now < next) return 0;
    next = now + pace;
    return 1;
  },
  lab_draw() {},
  lab_moved(rows, n, done, lost, o) {
    const news = copy(rows, n);
    const failed = copy(lost, o);
    postMessage({ news, done, failed }, [news.buffer, failed.buffer]);
  },
};

function put(bytes) {
  const ptr = wasm.blood_alloc(bytes.length || 1, 16) >>> 0;
  if (!ptr) throw new Error("out of memory");
  new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
  return [ptr, bytes.length];
}

onmessage = ({ data: { module, model, data, seed, warmup, draws, target, depth, ways, prior, pace: wait, ease, recover, budget } }) => {
  if (module) {
    wasm = new WebAssembly.Instance(module, { env }).exports;
    wasm.__wasm_call_ctors?.();
    return;
  }
  try {
    result = null;
    pace = wait;
    next = performance.now() + 250;
    const m = put(model);
    const d = put(data);
    if (ease) return wasm.lab_ease(...m, ...d);
    if (budget) {
      // The same fit can be planned again without being made again.
      if (budget.names) {
        const n = put(budget.names);
        planner = wasm.lab_budget_open(...m, ...d, ...n, seed, warmup, draws, target, depth, ways);
      }
      if (planner) wasm.lab_budget_best(planner, budget.size, budget.reach);
      return;
    }
    if (recover) {
      wasm.lab_recover(...m, ...d, seed, warmup, draws, target, depth, ways, recover);
      return postMessage({ over: true });
    }
    wasm.lab_fit(...m, ...d, seed, warmup, draws, target, depth, prior ? 1 : 0, ways);
    wasm.blood_free(...m);
    wasm.blood_free(...d);
    postMessage({ result }, result ? result.arrays.map(a => a.buffer) : []);
  } catch (error) {
    console.error(error);
    postMessage({ crashed: true });
  }
};
