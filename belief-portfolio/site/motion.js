// What moves on the tutorial and the engine page. Figures arrive finished, from Blood, and this file only draws the way
// from the last one to the next. With reduced motion asked for, every figure is simply there.
export const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

const settle = t => 1 - (1 - t) ** 4;

/** Call `draw` with 0 to 1 over `ms`, until it says false. Returns a way to stop it. */
export function play(ms, draw, done) {
  let id;
  let from;
  const frame = now => {
    from ??= now;
    const t = Math.min(1, (now - from) / ms);
    if (draw(t) === false) return;
    if (t < 1) id = requestAnimationFrame(frame);
    else done?.();
  };
  id = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(id);
}

const numbers = /-?\d+(?:\.\d+)?/g;
const shape = words => words.replace(numbers, "#");

/** Every mark in a figure, by the row it is in, its kind and its place among its like. */
function marks(root) {
  const found = new Map();
  const seen = {};
  for (const e of root.querySelectorAll("svg path[d], [style]")) {
    const row = e.closest("tr, li")?.querySelector("th, span, h3")?.firstChild?.textContent ?? "";
    const name = [row, e.localName, e.getAttribute("class"), e.closest("svg")?.getAttribute("class")].join("|");
    seen[name] = (seen[name] ?? 0) + 1;
    found.set(name + seen[name], e);
  }
  return found;
}

const place = e => (e.localName === "path" ? "d" : "style");
const moving = new WeakMap();

/** Let `write` replace what is in `root`, then move each mark from where it was. What is believed after the data starts as what was believed before. */
export function morph(root, write, ms = 520) {
  if (still) return write();
  const was = new Map([...marks(root)].map(([name, e]) => [name, e.getAttribute(place(e))]));
  moving.get(root)?.();
  write();
  const moves = [];
  for (const [name, e] of marks(root)) {
    const to = e.getAttribute(place(e));
    const from = was.get(name) ?? (e.matches("path.is") ? e.parentNode.querySelector(".was")?.getAttribute("d") : undefined);
    if (!from || from === to || shape(from) !== shape(to)) continue;
    const [a, b] = [from, to].map(words => words.match(numbers).map(Number));
    const between = t => {
      let i = 0;
      return to.replace(numbers, () => String(Math.round((a[i] + (b[i++] - a[i - 1]) * t) * 100) / 100));
    };
    e.setAttribute(place(e), from);
    moves.push([e, between, to]);
  }
  if (!moves.length) return;
  moving.set(root, play(ms, t => {
    for (const [e, between, to] of moves) e.setAttribute(place(e), t === 1 ? to : between(settle(t)));
  }));
}

const rolling = new WeakMap();

/** Walk the ball along the path in each figure, leap by leap. */
export function roll(figures) {
  if (still) return;
  for (const figure of figures) {
    const svg = figure.querySelector("svg");
    const way = svg?.querySelector(".way");
    // A figure that is already on its way goes on.
    if (!way || rolling.get(figure) === svg) continue;
    rolling.set(figure, svg);
    const end = () => {
      ball.remove();
      // A newer figure may have set off in the same place.
      if (rolling.get(figure) !== svg) return;
      rolling.delete(figure);
      delete figure.dataset.rolling;
    };
    const stops = way.getAttribute("d").slice(1).split("L").map(p => p.split(" ").map(Number));
    const dots = [...svg.querySelectorAll(".small, .large")].map(e => {
      const own = e.getAttribute("d").split("M").slice(1);
      let from = 0;
      // The places in a path of dots come in the order the path visits them.
      return [e, own.map(p => {
        const at = stops.findIndex(([x, y], k) => k >= from && p === `${x.toFixed(1)} ${y.toFixed(1)}h0`);
        from = at + 1;
        return [at, "M" + p];
      })];
    });
    const ball = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    ball.setAttribute("r", 6);
    ball.setAttribute("class", "ball");
    svg.append(ball);
    figure.dataset.rolling = true;
    const last = stops.length - 1;
    play(Math.min(2600, 350 + 110 * last), t => {
      // A newer figure has taken its place.
      if (!svg.isConnected) {
        end();
        return false;
      }
      const k = Math.min(last, Math.floor(t * last));
      const [x0, y0] = stops[k];
      const [x1, y1] = stops[Math.min(last, k + 1)];
      const u = t * last - k;
      const [x, y] = [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u];
      way.setAttribute("d", `M${[...stops.slice(0, k + 1), [x, y]].map(p => p.join(" ")).join("L")}`);
      for (const [e, own] of dots) e.setAttribute("d", own.filter(([at]) => at <= k).map(([, d]) => d).join(""));
      ball.setAttribute("cx", x);
      ball.setAttribute("cy", y);
    }, end);
  }
}

/** Do `work` the first time `target` is well in view. */
export function once(target, work) {
  const near = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    near.disconnect();
    work();
  }, { threshold: 0.4 });
  near.observe(target);
}

/** Grains falling over the picture at the top of the tutorial. They stand for nothing. */
export function grains(canvas) {
  if (still) return;
  const pen = canvas.getContext("2d");
  const ink = getComputedStyle(canvas).color;
  const all = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random(), v: 0.05 + Math.random() * 0.12, r: Math.random() < 0.15 ? 3 : 2 }));
  let shown = false;
  let last;
  const frame = now => {
    if (!shown) return;
    const dt = Math.min(0.05, (now - (last ?? now)) / 1000);
    last = now;
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    pen.clearRect(0, 0, w, h);
    pen.fillStyle = ink;
    for (const g of all) {
      g.y += g.v * dt * 2;
      g.x -= g.v * dt * 0.9;
      // They come down out of the top right and settle on the swell.
      if (g.y > 0.72 || g.x < 0) Object.assign(g, { x: 0.35 + Math.random() * 0.75, y: -0.02 });
      pen.globalAlpha = Math.min(1, (0.72 - g.y) * 8);
      pen.fillRect(Math.round(g.x * w), Math.round(g.y * h), g.r, g.r);
    }
    requestAnimationFrame(frame);
  };
  new IntersectionObserver(([{ isIntersecting }]) => {
    if (isIntersecting === shown) return;
    shown = isIntersecting;
    last = undefined;
    if (shown) requestAnimationFrame(frame);
  }).observe(canvas);
}
