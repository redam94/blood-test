// Pictures that can be turned. Blood works out every triangle. This file hands them to WebGL, and passes on the
// pointer and the keys. Only a picture that can be seen is painted.
import { still } from "./motion.js";

/** The picture being painted right now: Blood answers a call for a frame by drawing. */
let current;
export const paint = (memory, ptr, len, background) => current?.(memory, ptr >>> 0, len >>> 0, background);

function start(gl) {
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

/**
 * Let a canvas show a picture. `frame(dt, w, h)` paints it and says whether it still moves, `touch(kind, x, y)` is told
 * of the pointer, and `turn(way)` of keys and buttons. Without WebGL the canvas's box says so.
 */
export function stage(canvas, { frame, touch, turn }) {
  const gl = canvas.getContext("webgl2", { antialias: true });
  if (!gl) {
    canvas.parentElement.dataset.flat = true;
    return { wake() {} };
  }
  start(gl);
  let inView = false;
  let queued = false;
  let last = 0;
  const draw = (memory, ptr, len, background) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor((background & 255) / 255, ((background >> 8) & 255) / 255, ((background >> 16) & 255) / 255, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(memory.buffer, ptr, len * 4), gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, len / 5);
  };
  const wake = () => {
    if (queued || !inView) return;
    queued = true;
    requestAnimationFrame(now => {
      queued = false;
      if (!inView) return;
      // The first frame after a rest must not jump.
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      const scale = Math.min(devicePixelRatio, 2);
      const [pw, ph] = [Math.round(w * scale), Math.round(h * scale)];
      if (canvas.width !== pw || canvas.height !== ph) [canvas.width, canvas.height] = [pw, ph];
      current = draw;
      const more = frame(dt, w, h);
      current = undefined;
      if (more) wake();
    });
  };
  const turned = way => {
    turn(way);
    wake();
  };
  new IntersectionObserver(([{ isIntersecting }]) => {
    inView = isIntersecting;
    last = performance.now();
    wake();
  }).observe(canvas);
  new ResizeObserver(wake).observe(canvas);
  const point = kind => e => {
    const box = canvas.getBoundingClientRect();
    if (kind === 1) canvas.setPointerCapture(e.pointerId);
    touch(kind, e.clientX - box.left, e.clientY - box.top);
    wake();
  };
  canvas.addEventListener("pointermove", point(0));
  canvas.addEventListener("pointerdown", point(1));
  for (const end of ["pointerup", "pointercancel"]) canvas.addEventListener(end, point(2));
  canvas.addEventListener("keydown", e => {
    const way = { ArrowLeft: 2, ArrowRight: 3, ArrowUp: 4, ArrowDown: 5 }[e.key];
    if (!way) return;
    e.preventDefault();
    turned(way);
  });
  canvas.addEventListener("webglcontextlost", e => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => {
    start(gl);
    wake();
  });
  return { wake, turn: turned };
}

/** One of Blood's scenes on a canvas. `call` calls Blood, and `handle` may change as scenes are made and dropped. */
export function scene(canvas, call, handle = 0n) {
  const it = { handle };
  const on = (name, ...args) => (it.handle ? call(name, it.handle, ...args) : undefined);
  const { wake, turn } = stage(canvas, {
    frame(dt, w, h) {
      it.before?.();
      return on("lab_scene_frame", dt, w, h);
    },
    touch: (...where) => on("lab_scene_touch", ...where),
    turn: way => on("lab_scene_turn", way),
  });
  it.wake = wake;
  it.set = (what, a = 0, b = 0) => {
    on("lab_scene_set", what, a, b);
    wake();
  };
  it.aim = (x, y) => {
    on("lab_scene_aim", x, y);
    wake();
  };
  /** Put another scene in its place. */
  it.show = next => {
    if (it.handle) call("lab_scene_free", it.handle);
    it.handle = next;
    wake();
  };
  for (const b of document.querySelectorAll(`[data-of="${canvas.id}"]`)) b.addEventListener("click", () => turn?.(Number(b.dataset.turn)));
  return it;
}

/** Put something where Blood says it goes, in pixels from the corner of its picture. */
export function place(el, value) {
  const [x, y] = value.split(" ");
  el.style.translate = `${x}px ${y}px`;
}

export { still };
