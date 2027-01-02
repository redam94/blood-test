// What the lab's two JavaScript files do, in every browser that is installed here.
// BROWSERS=chrome,webkit picks some. A browser that can't start is reported as skipped.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { add, beside, clean, download, drop, engines, example, fit, idle, long, model, open, press, rail, ready, serve, set, source, step, steps, taught, text, write, faint } from "./kit.mjs";

const site = await serve();
after(() => site.close());

const LINE = "x,y\n" + Array.from({ length: 60 }, (_, i) => `${i / 10},${(i / 5 + Math.sin(i * 7)).toFixed(3)}`).join("\n") + "\n";
const SHOPS = "store,sales,temp\nN,10,20\nn,12,-999\nS,30,21\nS,31,19\nS,31,19\n";
const estimates = {};

for (const name of (process.env.BROWSERS ?? "chrome,firefox,webkit").split(",")) {
  const browser = await engines[name]().catch(error => error);
  const missing = browser instanceof Error && `${name} can't start: ${browser.message.split("\n")[0]}`;

  describe(name, { skip: missing }, () => {
    after(() => browser.close());

    /** One test, on a page of its own. */
    const it = (what, options, use = options) =>
      test(what, { timeout: 60_000 }, async () => {
        const page = await open(browser, site.url, use === options ? {} : options);
        try {
          await use(page);
          assert.deepEqual(page.errors, []);
        } finally {
          await page.context().close();
        }
      });

    describe("questions after a fit", () => {
      const settled = page => page.waitForFunction(() => document.querySelector("#money [aria-busy]")?.getAttribute("aria-busy") === "false", null, { timeout: 50_000 });

      it("plans the spend, and plans again when a limit changes", async page => {
        await example(page, 3);
        await fit(page);
        await step(page, 5);
        await press(page, "#tab7");
        // Only what carries over is chosen to start with.
        assert.ok(await page.locator("#plan-spend").isDisabled());
        await press(page, "#money [data-act=channel]:text-is('search')");
        await press(page, "#plan-spend");
        await settled(page);
        const row = async n => (await page.locator("#money tbody tr").nth(n).locator("td").allInnerTexts()).map(t => Number(t.replace("−", "-").replace(/[%+,]/g, "")));
        const [tv, search] = [await row(0), await row(1)];
        // The same money, and the next bit of it does as much good in either.
        assert.ok(Math.abs(tv[0] + search[0] - tv[1] - search[1]) < 0.3, `${tv} ${search}`);
        assert.ok(Math.abs(tv[4] - search[4]) < 0.03);
        assert.equal(await page.locator("#money .money svg").count(), 2);
        await page.selectOption("#purse", "4");
        await page.waitForFunction(() => /20% more/.test(document.querySelector("#money strong")?.textContent));
        const more = await row(0);
        const most = await row(1);
        assert.ok(Math.abs(1.2 * (tv[0] + search[0]) - more[1] - most[1]) < 1.1);
        // Choices made faster than plans arrive: the last ones count.
        await page.evaluate(() => { for (const [id, value] of [["#purse", "3"], ["#purse", "0"], ["#reach", "0"]]) { const box = document.querySelector(id); box.value = value; box.dispatchEvent(new Event("change", { bubbles: true })); } });
        await settled(page);
        assert.match(await page.locator("#money strong").textContent(), /20% less/);
        const less = [await row(0), await row(1)];
        assert.ok(Math.abs(0.8 * (tv[0] + search[0]) - less[0][1] - less[1][1]) < 1.1);
        for (const r of less) assert.ok(Math.abs(r[2]) <= 25);
        // A single channel leaves nothing to split.
        await press(page, "#money [data-act=channel]");
        assert.ok(await page.locator("#plan-spend").isDisabled());
        // Another fit needs another plan.
        await fit(page);
        await step(page, 5);
        await press(page, "#tab7");
        assert.equal(await page.locator("#money table").count(), 0);
      });

      it("plans for the total chosen last, even while the first plan is on its way", async page => {
        await example(page, 3);
        await fit(page);
        await step(page, 5);
        await press(page, "#tab7");
        await press(page, "#money [data-act=channel]:text-is('search')");
        await press(page, "#plan-spend");
        await page.selectOption("#purse", "4");
        await settled(page);
        assert.match(await page.locator("#money strong").textContent(), /20% more/);
        const cells = (await page.locator("#money tbody td").allInnerTexts()).map(t => parseFloat(t));
        assert.ok(Math.abs(1.2 * (cells[0] + cells[5]) - cells[1] - cells[6]) < 1.1, String(cells));
        // A change of channels takes the plan away.
        await press(page, "#money [data-act=channel]:text-is('search')");
        assert.equal(await page.locator("#money table").count(), 0);
      });

      it("has no spending plan where there is nothing to spend", async page => {
        await example(page, 1);
        await fit(page);
        await step(page, 5);
        assert.equal(await page.locator("#tab7").count(), 0);
        assert.ok(await page.locator("#tab0").count());
      });

      it("tests whether a model finds the truth, and can be stopped", async page => {
        await example(page, 1);
        await fit(page);
        await press(page, "[data-act=recover]");
        await page.waitForFunction(() => /[1-9]\d* of 100 rounds/.test(document.querySelector("#recovery").textContent), null, { timeout: 50_000 });
        await press(page, "#stop");
        await idle(page);
        await page.waitForFunction(() => !document.querySelector("#recovery-now"));
        // The fit is still there.
        assert.match(await rail(page, 3), /none diverged/);
        await press(page, "[data-act=recover]");
        await page.waitForFunction(() => document.querySelector("#recovery table") && !document.querySelector("#recovery-now"), null, { timeout: 55_000 });
      });

      it("weighs two models in a blend", async page => {
        await example(page, 1);
        await fit(page);
        await write(page, (await model(page)).replace(/slope \* x|b \* x|slope\*x/, "0 * x"));
        await fit(page);
        await page.waitForFunction(() => /Share of a blend/.test(document.querySelector("#result").textContent));
      });

      it("samples with MAMS when asked, and says so", async page => {
        await example(page, 0);
        await step(page, 3);
        await page.selectOption("#set8", "2");
        await fit(page);
        assert.match(await page.locator("#result").innerText(), /MAMS/);
      });

      it("puts the method first, and hides what it ignores", async page => {
        await example(page, 0);
        await step(page, 3);
        assert.equal(await page.locator("#settings li").first().locator("label").innerText(), "Method");
        assert.equal(await page.locator("#set6").count(), 1);
        await page.locator("#set8").focus();
        await page.selectOption("#set8", "2");
        assert.equal(await page.locator("#set6").count(), 0);
        assert.equal(await page.evaluate(() => document.activeElement.id), "set8");
        await page.selectOption("#set8", "0");
        assert.equal(await page.locator("#set6").count(), 1);
      });

      it("keeps the way a fit is drawn through the next fit", async page => {
        await example(page, 1);
        await fit(page);
        await step(page, 4);
        assert.equal(await text(page, "#fitted .views [aria-pressed=true]"), "Along x");
        assert.ok(!(await page.locator("#fitted .reading").evaluate(d => d.open)));
        await page.locator("#way2").focus();
        await page.keyboard.press("Enter");
        assert.equal(await page.evaluate(() => document.activeElement.id), "way2");
        assert.equal(await text(page, "#fitted .views [aria-pressed=true]"), "All rows together");
        await fit(page);
        await step(page, 4);
        assert.equal(await text(page, "#fitted .views [aria-pressed=true]"), "All rows together");
        // Asking for a column asks for a chart along it.
        await page.selectOption("#fit-x", { label: "x" });
        assert.equal(await text(page, "#fitted .views [aria-pressed=true]"), "Along x");
      });

      it("draws a chart for each patient, and one again when asked", async page => {
        await example(page, 24);
        await fit(page);
        await step(page, 4);
        assert.equal(await page.locator("#fitted .split figure").count(), 12);
        await page.selectOption("#fit-by", { index: 0 });
        assert.equal(await page.locator("#fitted .split").count(), 0);
        assert.equal(await page.locator("#fitted figure").count(), 1);
        await page.selectOption("#fit-x", { label: "dose" });
        await fit(page);
        await step(page, 4);
        assert.equal(await page.locator("#fitted .split").count(), 0, "a new fit keeps the chosen chart");
        assert.equal(await page.locator("#fit-x option:checked").innerText(), "dose");
        await page.setViewportSize({ width: 390, height: 844 });
        await page.selectOption("#fit-by", { label: "subject" });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      });

      for (const n of [18, 19, 20, 21, 22, 24, 26, ...(name === "firefox" ? [] : [23, 25])])
        it(`fits the newer example ${n}`, async page => {
          await example(page, n);
          await fit(page);
          assert.match(await rail(page, 3), /diverged/);
          assert.match(await rail(page, 5), /Ready to read/);
        });
    });

    describe("fitting", () => {
      it("fits an example, and says how it went", async page => {
        await example(page, 0);
        await fit(page);
        assert.match(await rail(page, 3), /none diverged/);
        // The check comes before the numbers.
        const open = () => page.locator("#rail [aria-current]").getAttribute("id");
        assert.equal(await open(), "step4");
        assert.match(await rail(page, 5), /Ready to read/);
        await press(page, "#guide .next");
        assert.equal(await open(), "step5");
        const draws = await download(page, "[data-act=save][data-n='1'], #result button:text-is('every draw')");
        const lines = draws.trim().split("\n");
        assert.equal(lines.length, 4001);
        assert.match(lines[0], /diverged/);
        // The arithmetic is all in WebAssembly, so every browser must get the same draws.
        estimates[name] = draws;
        for (const other of Object.keys(estimates)) assert.ok(estimates[other] === draws, `${name} and ${other} drew different numbers`);
      });

      it("shows the chains during a long fit, and stops when asked", async page => {
        await example(page, 3);
        await long(page);
        await page.waitForSelector("#result svg, #result canvas");
        assert.match(await rail(page, 3), /Sampling/);
        await page.locator("#stop").focus();
        await press(page, "#stop");
        assert.ok(await page.locator("#fit").isVisible());
        assert.doesNotMatch(await rail(page, 3), /Sampling/);
        // The button that takes its place has the keyboard.
        assert.equal(await page.evaluate(() => document.activeElement.id), "fit");
        await set(page, { 1: 500, 2: 1000 });
        await fit(page);
        assert.match(await rail(page, 3), /none diverged/);
      });

      it("stops a fit when the model is edited", async page => {
        await example(page, 3);
        await long(page);
        await write(page, (await model(page)) + "\n# more");
        assert.ok(await page.locator("#stop").isHidden());
        assert.doesNotMatch(await rail(page, 3), /Sampling/);
      });

      it("keeps a fit running when a menu leaves the model alone", async page => {
        await example(page, 3);
        await long(page);
        await step(page, 1);
        await press(page, "#side4");
        await page.locator("#build select[data-act=sure]").selectOption("2");
        assert.ok(await page.locator("#stop").isVisible());
        await press(page, "#stop");
      });

      it("stops a fit when the form writes another model", async page => {
        await drop(page, "line.csv", LINE);
        await long(page);
        await step(page, 1);
        await press(page, "#side4");
        const was = await model(page);
        await page.locator("#build select[data-act=sure]").selectOption("2");
        assert.notEqual(await model(page), was);
        assert.ok(await page.locator("#stop").isHidden());
        assert.doesNotMatch(await rail(page, 3), /Sampling/);
      });

      it("keeps a finished fit when the text comes back to what it was", async page => {
        await example(page, 0);
        await fit(page);
        const was = await model(page);
        await step(page, 1);
        await page.locator("#model").fill(was + " ");
        await page.locator("#model").fill(was);
        await page.waitForTimeout(450);
        await step(page, 5);
        await press(page, "#tab1");
        assert.match(await text(page, "#detail"), /mu/);
      });

      it("marks a finished fit out of date after an edit", async page => {
        await example(page, 0);
        await fit(page);
        await write(page, (await model(page)).replace("normal(0, 5)", "normal(0, 6)"));
        assert.match(await rail(page, 3), /Out of date/);
        await step(page, 5);
        assert.equal(await page.locator("#result").evaluate(e => e.inert), true);
      });

      it("draws from the priors without a fit", async page => {
        await example(page, 0);
        await step(page, 2);
        await press(page, "button[data-act=priors]");
        await idle(page);
        assert.deepEqual(await page.evaluate(() => sent.map(s => s.what)), ["prior"]);
        assert.ok(await page.locator("#result svg").count());
      });

      it("finds an easier form, and fits that", async page => {
        const values = "g,y\n" + Array.from({ length: 10 }, (_, i) => `g${i},${[2, -1, 3, 0, 1, 4, -2, 2, 1, 0][i]}`).join("\n") + "\n";
        await drop(page, "groups.csv", values);
        await write(page, "mu ~ normal(0, 5)\ntau ~ half_cauchy(1)\ntheta[g] ~ normal(mu, tau)\ny ~ normal(theta[g], 4)");
        await page.evaluate(() => {
          const button = document.createElement("button");
          button.dataset.act = "ease";
          document.body.append(button);
          button.click();
        });
        await page.waitForFunction(() => sent.some(s => s.what === "fit"), null, { timeout: 60_000 });
        await idle(page);
        assert.match(await model(page), /noncentered/);
      });

      /** The chains hand in their results last to first. */
      const backwards = () => {
        const { get, set } = Object.getOwnPropertyDescriptor(Worker.prototype, "onmessage");
        const seen = [];
        Object.defineProperty(Worker.prototype, "onmessage", {
          get,
          set(answer) {
            if (!seen.includes(this)) seen.push(this);
            const wait = 900 - 200 * seen.indexOf(this);
            set.call(this, e => (e.data.result ? setTimeout(() => answer.call(this, e), wait) : answer.call(this, e)));
          },
        });
      };
      it("numbers the chains the same, whichever finishes first", { before: backwards }, async page => {
        await example(page, 0);
        await fit(page);
        await step(page, 5);
        assert.ok((await download(page, "[data-act=save][data-n='1'], #result button:text-is('every draw')")) === estimates[name]);
      });

      it("says so when a chain crashes, and can go on", { before: () => {} }, async page => {
        await page.route("**/worker.js", route => route.fulfill({ contentType: "text/javascript", body: "onmessage = ({ data }) => data.module || postMessage({ crashed: true });" }));
        await page.reload();
        await ready(page);
        await example(page, 0);
        await fit(page);
        assert.doesNotMatch(await rail(page, 3), /Sampling|none diverged/);
        assert.ok(await page.locator("#fit").isVisible());
      });

      it("fits an example that brings a table and settings of its own", async page => {
        await example(page, 12);
        await page.waitForTimeout(300);
        assert.equal(await page.locator("#set3").inputValue(), "0.98");
        await step(page, 3);
        // A short run, because Firefox is slow under a test driver.
        for (const [which, value] of [["#set0", "2"], ["#set1", "200"], ["#set2", "200"]]) {
          await page.locator(which).fill(value);
          await page.locator(which).dispatchEvent("change");
        }
        await fit(page);
        assert.match(await text(page, "#verdicts"), /tests.lift: looks like the model's/);
        // Changed, saved and opened again, it still has its table.
        await write(page, (await model(page)) + "tv_share = tv_gain / (tv_gain + search_gain)\n");
        assert.equal(await text(page, "#problems"), "");
        await page.reload();
        await ready(page);
        await press(page, "[data-act=reopen]");
        await page.waitForTimeout(450);
        assert.match(await text(page, "#status"), /tests is read at its own length, 3 rows/);
      });
    });

    describe("writing a model", () => {
      it("fixes a mistake in a statement over several lines, and undoes it", async page => {
        await example(page, 3);
        const right = await model(page);
        const wrong = right.replace(/^sales ~/m, "sale ~");
        await step(page, 1);
        await press(page, "#side0");
        await page.locator("#model").evaluate(box => {
          const at = box.value.indexOf("\nsales ~") + 6;
          box.focus();
          box.setSelectionRange(at, at);
        });
        await page.locator("#model").press("Backspace");
        await page.waitForTimeout(450);
        assert.equal(await model(page), wrong);
        await page.locator("#problems [data-act=fix]").first().click();
        await page.waitForFunction(right => document.querySelector("#model").value === right, right);
        await page.locator("#model").press("ControlOrMeta+z");
        // This WebKit merges undo steps at random, on a bare page too, and then takes the typing back with the fix.
        const undone = await model(page);
        assert.ok(undone === wrong || (name === "webkit" && undone === right), undone);
      });

      it("finishes a word with Tab", async page => {
        await example(page, 0);
        await step(page, 1);
        await press(page, "#side0");
        await page.locator("#model").fill("");
        await page.locator("#model").pressSequentially("m ~ norm");
        await page.waitForSelector("#words li");
        await page.locator("#model").press("Tab");
        assert.match(await model(page), /^m ~ normal/);
        assert.equal(await page.evaluate(() => document.activeElement.id), "model");
      });

      it("puts the caret on the line of a mistake", async page => {
        await example(page, 0);
        await write(page, "# é ☕\nm ~ normal(0, 1)\neffect ~ nrmal(m, 1)");
        await press(page, "#problems [data-act=line]");
        await page.waitForFunction(() => document.activeElement.id === "model");
        assert.equal(await page.locator("#model").evaluate(e => e.value.slice(e.selectionStart, e.selectionEnd)), "effect ~ nrmal(m, 1)");
      });
    });

    describe("kept fits", () => {
      /** Two fits of the same rows: the first one named, the second with another model. */
      const two = async page => {
        await drop(page, "line.csv", LINE);
        await write(page, "a ~ normal(0, 5)\ns ~ half_normal(2)\ny ~ normal(a, s)");
        await fit(page);
        const name = page.locator("#fits input").first();
        await name.fill("No slope");
        await name.dispatchEvent("change");
        await write(page, "a ~ normal(0, 5)\nb ~ normal(0, 5)\ns ~ half_normal(2)\ny ~ normal(a + b * x, s)");
        await fit(page);
      };

      it("keeps a named fit over a reload, compares it and opens it", async page => {
        await two(page);
        await page.reload();
        await ready(page);
        await press(page, "#reopen button");
        assert.equal(await page.locator("#fits li").count(), 1);
        assert.equal(await page.locator("#fits input").inputValue(), "No slope");
        await fit(page);
        await step(page, 4);
        assert.match(await text(page, "#unseen"), /No slope/);
        assert.match(await text(page, "#unseen"), /clearly better/);
        await press(page, "#fits li:last-child [data-act=fit-look]");
        assert.match(await text(page, "#set-against"), /Only then y ~ normal\(a, s\)/);
        await press(page, "#fits li:last-child [data-act=fit-open]");
        await page.waitForFunction(() => document.querySelector("#model").value.endsWith("y ~ normal(a, s)"));
        assert.equal(await page.locator("#rail [aria-current]").getAttribute("id"), "step1");
      });

      it("gives the model back when opening a fit is undone", async page => {
        await two(page);
        const was = await model(page);
        await press(page, "#fits li:last-child [data-act=fit-open]");
        await page.waitForFunction(was => document.querySelector("#model").value !== was, was);
        await page.locator("#model").press("ControlOrMeta+z");
        // Under Playwright, WebKit takes back several edits at once, on a blank page too.
        if (name === "webkit") assert.doesNotMatch(await model(page), /y ~ normal\(a, s\)$/);
        else assert.equal(await model(page), was);
      });

      it("saves the work without the fit when the browser has no room for both", async page => {
        await page.evaluate(() => {
          const put = Storage.prototype.setItem;
          Storage.prototype.setItem = function (key, value) {
            if (JSON.parse(value).some(p => p.fits)) throw new DOMException("full", "QuotaExceededError");
            return put.call(this, key, value);
          };
        });
        await two(page);
        assert.ok(await page.locator("#fits-full").isVisible());
        assert.ok(await page.locator("#unkept").isHidden());
        const was = await model(page);
        await page.reload();
        await ready(page);
        await press(page, "#reopen button");
        assert.equal(await model(page), was);
        assert.equal(await page.locator("#fits li").count(), 0);
      });

      it("makes an example the visitor's own when its fit is named", async page => {
        await example(page, 0);
        await fit(page);
        const name = page.locator("#fits input").first();
        await name.fill("First try");
        await name.dispatchEvent("change");
        await page.reload();
        await ready(page);
        await press(page, "#reopen button");
        assert.equal(await page.locator("#fits input").inputValue(), "First try");
        // An example opened next has none of it.
        await example(page, 1);
        assert.equal(await page.locator("#fits li").count(), 0);
      });
    });

    describe("saved work", () => {
      it("keeps what was typed just before a reload", async page => {
        await example(page, 1);
        await step(page, 1);
        await press(page, "#side0");
        await page.locator("#model").press("ControlOrMeta+Home");
        await page.locator("#model").pressSequentially("# mine");
        await page.reload();
        await ready(page);
        assert.match(await model(page), /# mine/);
      });

      it("doesn't save an example that was only looked at", async page => {
        await example(page, 1);
        await fit(page);
        await step(page, 1);
        await press(page, "#side0");
        const was = await model(page);
        await page.locator("#model").fill(was);
        await page.waitForTimeout(450);
        assert.equal(await page.evaluate(() => localStorage.getItem("model-lab")), null);
      });

      it("keeps two pieces apart, steps and settings too", async page => {
        await drop(page, "shops.csv", SHOPS);
        await clean(page);
        await add(page, "tidy store");
        await set(page, { 5: 7 });
        await drop(page, "line.csv", LINE);
        await clean(page);
        assert.deepEqual(await steps(page), []);
        await press(page, ".plain-link");
        await press(page, "#reopen button:text-is('shops.csv')");
        await clean(page);
        assert.deepEqual(await steps(page), ["tidy store"]);
        assert.equal(await page.locator("#set5").inputValue(), "7");
        assert.equal(await page.locator("#data").inputValue(), SHOPS);
      });

      it("keeps the last six", async page => {
        for (let i = 0; i < 7; i++) await drop(page, `file${i}.csv`, LINE);
        const names = await page.locator("#reopen button").allTextContents();
        assert.deepEqual(names, [6, 5, 4, 3, 2, 1].map(i => `file${i}.csv`));
      });

      it("deletes one", async page => {
        await drop(page, "a.csv", LINE);
        await drop(page, "b.csv", LINE);
        await press(page, "[data-act=forget]");
        assert.deepEqual(await page.locator("#reopen button").allTextContents(), ["a.csv"]);
      });

      it("says when there is no room, and keeps what was there", async page => {
        await drop(page, "a.csv", LINE);
        await page.evaluate(() => {
          Storage.prototype.setItem = () => {
            throw new DOMException("full", "QuotaExceededError");
          };
        });
        await drop(page, "b.csv", LINE);
        assert.ok(await page.locator("#unkept").isVisible());
        assert.match(await page.evaluate(() => localStorage.getItem("model-lab")), /a\.csv/);
      });

      const old = { model: "m ~ normal(0, 5)\ny ~ normal(m, 1)", data: "y\n1\n2\n" };
      for (const [form, saved] of [["a single piece", old], ["pieces without steps", [{ id: 5, name: "old", ...old }]]])
        it(`opens work from an older version: ${form}`, async page => {
          await page.evaluate(saved => localStorage.setItem("model-lab", JSON.stringify(saved)), saved);
          await page.reload();
          await ready(page);
          assert.equal(await model(page), old.model);
          await fit(page);
          assert.match(await rail(page, 3), /none diverged/);
        });
    });

    describe("data", () => {
      it("opens a file from the button", async page => {
        await page.locator("#file").setInputFiles({ name: "line.csv", mimeType: "text/csv", buffer: Buffer.from(LINE) });
        await page.waitForFunction(() => document.querySelector("#title").textContent.includes("line.csv"));
        assert.match(await rail(page, 0), /60 rows, 2 columns/);
      });

      it("refuses a file that is too large", async page => {
        await page.evaluate(() => {
          const data = new DataTransfer();
          data.items.add(new File([new Uint8Array(20_000_001)], "big.csv"));
          document.body.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data }));
        });
        await page.waitForFunction(() => document.querySelector("#status").textContent.includes("over 20 MB"));
      });

      it("sends every worker the table on the page", async page => {
        await example(page, 0);
        await clean(page);
        await add(page, "keep rows where row() <= 5");
        assert.match(await rail(page, 0), /5 rows/);
        const table = await download(page, "[data-act=take][data-n='0']");
        await fit(page);
        await page.waitForFunction(() => sent.some(s => s.what === "prior"));
        const sent = await page.evaluate(() => window.sent);
        assert.deepEqual(sent.map(s => s.what), ["fit", "fit", "fit", "fit", "prior"]);
        for (const s of sent) assert.equal(s.data, table);
      });

      it("cleans a second file on its own, joins it, fits, and has it all after a reload", async page => {
        await drop(page, "sales.csv", SHOPS);
        await clean(page);
        await beside(page, "shops.csv", "Shop list\nstore,size,size\nN,\"1,000\",x\nS,250\n");
        // It opens on its own, and can't be read until it has been put right.
        assert.match(await text(page, "#sources"), /shops Can't be read yet/);
        await press(page, "#worth [data-act=step-cure]");
        await add(page, "read size as number");
        await add(page, "drop size_2");
        assert.equal((await steps(page)).length, 5);
        assert.match(await text(page, "#sources"), /5 rows, 0 steps.* shops 2 rows, 5 steps\. Not joined yet/);
        await press(page, "[data-act=step-join]");
        assert.equal(await page.locator("#step").inputValue(), "join shops by store");
        await press(page, "#add");
        await add(page, "keep rows where size is not blank");
        assert.match(await text(page, "#recipe"), /4 of 5 rows have a match/);
        assert.match(await text(page, "#sources"), /Joined/);
        await fit(page);
        const last = () => page.evaluate(() => window.sent.at(-1).data);
        const sent = await last();
        assert.equal(sent, "store,sales,temp,size\nN,10,20,1000\nS,30,21,250\nS,31,19,250\nS,31,19,250\n");
        await page.reload();
        await ready(page);
        await clean(page);
        assert.equal((await steps(page)).length, 2);
        await source(page, 1);
        assert.equal((await steps(page)).length, 5);
        // With a source open, the model still gets the main table.
        await write(page, (await model(page)) + "\n# more");
        await fit(page);
        assert.equal(await last(), sent);
        // A newer file goes through the same steps, and the fit is out of date.
        await clean(page);
        await source(page, 1);
        await page.locator("#swap").setInputFiles({ name: "new.csv", mimeType: "text/csv", buffer: Buffer.from("Shop list\nstore,size,size\nN,\"2,000\",x\nS,500\n") });
        await page.waitForFunction(() => /2000/.test(document.querySelector("#sheet").innerText));
        assert.match(await rail(page, 3), /Out of date/);
        await fit(page);
        assert.equal(await last(), sent.replace("1000", "2000").replaceAll("250", "500"));
      });

      it("keeps sources with their work, and stops when one is missing", async page => {
        const shops = "store,size\nN,100\nS,250\n";
        await drop(page, "sales.csv", SHOPS);
        await clean(page);
        await beside(page, "shops.csv", shops);
        await press(page, "[data-act=step-join]");
        await press(page, "#add");
        await press(page, "#step-table0");
        assert.ok(await page.locator("#fit").isDisabled());
        assert.match(await text(page, "#status"), /step 1: There is no other table called shops/);
        await beside(page, "shops.csv", shops);
        assert.ok(await page.locator("#fit").isEnabled());
        await example(page, 1);
        await clean(page);
        assert.doesNotMatch(await text(page, "#sources"), /shops/);
        await press(page, ".plain-link");
        await press(page, "#reopen button >> text=sales.csv");
        await clean(page);
        assert.match(await text(page, "#sources"), /shops 2 rows/);
        await press(page, ".plain-link");
        await press(page, "[data-act=mine]");
        await clean(page);
        assert.doesNotMatch(await text(page, "#sources"), /shops/);
      });

      it("keeps a finished fit while a source that isn't joined is cleaned", async page => {
        await drop(page, "sales.csv", SHOPS);
        await fit(page);
        const was = await rail(page, 3);
        await clean(page);
        await beside(page, "shops.csv", "store,size\nN,100\nS,250\n");
        await add(page, "size = size / 10");
        assert.equal(await rail(page, 3), was);
      });

      it("reads a source in the model at its own length, and says when a join would repeat it", async page => {
        const table = "region,week,tv,sales\n" + ["N", "S"].flatMap((r, k) => [1, 2, 3, 4, 5, 6].map(w => `${r},${w},${w * (k + 1)},${10 * (k + 1) + 3 * w * (k + 1) + (w % 3)}`)).join("\n") + "\n";
        const lines = "a[region] ~ normal(10, 20)\nb[region] ~ normal(0, 5)\ns ~ half_normal(3)\nsales ~ normal(a[region] + b[region] * tv, s)\n";
        await drop(page, "sales.csv", table);
        await clean(page);
        await beside(page, "trials.csv", "region,lift,err\nN,2.5,0.5\nS,3.5,0.5\n");
        await source(page, 0);
        await add(page, "join trials by region");
        await write(page, lines + "lift ~ normal(b[region], err)");
        assert.match(await text(page, "#problems"), /repeats them over 12 rows. Each one counts about 6 times/);
        await press(page, "#problems [data-act=fix]");
        await page.waitForTimeout(450);
        assert.equal(await model(page), lines + "trials.lift ~ normal(b[trials.region], trials.err)");
        assert.equal(await text(page, "#problems"), "");
        await fit(page);
        const last = () => page.evaluate(() => window.sent.filter(s => s.what === "fit").at(-1).data);
        assert.ok((await last()).endsWith("\n\u001esource trials\nregion,lift,err\nN,2.5,0.5\nS,3.5,0.5\n"));
        // Priors go to the same workers with the same tables.
        await page.waitForFunction(() => sent.some(s => s.what === "prior"));
        assert.equal(await page.evaluate(() => window.sent.at(-1).data), await last());
        // It is all there after a reload.
        await page.reload();
        await ready(page);
        await press(page, "[data-act=reopen]");
        await page.waitForTimeout(450);
        await fit(page);
        assert.match(await last(), /source trials/);
        assert.match(await rail(page, 5), /Ready to read/);
      });

      it("judges each outcome on its own, and names a season that is missing", async page => {
        const rows = ["week,x,side,y"];
        for (let w = 0; w < 104; w++) rows.push([w, (w * 37) % 11, 100 + ((w * 53) % 7), (20 + 2 * ((w * 37) % 11) + 6 * Math.sin((w * 6.2832) / 52) + ((w * 29) % 5) / 2).toFixed(3)].join(","));
        await drop(page, "weekly.csv", rows.join("\n") + "\n");
        const head = "a ~ normal(20, 10)\nb ~ normal(0, 5)\nc ~ normal(0, 10)\nm ~ normal(100, 10)\ns ~ half_normal(5)\n";
        await write(page, head + "y ~ normal(a + b * x, s)\nside ~ normal(m, 3)");
        await fit(page);
        assert.match(await rail(page, 4), /Misses something in y/);
        await step(page, 4);
        assert.match(await text(page, "#verdicts .verdict"), /left over moves with week/);
        await write(page, head + "y ~ normal(a + b * x + c * sin(week * 6.2832 / 52), s)\nside ~ normal(m, 30)");
        await fit(page);
        await step(page, 4);
        await page.waitForTimeout(200);
        assert.match(await text(page, "#unseen"), /This fit Model -?[\d.]+ best/);
        assert.match(await text(page, "#unseen"), /clearly better/);
        // Judged by the other column, the first fit was the better one.
        await page.locator("#main").selectOption("1");
        assert.match(await text(page, "#unseen"), /1 fit ago Model -?[\d.]+ best/);
        assert.match(await rail(page, 4), /Misses something in side/);
      });

      it("puts a newer file in the place of the main table's, and keeps its steps", async page => {
        await drop(page, "sales.csv", SHOPS);
        await clean(page);
        await add(page, "treat -999 as blank in temp");
        await page.locator("#swap").setInputFiles({ name: "new.csv", mimeType: "text/csv", buffer: Buffer.from("store,sales,temp\nN,1,-999\nS,2,5\nS,3,6\n") });
        await page.waitForFunction(() => document.querySelector("#data").value.includes("N,1,-999"));
        assert.deepEqual(await steps(page), ["treat -999 as blank in temp"]);
        await fit(page);
        assert.equal(await page.evaluate(() => window.sent.at(-1).data), "store,sales,temp\nN,1,\nS,2,5\nS,3,6\n");
      });

      it("says why another file isn't taken", async page => {
        await drop(page, "sales.csv", SHOPS);
        await clean(page);
        await beside(page, "none.csv", " \n");
        assert.match(await text(page, "#sources"), /none\.csv is empty/);
        await beside(page, "fine.csv", "store,size\nN,1\n");
        await beside(page, "huge.csv", "a,b\n" + "1,2\n".repeat(5_300_000));
        assert.match(await text(page, "#sources"), /fine 1 row, 0 steps.*huge\.csv is over 20 MB/);
      });

      it("puts a file right that has several things wrong", async page => {
        await drop(page, "report.csv", "Sales report\nstore,sales,sales,ads\nN,1,2,3\nS,4,5,6\nE,4\n");
        await press(page, "#worth [data-act=step-cure]");
        assert.deepEqual(await steps(page), ["skip first 1 lines", "pad short rows", "number repeated names"]);
        assert.ok(await page.locator("#fit").isEnabled());
        await press(page, "#undo");
        assert.deepEqual(await steps(page), []);
        await add(page, "skip first 1 lines");
        assert.deepEqual(await steps(page), ["skip first 1 lines"]);
      });

      it("adds a step with Enter, and doesn't fit", async page => {
        await drop(page, "shops.csv", SHOPS);
        await clean(page);
        await page.locator("#step").fill("treat -999 as blank in temp");
        await page.locator("#step").press("Enter");
        assert.deepEqual(await steps(page), ["treat -999 as blank in temp"]);
        assert.deepEqual(await page.evaluate(() => sent), []);
        assert.equal(await page.evaluate(() => document.activeElement.id), "step");
      });

      it("won't fit while a step can't run", async page => {
        await drop(page, "shops.csv", SHOPS);
        await clean(page);
        await add(page, "sort by temp");
        await add(page, "drop temp");
        await press(page, "#step-up1");
        assert.ok(await page.locator("#fit").isDisabled());
        await page.locator("#step").press("ControlOrMeta+Enter");
        assert.deepEqual(await page.evaluate(() => sent), []);
        assert.match(await rail(page, 0), /Step 2 can't run/);
        await press(page, "#undo");
        assert.ok(await page.locator("#fit").isEnabled());
      });

      it("puts a finished fit out of date when a step changes the table", async page => {
        await drop(page, "line.csv", LINE);
        await fit(page);
        await clean(page);
        await add(page, "keep rows where x < 3");
        assert.match(await rail(page, 3), /Out of date/);
        await fit(page);
        await clean(page);
        await press(page, "#step-on0");
        assert.match(await rail(page, 3), /Out of date/);
      });
    });

    describe("the page", () => {
      it("reads a chart from the keyboard", async page => {
        await example(page, 0);
        await fit(page);
        await step(page, 0);
        const chart = page.locator("figure[data-range]:visible").first();
        await chart.focus();
        await chart.press("ArrowRight");
        assert.ok((await chart.locator("output").innerText()).length > 0);
      });

      it("gives every control a name", async page => {
        await example(page, 0);
        await fit(page);
        for (let n = 0; n < 6; n++) {
          await step(page, n);
          const nameless = await page.evaluate(() =>
            [...document.querySelectorAll("button, input, select, textarea, [tabindex='0'], [role=button]")]
              .filter(e => e.checkVisibility() && !(e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || e.title || [...(e.labels ?? [])].some(l => l.innerText.trim()) || (!e.matches("input, select, textarea") && e.textContent.trim())))
              .map(e => e.outerHTML.slice(0, 120)),
          );
          assert.deepEqual(nameless, [], `step ${n}`);
        }
      });

      for (const [width, height] of [[390, 844], [820, 1100]])
        it(`fits a screen ${width} px wide`, { width, height }, async page => {
          await drop(page, "shops.csv", SHOPS);
          await fit(page);
          for (let n = 0; n < 6; n++) {
            await step(page, n);
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `step ${n}`);
          }
          await clean(page);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "cleaning");
        });

      test("says so when the lab can't load", async () => {
        const page = await open(browser, site.url, { path: "favicon.svg" });
        await page.route("**/lab.wasm", route => route.abort());
        await page.goto(site.url + "lab/");
        await page.waitForFunction(() => !document.querySelector("#broken").hidden);
        await page.context().close();
      });

      it("teaches with models that run", { path: "" }, async page => {
        await taught(page, 0);
        assert.match(await text(page, "#out0 .how"), /checks pass/);
        assert.equal(await page.locator("#broken").isVisible(), false);
        assert.match(await text(page, "#size"), /^\d+\.\d MB$/);
        // Typing is coloured at once and fitted after a pause.
        await page.locator("#model0").fill("level ~ normal(50, 20)\nsales ~ normal(level, 9)");
        await taught(page, 0);
        assert.match(await text(page, "#out0 table"), /level/);
        assert.doesNotMatch(await text(page, "#out0 table"), /per_ad/);
        // A mistake is named, and the old result is marked as old.
        await page.locator("#model0").fill("level ~ normel(50, 20)\nsales ~ normal(level, 9)");
        await page.waitForFunction(() => document.querySelector("#trouble0").textContent.includes("normel") && document.querySelector("#out0").dataset.stale);
        await press(page, "#tries0 .back");
        await taught(page, 0);
        assert.match(await text(page, "#out0 table"), /per_ad/);
      });

      it("shows a fit failing and its repair", { path: "" }, async page => {
        await page.locator("#out4").scrollIntoViewIfNeeded();
        await taught(page, 4);
        assert.match(await text(page, "#out4 .how"), /Don't trust/);
        await page.locator('#tries4 [data-try="0"]').click();
        assert.match(await page.locator("#model4").inputValue(), /noncentered/);
        await taught(page, 4);
        assert.match(await text(page, "#out4 .how"), /checks pass/);
        // The button keeps the keyboard's place.
        assert.equal(await page.locator('#tries4 [data-try="0"]').getAttribute("aria-pressed"), "true");
      });

      it("can be read everywhere, and says trouble in a colour of its own", { path: "" }, async page => {
        const sweep = async where => {
          const tall = await page.evaluate(() => document.documentElement.scrollHeight);
          for (let y = 0; y < tall; y += 600) {
            await page.evaluate(y => scrollTo({ top: y, behavior: "instant" }), y);
            assert.deepEqual(await faint(page), [], where);
          }
        };
        await page.locator("#out4").scrollIntoViewIfNeeded();
        await taught(page, 4);
        // Red is the voice of the page, so a failed fit must not wear it.
        const colour = where => page.locator(where).evaluate(e => getComputedStyle(e).color);
        assert.notEqual(await colour("#out4 .how b"), await colour(".page nav [aria-current]"));
        await sweep("tutorial");
        await page.goto(new URL("lab/", page.url()).href);
        await ready(page);
        await sweep("start");
        await example(page, 3);
        await fit(page);
        for (const n of [0, 1, 2, 3, 4, 5]) {
          await step(page, n);
          await page.waitForTimeout(250);
          await sweep(`step ${n}`);
        }
      });

      it("runs the sampler in 3D", { path: "" }, async page => {
        await page.locator("#bowl").scrollIntoViewIfNeeded();
        await page.waitForFunction(() => parseInt(document.querySelector("#kept").textContent) > 3);
        await page.locator("#tilt").click();
        assert.match(await text(page, "#tilt"), /side/);
        // It is drawn, and not only counted: count the colours in the picture.
        const shot = (await page.locator("#bowl").screenshot()).toString("base64");
        const colours = await page.evaluate(async shot => {
          const image = new Image();
          image.src = "data:image/png;base64," + shot;
          await image.decode();
          const c = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height }).getContext("2d");
          c.drawImage(image, 0, 0);
          return new Set(new Uint32Array(c.getImageData(0, 0, image.width, image.height).data.buffer)).size;
        }, shot);
        assert.ok(colours > 50, `${colours} colours`);
        await page.locator("#bowl").focus();
        await page.keyboard.press("ArrowLeft");
        assert.ok(await page.locator("#drawn svg").count());
        assert.equal(await page.locator("#forms tr").count(), 10);
      });

      it("opens a lesson in the lab without touching saved work", { path: "" }, async page => {
        await taught(page, 0);
        await page.locator("#model0").fill("level ~ normal(50, 21)\nsales ~ normal(level, 9)");
        await taught(page, 0);
        await page.locator('[data-open="0"]').click();
        await page.waitForURL(/lab\/$/);
        await ready(page);
        assert.match(await model(page), /normal\(50, 21\)/);
        assert.match(await text(page, "#title"), /Cafe ads/);
        assert.equal(await page.evaluate(() => localStorage.getItem("model-lab")), null);
        await fit(page);
        assert.match(await rail(page, 3), /\S/);
        // Changing it makes it the visitor's own.
        await write(page, "level ~ normal(50, 22)\nsales ~ normal(level, 9)");
        await page.reload();
        await ready(page);
        assert.match(await model(page), /normal\(50, 22\)/);
      });

      it("keeps six saved pieces when a lesson is opened and fitted", { path: "", before: () => {
        if (localStorage.getItem("model-lab")) return;
        const piece = n => ({ id: n, name: "piece " + n, model: `a ~ normal(${n}, 1)\ny ~ normal(a, 1)`, data: "y\n1\n2\n" });
        localStorage.setItem("model-lab", JSON.stringify([6, 5, 4, 3, 2, 1].map(piece)));
      } }, async page => {
        const saved = () => page.evaluate(() => localStorage.getItem("model-lab"));
        const was = await saved();
        await taught(page, 0);
        await page.locator('[data-open="0"]').click();
        await page.waitForURL(/lab\/$/);
        await ready(page);
        assert.match(await text(page, "#title"), /Cafe ads/);
        await fit(page);
        assert.equal(await saved(), was);
        // Changed, it is the visitor's own, and only the oldest piece makes room for it.
        await write(page, "level ~ normal(50, 22)\nsales ~ normal(level, 9)");
        const now = JSON.parse(await saved());
        assert.match(now[0].model, /normal\(50, 22\)/);
        assert.deepEqual(now.slice(1), JSON.parse(was).slice(0, 5));
      });

      it("fits a phone", { path: "", width: 390, height: 844 }, async page => {
        await taught(page, 0);
        for (const width of [360, 390, 820]) {
          await page.setViewportSize({ width, height: 844 });
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
          // No number is cut off.
          for (const n of [2, 3]) {
            await page.locator(`#out${n}`).scrollIntoViewIfNeeded();
            await taught(page, n);
            assert.ok(await page.evaluate(n => [...document.querySelectorAll(`#out${n} .scroll, #out${n} table`)].every(e => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().right <= innerWidth), n), `lesson ${n} at ${width}`);
          }
        }
        const unnamed = await page.evaluate(() => [...document.querySelectorAll("button, a, textarea, canvas")].filter(e => !e.closest("[aria-hidden=true]") && !(e.textContent.trim() || e.getAttribute("aria-label"))).length);
        assert.equal(unnamed, 0);
      });

      it("says so when the language can't start", { path: "", before: () => { WebAssembly.compile = () => Promise.reject(new Error("blocked")); } }, async page => {
        await page.locator("#broken").waitFor();
        page.errors.length = 0;
      });

      it("leads to the page about the engine", { path: "" }, async page => {
        const go = page.locator('#how a[href="inside/"]');
        await go.scrollIntoViewIfNeeded();
        // A button must stay readable under the pointer too.
        await go.hover();
        assert.equal(await go.evaluate(e => getComputedStyle(e).color), "rgb(10, 10, 10)");
        await go.click();
        await page.waitForURL(/inside\/$/);
        await page.waitForFunction(() => document.querySelector("#steps-list tr"));
      });
    });

    describe("inside the engine", () => {
      const inside = { path: "inside/" };
      /** The engine has started and the figures are in, so nothing below will move. */
      const started = page => page.waitForFunction(() => document.querySelector("#steps-list tr") && document.querySelector("#local-path svg"));
      const jump = (page, where) => page.evaluate(where => {
        document.documentElement.style.scrollBehavior = "auto";
        document.querySelector(where).scrollIntoView({ block: "center" });
      }, where);

      it("quotes code that is in the source, and draws from the engine", inside, async page => {
        await started(page);
        const quotes = await page.evaluate(() => [...document.querySelectorAll("[data-from]")].map(e => [e.dataset.from, e.textContent]));
        assert.ok(quotes.length >= 8);
        for (const [from, quoted] of quotes) {
          const flat = words => words.split("\n").map(line => line.trim()).join("\n");
          const source = flat(await readFile(new URL("../" + from, import.meta.url), "utf8"));
          for (const part of quoted.split("\n...\n")) assert.ok(source.includes(flat(part)), `${from}: ${part}`);
        }
        assert.equal(await page.locator("#steps-list tr").count(), 10);
        const before = await text(page, "#nudge");
        await page.locator("#slope0").fill("57");
        assert.notEqual(await text(page, "#nudge"), before);
        assert.match(await text(page, "#fixed-told"), /Diverged/);
        assert.match(await text(page, "#local-told"), /Turned back.*split/);
        await page.locator("#stride").fill("0.1");
        assert.doesNotMatch(await text(page, "#fixed-told"), /Diverged/);
        const path = await page.locator("#local-path").innerHTML();
        await page.locator("#flick").click();
        assert.notEqual(await page.locator("#local-path").innerHTML(), path);
      });

      it("times the sums and runs the race", inside, async page => {
        await started(page);
        await jump(page, "#timed");
        await page.waitForFunction(() => /just now/.test(document.querySelector("#time-now").textContent), null, { timeout: 50_000 });
        assert.equal((await text(page, "#timed")).match(/µs/g).length, 6);
        await jump(page, "#racers");
        await page.waitForFunction(() => /Finished/.test(document.querySelector("#race-now").textContent), null, { timeout: 55_000 });
        // The seeds are fixed, so what the page says about the race holds for every reader.
        const shares = (await page.locator("#racers dd:first-of-type").allInnerTexts()).join(" ");
        assert.equal(shares, "0.0% 0.5% 2.9% 0.0%");
        const rhats = (await page.locator("#racers dd:last-of-type").allInnerTexts()).join(" ");
        assert.equal(rhats, "1.008 1.008 1.036 1.048");
      });

      it("shows how the other shortcuts work", inside, async page => {
        await started(page);
        // Summing out: the engine's one pass agrees with 24 models averaged, wherever the rates are.
        for (const [a, b] of [["3", "3"], ["9.8", "0.2"], ["5.2", "1.6"]]) {
          await page.locator("#rate0").fill(a);
          await page.locator("#rate1").fill(b);
          for (const row of await page.locator("#sum-table tr").all()) {
            const [hand, engine] = await row.locator("td").allInnerTexts();
            assert.equal(hand, engine);
          }
        }
        await page.locator("#level-rates").click();
        assert.match(await text(page, "#sum-told"), /Every year is about as likely/);
        await page.locator("#uphill").click();
        await page.waitForFunction(() => +document.querySelector("#rate0").value > +document.querySelector("#rate1").value + 2);
        // Learned directions: nothing to learn from unknowns that hardly go together.
        assert.match(await text(page, "#way-told"), /2 directions kept/);
        await page.locator("#seen").fill("90");
        await page.locator("#together").fill("0.2");
        assert.match(await text(page, "#way-told"), /No direction kept/);
        const before = await page.locator("#way-picture").innerHTML();
        await page.locator("#redraw").click();
        assert.notEqual(await page.locator("#way-picture").innerHTML(), before);
        // Guided effects: the spread the sampler sees hardly moves.
        for (const rows of ["1", "60"]) {
          await page.locator("#rows").fill(rows);
          const own = Number((await text(page, "#guide-told")).match(/moves has a spread of ([0-9.]+[0-9])/)[1]);
          assert.ok(Math.abs(own - 1) < 0.2, String(own));
        }
        // Quick look: a bell can be trusted and a funnel can't.
        for (const [n, words] of [[0, /under 0\.7/], [1, /over 0\.7/]]) {
          await page.locator(`[data-look="${n}"]`).click();
          await page.waitForFunction(() => document.querySelector("#stage-now").textContent === "1");
          await page.locator("#stage").fill(await page.locator("#stage").getAttribute("max"));
          assert.match(await text(page, "#look-told"), words);
        }
        await page.locator("#stage").fill("0");
        assert.match(await text(page, "#look-told"), /The start/);
        const path = await page.locator("#twin-funnel").innerHTML();
        await page.locator("#twin-tip").focus();
        await page.keyboard.press("ArrowLeft");
        assert.notEqual(await page.locator("#twin-funnel").innerHTML(), path);
        await jump(page, "#forms");
        await page.waitForFunction(() => document.querySelectorAll("#forms li").length === 5 && !document.querySelector("#forms").textContent.includes("..."), null, { timeout: 55_000 });
      });

      it("is set in its own typeface, which has the signs the text needs", inside, async page => {
        const odd = await page.evaluate(() => {
          const pen = document.createElement("canvas").getContext("2d");
          const faces = [...document.fonts].map(f => f.status).filter(s => s !== "loaded");
          const missing = weight => {
            pen.font = `${weight} 100px "Open Mono", "Times New Roman", serif`;
            const wide = pen.measureText("a").width;
            return [..."µ−±éà£€“”~|'*^"].filter(c => Math.abs(pen.measureText(c).width - wide) > 0.01);
          };
          return [...faces, ...missing(400), ...missing(700)];
        });
        assert.deepEqual(odd, []);
      });

      it("can be read everywhere, on a phone as well", inside, async page => {
        await started(page);
        // The timings and the race bring small words of their own, so they come first.
        await jump(page, "#timed");
        await page.waitForFunction(() => /just now/.test(document.querySelector("#time-now").textContent), null, { timeout: 50_000 });
        await jump(page, "#racers");
        await page.waitForFunction(() => /Finished/.test(document.querySelector("#race-now").textContent), null, { timeout: 55_000 });
        await page.evaluate(() => (document.documentElement.style.scrollBehavior = "auto"));
        for (const [width, height] of [[1440, 900], [390, 844], [360, 800]]) {
          await page.setViewportSize({ width, height });
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
          assert.ok(await page.evaluate(() => [...document.querySelectorAll("main .scroll")].every(e => e.scrollWidth <= e.clientWidth)), `a table is cut off at ${width}`);
          const end = await page.evaluate(() => document.documentElement.scrollHeight);
          for (let y = 0; y < end; y += height * 0.8) {
            await page.evaluate(y => scrollTo(0, y), y);
            assert.deepEqual(await faint(page), [], `${width} at ${Math.round(y)}`);
          }
        }
        const unnamed = await page.evaluate(() => [...document.querySelectorAll("button, a, input")].filter(e => !(e.textContent.trim() || e.getAttribute("aria-label") || e.labels?.length)).length);
        assert.equal(unnamed, 0);
      });

      it("moves the guess from a slider and from the picture", { path: "" }, async page => {
        await page.locator("#out1").scrollIntoViewIfNeeded();
        await taught(page, 1);
        const before = await text(page, "#out1 table");
        await page.locator("#guess").fill("80");
        await page.locator("#sure").fill("2");
        assert.match(await page.locator("#model1").inputValue(), /typical ~ normal\(80, 2\)/);
        await taught(page, 1);
        assert.notEqual(await text(page, "#out1 table"), before);
        // Taking hold of the picture does the same, through every redraw.
        await jump(page, "#out1 .belief svg");
        const box = await page.locator("#out1 .belief svg").boundingBox();
        await page.mouse.move(box.x + box.width * 0.8, box.y + 60);
        await page.mouse.down();
        for (const at of [0.7, 0.6, 0.5]) {
          await page.mouse.move(box.x + box.width * at, box.y + 60);
          await page.waitForTimeout(120);
        }
        await page.mouse.up();
        assert.match(await page.locator("#model1").inputValue(), /normal\((49|50|51), 2\)/);
        // A model without that line has nothing for the slider to hold.
        await page.locator("#model1").fill("level ~ normal(50, 20)\nsales ~ normal(level, 9)");
        assert.equal(await page.locator("#guess").isDisabled(), true);
        assert.match(await text(page, "#guess-now"), /not in this model/);
        await page.locator("#apart").fill("2");
        assert.match(await page.locator("#model2").inputValue(), /between ~ half_normal\(2\)/);
      });

      it("ends every move where the engine put it, even when it is cut short", { path: "" }, async page => {
        await page.locator("#out1").scrollIntoViewIfNeeded();
        await taught(page, 1);
        const seen = () => page.evaluate(() => [...document.querySelectorAll("#out1 path[d]")].map(e => e.getAttribute("d")));
        for (const n of [20, 35, 60, 75]) {
          await page.locator("#guess").fill(String(n));
          await page.waitForTimeout(90);
        }
        await taught(page, 1);
        await page.waitForTimeout(900);
        const moved = await seen();
        // The same model fitted without any motion in between.
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.reload();
        await page.locator("#out1").scrollIntoViewIfNeeded();
        await taught(page, 1);
        await page.locator("#guess").fill("75");
        await taught(page, 1);
        assert.deepEqual(await seen(), moved);
      });

      it("runs four chains that meet, and four that can't", { path: "" }, async page => {
        await jump(page, ".meet");
        const done = () => page.waitForFunction(() => /1200 draws kept/.test(document.querySelector("#agree").textContent), null, { timeout: 50_000 });
        await done();
        assert.match(await text(page, "#agree"), /R-hat 1\.0/);
        await page.locator('[data-meet="1"]').click();
        await page.waitForFunction(() => !/1200 draws kept/.test(document.querySelector("#agree").textContent));
        await done();
        assert.match(await text(page, "#agree"), /disagree/);
        await page.locator("#pass").click();
        await page.waitForFunction(() => /every slope is known/.test(document.querySelector("#pass-now").textContent), null, { timeout: 30_000 });
        assert.equal(await page.locator("#drawn .bead, #drawn [data-lit]").count(), 0);
      });

      it("lets the ball be pushed by hand and by key", inside, async page => {
        await started(page);
        await jump(page, "#dish-path");
        const at = where => page.locator(where).getAttribute("style");
        const ring = await page.locator("#dish-tip").boundingBox();
        const was = await at("#dish-tip");
        await page.mouse.move(ring.x + 22, ring.y + 22);
        await page.mouse.down();
        await page.mouse.move(ring.x + 90, ring.y + 70, { steps: 4 });
        await page.mouse.up();
        const dragged = await at("#dish-tip");
        assert.notEqual(dragged, was);
        await page.locator("#dish-tip").focus();
        await page.keyboard.press("ArrowLeft");
        assert.notEqual(await at("#dish-tip"), dragged);
        await page.locator("#leap").fill("1.15");
        assert.match(await text(page, "#dish-told"), /Diverged/);
        await page.locator("#leap").fill("0.2");
        assert.match(await text(page, "#dish-told"), /The energy held/);
        // Cut short by a key, a roll must not leave its words dimmed.
        await page.locator("#push").click();
        assert.equal(await page.locator("#dish-path[data-rolling]").count(), 1);
        await page.locator("#dish-tip").focus();
        await page.keyboard.press("ArrowLeft");
        await page.waitForFunction(() => !document.querySelector("#dish-path[data-rolling]"), null, { timeout: 2000 });
        // Asked for twice, it still ends with every leap drawn.
        const whole = await page.locator("#dish-path .way").getAttribute("d");
        await page.keyboard.press("Enter");
        await page.waitForTimeout(200);
        await page.keyboard.press("Enter");
        await page.waitForFunction(() => !document.querySelector("#dish-path[data-rolling]"), null, { timeout: 20_000 });
        const pairs = d => d.match(/-?[\d.]+/g).map(Number);
        assert.deepEqual(pairs(await page.locator("#dish-path .way").getAttribute("d")).slice(0, pairs(whole).length), pairs(whole));
        const path = await page.locator("#fixed-told").innerText();
        await page.locator("#fixed-tip").focus();
        for (let n = 0; n < 5; n++) await page.keyboard.press("ArrowUp");
        assert.notEqual(await page.locator("#fixed-told").innerText(), path);
        assert.equal(await at("#fixed-tip"), await at("#local-tip"));
      });

      it("plays the list and the passes, and ends with all of both", inside, async page => {
        await started(page);
        await jump(page, "#steps-list");
        await page.waitForFunction(() => document.querySelector("#steps-list [data-on]") && document.querySelector("#list-model [data-on]"));
        // Nobody asked for this one, so nothing is hidden from a reader.
        assert.ok(await page.evaluate(() => [...document.querySelectorAll("#steps-list tr, #slopes td")].every(e => getComputedStyle(e).opacity === "1")));
        await page.waitForFunction(() => !("reading" in document.querySelector("#steps-list").dataset), null, { timeout: 30_000 });
        await page.locator("#steps-list tr").last().hover();
        assert.match(await text(page, "#list-model [data-on]"), /^sales/);
        assert.equal(await page.locator("#steps-list [data-need]").count(), 2);
        await page.locator("#walk").click();
        await page.waitForFunction(() => /Backwards/.test(document.querySelector("#walk-now").textContent), null, { timeout: 30_000 });
        // Moving a slider shows the answer at once.
        await page.locator("#slope0").fill("60");
        assert.equal(await page.locator("#slopes[data-walk]").count(), 0);
      });

      for (const [path, where] of [["", "#drawn"], ["inside/", "#steps-list"]])
        it(`keeps still when asked to: /${path}`, { path }, async page => {
          await page.emulateMedia({ reducedMotion: "reduce" });
          await page.reload();
          await page.locator(where).locator(":scope > *").first().waitFor({ state: "attached" });
          await jump(page, where);
          await page.waitForTimeout(400);
          assert.equal(await page.locator("[data-reading], [data-walk], [data-rolling], [data-wait], [data-lit], .ball, .bead").count(), 0);
          if (path) return;
          await jump(page, ".meet");
          await page.waitForFunction(() => /1200 draws kept/.test(document.querySelector("#agree").textContent), null, { timeout: 50_000 });
        });

      for (const path of ["", "inside/"])
        for (const width of [1440, 1250, 820, 390])
          it(`keeps pictures clear of words: /${path} at ${width} px`, { path, width }, async page => {
            const clash = await page.evaluate(() => {
              const art = [...document.querySelectorAll(".art")].map(e => e.getBoundingClientRect());
              return [...document.querySelectorAll("main :is(h1, h2, h3, p, a, button, pre, td, th, dt, dd)")].filter(e => {
                const range = document.createRange();
                range.selectNodeContents(e);
                return [...range.getClientRects()].some(r => r.width && art.some(a => r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top));
              }).map(e => e.textContent.slice(0, 50));
            });
            assert.deepEqual(clash, []);
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            for (const file of ["icons", "dunes"]) assert.equal((await page.request.get(new URL(`/art/${file}.webp`, page.url()).href)).status(), 200);
          });

      it("says so when the engine can't start", { ...inside, before: () => { WebAssembly.instantiate = () => Promise.reject(new Error("blocked")); } }, async page => {
        await page.locator("#broken").waitFor();
        page.errors.length = 0;
      });
    });

    describe("getting around", () => {
      const places = [["Tutorial", ""], ["Examples", "examples/"], ["Engine", "inside/"], ["Docs", "docs/"], ["Lab", "lab/"]];

      it("has the same menu on every page, and every link leads there", { path: "" }, async page => {
        for (const [from] of places) {
          for (const [to, path] of places) {
            await page.locator(".pages a", { hasText: to }).click();
            await page.waitForURL(site.url + path);
            await page.waitForFunction(() => document.querySelector(".pages [aria-current]"));
            assert.deepEqual(await page.locator(".pages a").allInnerTexts(), places.map(p => p[0]));
            assert.equal(await text(page, ".pages [aria-current=page]"), to);
            assert.match(await page.title(), /Blood Draw/);
            assert.match(await page.locator(".brand").evaluate(e => e.textContent), /^Blood Draw$/);
            await page.goto(site.url + places.find(p => p[0] === from)[1]);
          }
        }
        await page.locator(".brand").click();
        await page.waitForURL(site.url);
      });

      it("has its icons and sharing picture on every page", { path: "" }, async page => {
        for (const [, path] of places) {
          await page.goto(site.url + path);
          for (const href of await page.locator("link[rel=icon], link[rel=apple-touch-icon]").evaluateAll(all => all.map(e => e.href))) assert.equal((await page.request.get(href)).status(), 200, href);
          const said = name => page.locator(`meta[property="${name}"]`).getAttribute("content");
          assert.equal(await said("og:site_name"), "Blood Draw");
          assert.match(await said("og:image:alt"), /^Blood Draw\./);
          assert.ok((await said("og:url")).endsWith("/blood-draw/" + path));
          const picture = (await said("og:image")).split("/blood-draw/")[1];
          const size = await page.evaluate(src => new Promise(done => { const i = new Image(); i.onload = () => done([i.naturalWidth, i.naturalHeight]); i.onerror = () => done(null); i.src = src; }), site.url + picture);
          assert.deepEqual(size, [1200, 630]);
        }
      });

      it("fits the menu at every width", { path: "" }, async page => {
        const whole = () => page.evaluate(() => {
          const shown = [...document.querySelectorAll(".top > *, .pages a")].filter(e => e.checkVisibility()).map(e => [e, e.getBoundingClientRect()]);
          const over = shown.filter(([e, r]) => r.left < 0 || r.right > innerWidth + 0.5 || (e.matches("a, button") && e.scrollWidth > e.clientWidth + 1));
          const clash = shown.filter(([a, r]) => shown.some(([b, s]) => a !== b && !a.contains(b) && !b.contains(a) && r.left < s.right - 0.5 && r.right > s.left + 0.5 && r.top < s.bottom - 0.5 && r.bottom > s.top + 0.5));
          return [...over, ...clash].map(([e]) => e.textContent.trim());
        });
        for (const [, path] of [...places, ["", "lab/#example-21"]]) {
          await page.goto("about:blank");
          await page.goto(site.url + path);
          if (path.startsWith("lab/")) await ready(page);
          for (const width of [1440, 1000, 999, 820, 560, 559, 480, 390, 360, 320]) {
            await page.setViewportSize({ width, height: 800 });
            assert.deepEqual(await whole(), [], `/${path} at ${width}`);
          }
        }
        // On a phone the menu scrolls away from the work, and the button to fit it stays.
        await page.setViewportSize({ width: 390, height: 800 });
        await page.evaluate(() => scrollTo(0, 900));
        await page.waitForTimeout(150);
        const fitted = await page.locator("#fit").boundingBox();
        assert.ok(fitted.y >= 0 && fitted.y < 56);
        assert.ok((await page.locator(".pages").boundingBox()).y < 0);
      });

      it("goes to the start of the lab without losing the work", { path: "lab/" }, async page => {
        await ready(page);
        await example(page, 0);
        await page.evaluate(() => (window.kept = true));
        await page.locator(".pages a", { hasText: "Lab" }).click();
        await page.locator("#home").waitFor();
        assert.equal(await page.evaluate(() => window.kept), true);
      });
    });

    describe("the documents", () => {
      const pages = ["docs/", "docs/guide/", "docs/language/", "docs/math/", "docs/cleaning/", "docs/api/"];

      it("has no link that leads nowhere, and fits every width", { path: "docs/" }, async page => {
        const ids = new Map();
        const links = [];
        for (const path of pages) {
          await page.goto(site.url + path);
          ids.set(new URL(site.url + path).pathname, new Set(await page.locator("[id]").evaluateAll(all => all.map(e => e.id))));
          links.push(...(await page.locator("a").evaluateAll(all => all.map(a => a.href))).filter(href => href.startsWith(site.url)).map(href => [path, new URL(href)]));
          const levels = await page.locator("h1, h2, h3, h4").evaluateAll(all => all.map(e => +e.localName[1]));
          assert.ok(levels[0] === 1 && levels.every((n, i) => !i || n <= levels[i - 1] + 1), `${path} skips a heading level`);
          for (const width of [1440, 1000, 820, 390, 320]) {
            await page.setViewportSize({ width, height: 800 });
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} at ${width}`);
          }
        }
        assert.ok(links.length > 300);
        for (const [path, to] of links) {
          if (to.hash && ids.has(to.pathname)) assert.ok(ids.get(to.pathname).has(to.hash.slice(1)), `${path} links to ${to}`);
          else if (!ids.has(to.pathname)) assert.equal((await page.request.get(to.href)).status(), 200, `${path} links to ${to}`);
        }
      });

      it("can be read at every width", { path: "docs/" }, async page => {
        for (const path of pages)
          for (const width of [1440, 390]) {
            await page.setViewportSize({ width, height: 900 });
            await page.goto(site.url + path);
            const end = Math.min(9000, await page.evaluate(() => document.documentElement.scrollHeight));
            for (let y = 0; y < end; y += 750) {
              await page.evaluate(y => scrollTo(0, y), y);
              assert.deepEqual(await faint(page), [], `${path} at ${width}, ${y}`);
            }
          }
      });

      it("finds a function by name or by what it does, and goes to it", { path: "docs/api/" }, async page => {
        const shown = () => page.locator("#index li:visible").count();
        const all = await shown();
        assert.ok(all > 90);
        await page.locator("#find-word").fill("rhat diverg");
        assert.equal(await shown(), 0);
        assert.match(await text(page, "#find output"), /Nothing by that name/);
        await page.locator("#find-word").fill("fit.warn");
        assert.equal(await shown(), 1);
        assert.match(await text(page, "#index li:visible"), /Reasons not to trust the numbers/);
        await page.keyboard.press("Enter");
        await page.waitForURL(/#pplfitwarnings$/);
        await page.waitForTimeout(200);
        const top = (await page.locator("#pplfitwarnings").boundingBox()).y;
        assert.ok(top >= 50 && top < 200, `${top}`);
        assert.equal(await text(page, ".page nav li li [aria-current]"), "Fit a model");
        await page.locator("#find-word").fill("");
        assert.equal(await shown(), all);
      });

      it("tells a type from the function of the same name", { path: "docs/api/" }, async page => {
        for (const [id, sign] of [["pplfit", "fn fit("], ["pplfit-1", "struct Fit"], ["ppllooscore", "fn score("], ["ppllooscore-1", "struct Score"]]) {
          assert.ok((await text(page, `[id="${id}"] + pre`)).startsWith(sign), id);
        }
        await page.locator("#pplfit + pre a", { hasText: "Fit" }).click();
        await page.waitForURL(/#pplfit-1$/);
      });
    });

    describe("pictures with depth", () => {
      const jump = (page, where) => page.evaluate(where => {
        document.documentElement.style.scrollBehavior = "auto";
        document.querySelector(where).scrollIntoView({ block: "center" });
      }, where);
      /** What is on a canvas now, as a browser paints it. */
      const shot = (page, where) => page.locator(where).screenshot().then(b => b.toString("base64"));
      const fitted = page => page.waitForFunction(() => !("busy" in document.querySelector("#example").dataset) && document.querySelector("#keys table"), null, { timeout: 55_000 });

      it("keeps one ball at one speed, whatever the push", { path: "inside/" }, async page => {
        // The figures above it must be in, or they push it out of view again.
        await page.waitForFunction(() => document.querySelector("#steps-list tr") && document.querySelector("#local-path svg") && document.querySelector("#sum-table tr"));
        await jump(page, "#speeds");
        await page.waitForFunction(() => document.querySelector("#speeds-now dd"));
        await page.waitForTimeout(400);
        const pace = async n => (await page.locator("#speeds-now dd").nth(n).innerText()).split(/\s/)[0];
        const [red, white] = [new Set(), new Set()];
        for (let n = 0; n < 12; n++) {
          red.add(await pace(0));
          white.add(await pace(1));
          await page.waitForTimeout(130);
        }
        assert.equal(white.size, 1);
        assert.ok(red.size > 2);
        const at = () => page.locator("#speeds-tip").evaluate(e => e.style.translate);
        const was = await at();
        const ring = await page.locator("#speeds-tip").boundingBox();
        await page.mouse.move(ring.x + 22, ring.y + 22);
        await page.mouse.down();
        await page.mouse.move(ring.x + 90, ring.y + 60, { steps: 4 });
        await page.mouse.up();
        await page.waitForTimeout(200);
        const dragged = await at();
        assert.notEqual(dragged, was);
        await page.locator("#speeds-tip").focus();
        await page.keyboard.press("ArrowLeft");
        await page.waitForTimeout(200);
        assert.notEqual(await at(), dragged);
        await page.locator("#pace").fill("1.4");
        await page.waitForFunction(() => /flown off/.test(document.querySelector("#speeds-now").textContent), null, { timeout: 20_000 });
        await page.locator("#speeds-tilt").click();
        assert.match(await text(page, "#speeds-tilt"), /from the side/);
      });

      it("turns by pointer and key, and lets a swipe scroll", { path: "inside/" }, async page => {
        await page.waitForFunction(() => document.querySelector("#funnel-x").textContent);
        await jump(page, "#funnel");
        await page.waitForTimeout(4000);
        const first = await shot(page, "#funnel");
        const box = await page.locator("#funnel").boundingBox();
        await page.mouse.move(box.x + 200, box.y + 200);
        await page.mouse.down();
        await page.mouse.move(box.x + 320, box.y + 220, { steps: 4 });
        await page.mouse.up();
        await page.waitForTimeout(900);
        const second = await shot(page, "#funnel");
        assert.notEqual(second, first);
        await page.locator("#funnel").focus();
        await page.keyboard.press("ArrowLeft");
        await page.waitForTimeout(900);
        assert.notEqual(await shot(page, "#funnel"), second);
        assert.ok(await page.evaluate(() => [...document.querySelectorAll(".scene canvas")].every(c => getComputedStyle(c).touchAction === "pan-y")));
      });

      it("narrows belief as the weeks come in", { path: "" }, async page => {
        await page.waitForFunction(() => document.querySelector("#belief-told").textContent);
        const range = async () => (await page.locator("#belief-told b").first().innerText()).split(" to ").map(Number);
        const wide = async () => range().then(([a, b]) => b - a);
        await page.locator("#weeks").fill("0");
        const none = await wide();
        await page.locator("#weeks").fill("5");
        const some = await wide();
        await page.locator("#weeks").fill("63");
        const all = await wide();
        assert.ok(none > 2 * some && some > 2 * all, `${none} ${some} ${all}`);
        // By itself it starts from nothing and ends with every week.
        await jump(page, "#belief");
        await page.locator("#arrive").click();
        await page.waitForFunction(() => document.querySelector("#weeks").value === "63" && document.querySelector("#belief-rows-now").textContent === "63", null, { timeout: 40_000 });
      });

      it("explains an example, and makes the change it talks about", { path: "examples/" }, async page => {
        await fitted(page);
        assert.equal(await page.locator("#list a").count(), 27);
        assert.equal(await page.locator("#pick option").count(), 27);
        await page.locator("#list a", { hasText: /^Mundlak machine/ }).click();
        await page.waitForFunction(() => document.querySelector("#name").textContent === "Mundlak machine");
        await fitted(page);
        assert.match(page.url(), /#mundlak-machine$/);
        assert.match(await text(page, "#verdict"), /checks pass/);
        const ads = async n => Number((await page.locator("#keys tbody tr").first().locator("td").nth(n).locator("b").innerText()).replace("−", "-"));
        const was = await ads(0);
        assert.ok(Math.abs(was) < 0.1);
        await page.locator("#change").click();
        await page.waitForFunction(() => document.querySelectorAll("#keys thead th").length === 3, null, { timeout: 50_000 });
        assert.equal(await ads(0), was);
        assert.ok((await ads(1)) > 0.2);
        assert.doesNotMatch(await text(page, "#code"), /between \* average/);
        await page.locator("#change").click();
        await fitted(page);
        await page.waitForFunction(() => document.querySelectorAll("#keys thead th").length === 2, null, { timeout: 50_000 });
        assert.equal(await ads(0), was);
        await jump(page, "#hill");
        await page.waitForFunction(() => /[1-9]\d* draws/.test(document.querySelector("#hill-kept").textContent));
      });

      it("draws each fit in the way that suits it, says how to read it, and can draw it another way", { path: "examples/#two-kinds" }, async page => {
        const pressed = () => text(page, "#fitted .views [aria-pressed=true]");
        await fitted(page);
        assert.equal(await pressed(), "All rows together");
        assert.match(await text(page, "#fitted"), /inside the band at \d+ of \d+ steps/);
        assert.ok(await page.locator("#fitted .reading .sketch").first().isVisible());
        await page.locator("#way3").click();
        assert.equal(await pressed(), "Against the prediction");
        assert.equal(await page.evaluate(() => document.activeElement.id), "way3");
        assert.equal(await page.locator("#fitted figure .even").count(), 1);
        // Another example starts with its own best way, and zeros and ones can't be counted together.
        await page.evaluate(() => (location.hash = "exam-questions"));
        await page.waitForFunction(() => document.querySelector("#name").textContent === "Exam questions");
        await fitted(page);
        assert.equal(await pressed(), "By predicted chance");
        assert.equal(await page.locator("#way2").count(), 0);
        await page.setViewportSize({ width: 390, height: 844 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      });

      it("gives each small chart the whole of its width", { path: "examples/#staying-well" }, async page => {
        await fitted(page);
        const widths = await page.locator("#fitted .split > div").evaluateAll(all => all.map(d => [d.clientWidth, d.querySelector("svg").clientWidth]));
        assert.equal(widths.length, 2);
        for (const [room, chart] of widths) assert.ok(chart > room - 4, `${chart} of ${room}`);
        assert.match(await text(page, "#fitted"), /Every chart has the same axes: weeks from/);
      });

      it("keeps an example's own way of being drawn when its change is made", { path: "examples/#twelve-patients" }, async page => {
        await fitted(page);
        assert.equal(await page.locator("#fitted .split figure").count(), 12);
        await page.locator("#change").click();
        await page.waitForFunction(() => document.querySelectorAll("#keys thead th").length === 3, null, { timeout: 50_000 });
        assert.equal(await page.locator("#fitted .split figure").count(), 12);
        assert.equal(await text(page, "#fitted .views [aria-pressed=true]"), "Along hours");
      });

      it("shows only the last example asked for, and goes back", { path: "examples/#twelve-levers" }, async page => {
        for (const n of [5, 9, 2]) await page.locator("#list a").nth(n).click();
        const name = await page.locator("#list a").nth(2).evaluate(a => a.firstChild.textContent.trim());
        await fitted(page);
        await page.waitForTimeout(500);
        assert.equal(await text(page, "#name"), name);
        assert.equal(await page.locator("#list [aria-current]").count(), 1);
        for (let n = 0; n < 3; n++) await page.goBack();
        await page.waitForFunction(() => document.querySelector("#name").textContent === "Twelve levers");
        await fitted(page);
      });

      it("opens the example in the lab, with its story and its hill", { path: "examples/#eight-schools" }, async page => {
        await fitted(page);
        await page.locator("#open-lab").click();
        await page.waitForURL(/lab\/$/);
        await ready(page);
        assert.match(await model(page), /theta\[school\]/);
        assert.equal(await page.locator("#story details[open]").count(), 0);
        await page.locator("#story summary").click();
        assert.match(await text(page, "#story"), /Try this: Let every school stand alone/);
        await fit(page);
        await step(page, 5);
        await press(page, "#tab1");
        for (let n = 0; n < 2; n++) {
          await jump(page, "#hill");
          await page.waitForFunction(() => /[1-9]\d* draws/.test(document.querySelector("#hill-kept").textContent));
          const names = await page.locator("#hill-x, #hill-y").allInnerTexts();
          assert.ok(names.every(x => x) && names[0] !== names[1]);
          if (!n) await page.locator("#against").selectOption({ index: 3 });
          assert.equal(await page.locator("#solid").count(), 1);
        }
        // Work of one's own has no story.
        await press(page, "[data-act=home]");
        await press(page, "#mine");
        assert.equal(await page.locator("#story details").count(), 0);
      });

      it("lands on the section a link names", { path: "inside/#mams" }, async page => {
        await page.waitForFunction(() => document.querySelector("#steps-list tr") && document.querySelector("#sum-table tr"));
        await page.waitForTimeout(1500);
        const top = await page.evaluate(() => document.querySelector("#mams").getBoundingClientRect().top);
        assert.ok(top > -5 && top < 200, `${top}`);
      });

      it("opens an example from its link to the lab", { path: "lab/#example-8" }, async page => {
        await ready(page);
        assert.match(await model(page), /~/);
        assert.equal(await page.locator("#story details").count(), 1);
        assert.doesNotMatch(page.url(), /#example/);
      });

      it("keeps still when asked to: /examples/ and the hill in the lab", { path: "examples/" }, async page => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        // A reload while the workers load is an error in WebKit.
        await fitted(page);
        await page.reload();
        await fitted(page);
        await jump(page, "#hill");
        await page.waitForTimeout(900);
        const one = await shot(page, "#hill");
        await page.waitForTimeout(700);
        assert.equal(await shot(page, "#hill"), one);
        await page.locator("#open-lab").click();
        await page.waitForURL(/lab\/$/);
        await ready(page);
        await fit(page);
        await step(page, 5);
        await press(page, "#tab1");
        await jump(page, "#hill");
        await page.waitForTimeout(900);
        const two = await shot(page, "#hill");
        await page.waitForTimeout(700);
        assert.equal(await shot(page, "#hill"), two);
      });

      it("does without WebGL", { path: "examples/", before: () => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return kind === "webgl2" ? null : get.call(this, kind, ...rest); }; } }, async page => {
        await fitted(page);
        assert.ok(await page.locator(".scene .flat").isVisible());
        assert.ok(await page.locator("#hill").isHidden());
        await page.locator("#change").click();
        await page.waitForFunction(() => document.querySelectorAll("#keys thead th").length === 3, null, { timeout: 50_000 });
        for (const path of ["", "inside/"]) {
          await page.goto(site.url + path);
          await page.waitForFunction(() => document.querySelector(".scene[data-flat]"));
          assert.ok(await page.locator("#broken").isHidden());
        }
      });

      it("can be read at every width: /examples/", { path: "examples/" }, async page => {
        await fitted(page);
        await page.evaluate(() => (document.documentElement.style.scrollBehavior = "auto"));
        for (const [width, height] of [[1440, 900], [820, 1100], [390, 844], [360, 800]]) {
          await page.setViewportSize({ width, height });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}`);
          assert.ok(await page.evaluate(() => document.querySelector("#keys").scrollWidth <= document.querySelector("#keys").clientWidth));
          const end = await page.evaluate(() => document.documentElement.scrollHeight);
          for (let y = 0; y < end; y += height * 0.8) {
            await page.evaluate(y => scrollTo(0, y), y);
            assert.deepEqual(await faint(page), [], `${width} at ${Math.round(y)}`);
          }
        }
      });
    });
  });
}
