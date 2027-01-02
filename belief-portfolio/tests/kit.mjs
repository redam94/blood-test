// What the browser tests share: a server for dist/, the browsers, and the things a visitor does.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, firefox, webkit } from "playwright-core";

const dist = process.env.DIST ?? fileURLToPath(new URL("../dist", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp" };

export async function serve() {
  const server = createServer(async (request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname));
    const file = join(dist, path.endsWith("/") ? path + "index.html" : path);
    try {
      const body = await readFile(file);
      response.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}

export const engines = { chrome: () => chromium.launch({ channel: "chrome" }), firefox: () => firefox.launch(), webkit: () => webkit.launch() };

/** The lab in a browser of its own, with nothing saved. Any error on the page fails the test that made it. */
export async function open(browser, url, { width = 1280, height = 900, before, path = "lab/" } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", e => page.errors.push(e.message));
  // Keep a note of everything the workers are sent.
  await context.addInitScript(() => {
    window.sent = [];
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...rest) {
      if (message.data) window.sent.push({ what: message.ease ? "ease" : message.prior ? "prior" : "fit", data: new TextDecoder().decode(message.data), model: new TextDecoder().decode(message.model) });
      return post.call(this, message, ...rest);
    };
  });
  // Read words as they are written, and not in the capitals they are set in.
  await context.addInitScript(() => addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style");
    style.textContent = "* { text-transform: none !important; }";
    document.head.append(style);
  }));
  if (before) await context.addInitScript(before);
  await page.goto(url + path);
  // Letters change width when the typeface arrives, so nothing is measured before it has.
  await page.evaluate(() => Promise.all([...document.fonts].map(f => f.load())));
  if (path === "lab/") await ready(page);
  return page;
}

export const ready = page => page.waitForFunction(() => document.querySelector("#rail button") && document.querySelector("#shelf, #examples, [data-act=example]"));
export const text = (page, where) => page.locator(where).innerText().then(t => t.replace(/\s+/g, " ").trim());
/** Press something that may be scrolled away or behind a tab. */
export const press = (page, where) => page.locator(where).first().dispatchEvent("click");
export const example = async (page, n) => {
  await press(page, ".plain-link");
  await press(page, `#example${n}`);
};
export const step = (page, n) => press(page, `#step${n}`);
export const model = page => page.locator("#model").inputValue();
/** Replace the model by typing, as a visitor would, and wait until it has been read. */
export async function write(page, words) {
  await step(page, 1);
  await press(page, "#side0");
  await page.locator("#model").fill(words);
  await page.waitForTimeout(450);
}
export const idle = page => page.waitForFunction(() => document.querySelector("#stop").hidden, null, { timeout: 60_000 });
export async function fit(page) {
  await press(page, "#fit");
  await idle(page);
}
export const rail = (page, n) => text(page, `#step${n}`);
export async function set(page, settings) {
  await step(page, 3);
  for (const [n, value] of Object.entries(settings)) {
    const box = page.locator(`#set${n}`);
    if (await box.evaluate(e => e.localName === "select")) await box.selectOption(String(value));
    else {
      await box.fill(String(value));
      await box.dispatchEvent("change");
    }
  }
}
/** A fit that would take many seconds, seen running. */
export async function long(page) {
  await set(page, { 1: 5000, 2: 20000 });
  await press(page, "#fit");
  await page.waitForFunction(() => !document.querySelector("#stop").hidden);
}
export async function drop(page, name, content) {
  await page.evaluate(
    ([name, content]) => {
      const data = new DataTransfer();
      data.items.add(new File([content], name));
      document.body.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data }));
    },
    [name, content],
  );
  await page.waitForFunction(name => document.querySelector("#title").textContent.includes(name), name);
}
export async function clean(page) {
  await step(page, 0);
  await press(page, "#clean-tab");
}
/** Add a source, which opens it. */
export async function beside(page, name, content) {
  const before = await page.locator("#sources-list").innerHTML();
  await page.locator("#other").setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(content) });
  await page.waitForFunction(was => document.querySelector("#sources-list").innerHTML !== was, before);
}
export const source = (page, n) => press(page, `#source${n}`);
export async function add(page, words) {
  await page.locator("#step").fill(words);
  await press(page, "#add");
}
export const steps = page => page.locator("#recipe li code").allInnerTexts();
export const download = async (page, where) => {
  const [file] = await Promise.all([page.waitForEvent("download"), press(page, where)]);
  return readFile(await file.path(), "utf8");
};
/** Wait until lesson `n` of the tutorial shows the fit of what its editor says. */
export async function taught(page, n) {
  await page.waitForTimeout(450);
  await page.waitForFunction(n => document.querySelector(`#out${n} table`) && !document.querySelector(`#out${n}`).dataset.stale, n, { timeout: 30_000 });
}

/** Every piece of text on show that is hard to read against what is painted under it. */
export const faint = page => page.evaluate(() => {
  const parse = c => {
    const v = (c.match(/[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
    if (c.startsWith("color(srgb")) return [...v.slice(0, 3).map(x => x * 255), v[3] ?? 1];
    return [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0, v[3] ?? (v.length ? 1 : 0)];
  };
  const over = (top, under) => under.map((u, i) => top[i] * top[3] + u * (1 - top[3]));
  const light = rgb => rgb.reduce((sum, x, i) => sum + [0.2126, 0.7152, 0.0722][i] * ((x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4), 0);
  const painted = e => {
    const s = getComputedStyle(e);
    if (e.matches("mark")) return parse(getComputedStyle(e, "::before").backgroundColor);
    if (!(e instanceof SVGElement) || e.localName === "svg") return parse(s.backgroundColor);
    if (!/^(rect|path|circle)$/.test(e.localName) || s.fill === "none") return [0, 0, 0, 0];
    const c = parse(s.fill);
    return [...c.slice(0, 3), c[3] * s.fillOpacity];
  };
  const bad = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const e = walk.currentNode.parentElement;
    if (!walk.currentNode.data.trim() || e.closest("script, style, option, textarea, .sr, [disabled], [data-stale=true]") || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const range = document.createRange();
    range.selectNodeContents(walk.currentNode);
    const box = range.getClientRects()[0];
    if (!box || box.width < 2) continue;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
    const stack = document.elementsFromPoint(x, y);
    const at = stack.findIndex(s => s.contains(e));
    // A bar that stays in place is over it, or it is scrolled out of its box.
    const above = stack.slice(0, Math.max(at, 0)).filter(s => !e.contains(s) && painted(s)[3] > 0.9);
    if (at < 0 || above.some(s => ["sticky", "fixed"].includes(getComputedStyle(s).position) || s.closest(".top, nav") !== e.closest(".top, nav"))) continue;
    const layers = [...stack];
    for (let p = e; p; p = p.parentElement) if (!layers.includes(p)) layers.push(p);
    let under = [10, 10, 10];
    for (const s of layers.reverse()) under = over(painted(s), under);
    const s = getComputedStyle(e);
    const ink = parse(e instanceof SVGElement ? s.fill : s.color);
    const [a, b] = [light(over(ink, under)), light(under)].sort((p, q) => q - p);
    const ratio = (a + 0.05) / (b + 0.05);
    if (ratio < 4.5) bad.push(`${ratio.toFixed(2)} "${walk.currentNode.data.trim().slice(0, 40)}" ${e.localName}.${e.getAttribute("class") ?? ""} ${ink} on ${under.map(Math.round)}`);
  }
  return [...new Set(bad)];
});
