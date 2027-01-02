# Guide

Recipes for building on `ppl`. Each program here is a file in [`examples/src`](../../examples/src) that runs as it stands:

```sh
cd belief-portfolio
blood run examples.schools.main
```

- [Read a fit](#read-a-fit)
- [Know when not to trust it](#know-when-not-to-trust-it)
- [Predict what is missing](#predict-what-is-missing)
- [Compare two models](#compare-two-models)
- [Show progress, or run chains side by side](#show-progress-or-run-chains-side-by-side)
- [Mark mistakes in an editor](#mark-mistakes-in-an-editor)
- [Give a model a second table](#give-a-model-a-second-table)
- [Check that the model can find the truth](#check-that-the-model-can-find-the-truth)
- [Plan spending](#plan-spending)
- [Bring your own sampler](#bring-your-own-sampler)
- [Run it in a browser](#run-it-in-a-browser)

## Read a fit

`ppl.fit` returns a `Fit`. Its summaries are in the order of `fit.model.labels`, and a label is the name from the model with the group in brackets: `tau`, `theta[A]`.

| You want | Ask for |
| --- | --- |
| A table to print | `fit.table()` |
| One quantity's mean, sd and 94% range | `fit.summary("tau")` |
| Its draws, to work with | `fit.draws(k)`, with `k` from `fit.find("tau")` |
| The chance that it is above zero | Count the draws that are |
| Columns the model never used | `fit.model.unused`, where a misspelled outcome turns up |
| What became of blank cells | `fit.model.notes` |

For a difference between two quantities, subtract their draws one by one. Don't compare two ranges by eye: the quantities may be correlated.

## Know when not to trust it

`fit.warnings()` is empty when the sampler checks pass: no divergences, every R-hat below 1.01, and at least 400 effective draws for every quantity. Show the warnings wherever you show the numbers.

Passing means the sampling worked. It says nothing about whether the model is right. Three things to try when it doesn't pass:

1. Add `noncentered` to group effects. `ppl.rewrite.easier` tries this and similar changes for you.
2. Move `target` from 0.9 towards 1. Smaller steps, fewer divergences, more time.
3. Turn on `local`, which lets the step shrink where the path gets rough.

```blood
let careful = ppl.Options { settings: ppl.nuts.Settings { choose: true, target: 0.99, draws: 2000 } }
```

Settings you write out start from the plain defaults, so `choose: true` has to be said again.

## Predict what is missing

Leave an outcome blank and it is predicted. Rows added at the end are a forecast.

<!-- example: forecast -->
```blood
/// Fill in blank outcomes. The last two weeks have no sales yet. The data are simulated.
namespace examples.forecast

const MODEL: str = r#"
start ~ normal(0, 50)
growth ~ normal(0, 10)
noise ~ half_normal(5)
sales ~ normal(start + growth * week, noise)
"#

const DATA: str = "week,sales\n1,12\n2,15\n3,17\n4,21\n5,22\n6,26\n7,\n8,\n"

pub fn main() fails { std.sys.IoError, std.Malformed, ppl.Bad } {
    provide { std.sys.Host } {
        let fit = ppl.fit(MODEL, DATA, ppl.Options {})?
        for f in fit.forecasts() {
            std.sys.Stdio.write_out("Row ${f.row + 1}: ${std.text.fmt_f64_fixed(f.mean, 1)} (${std.text.fmt_f64_fixed(f.low, 1)} to ${std.text.fmt_f64_fixed(f.high, 1)})\n")?
        }
    }
}
```
<!-- end -->

## Compare two models

`fit.score()` estimates how well a model predicts each value when that value is left out. Only compare models of the same values of the same outcome. A gap smaller than a couple of its standard errors says little.

<!-- example: compare -->
```blood
/// Which of two models predicts better? The data are simulated, from a straight line.
namespace examples.compare

const LINE: str = r#"
a ~ normal(0, 10)
b ~ normal(0, 10)
s ~ half_normal(5)
y ~ normal(a + b * x, s)
"#

const FLAT: str = r#"
a ~ normal(0, 10)
s ~ half_normal(5)
y ~ normal(a, s)
"#

const DATA: str = "x,y\n1,2.1\n2,3.9\n3,6.2\n4,7.9\n5,10.1\n6,11.8\n7,14.2\n8,15.9\n"

pub fn main() fails { std.sys.IoError, std.Malformed, ppl.Bad } {
    provide { std.sys.Host } {
        let .Some(line) = ppl.fit(LINE, DATA, ppl.Options {})?.score() else { return }
        let .Some(flat) = ppl.fit(FLAT, DATA, ppl.Options {})?.score() else { return }
        let (gap, error) = ppl.loo.apart(line.each, flat.each)
        let weights = ppl.loo.stacked([line.each.clone(), flat.each.clone()])
        std.sys.Stdio.write_out("The line is ahead by ${std.text.fmt_f64_fixed(gap, 1)}, give or take ${std.text.fmt_f64_fixed(error, 1)}.\n")?
        std.sys.Stdio.write_out("Its share of a blend is ${std.text.fmt_f64_fixed(weights[0], 2)}.\n")?
    }
}
```
<!-- end -->

`score.shapes` says how far to trust each value's number. Above `score.limit`, that one row pulls too hard on the fit for this shortcut to work.

## Show progress, or run chains side by side

A chain is moved one step at a time with `Sampler.advance`, so you can draw a progress bar or stop early.

<!-- example: progress -->
```blood
/// Move one chain at a time and look in on the way, as a progress bar would.
namespace examples.progress

const MODEL: str = "mu ~ normal(0, 10)\ns ~ half_normal(5)\ny ~ normal(mu, s)\n"

pub fn main() fails { std.sys.IoError, std.Malformed, ppl.Bad } {
    provide { std.sys.Host } {
        let data = "y\n1\n2\n3\n2\n4\n"
        let model = ppl.compile(MODEL, data)?
        let options = ppl.Options { chains: 2 }
        let runs: Vec<ppl.nuts.Run> = []
        let all = options.settings.warmup + options.settings.draws
        for i in 0..options.chains {
            // Every chain gets a model of its own.
            if i > 0 { model = ppl.compile(MODEL, data)? }
            let .Some(chain) = ppl.nuts.start(mut model, options.chain(i)) else { return }
            let here: Vec<f64> = []
            while chain.advance(mut model) {
                if chain.done % 500 != 0 { continue }
                here.clear()
                chain.now(mut model, mut here)
                std.sys.Stdio.write_out("chain ${i + 1}: ${chain.done} of $all, ${model.labels[0]} is now ${std.text.fmt_f64_fixed(here[0], 2)}\n")?
            }
            runs.push(chain.finish())
        }
        let fit = ppl.gather(move model, move runs)?
        if fit.summary("mu") is .Some(s) { std.sys.Stdio.write_out("mu: ${std.text.fmt_f64_fixed(s.mean, 2)}, R-hat ${std.text.fmt_f64_fixed(s.rhat, 3)}\n")? }
    }
}
```
<!-- end -->

Chains need nothing from each other. To run them at once, give each worker its own `ppl.compile` and `options.chain(i)`, bring the `Run`s back in order, and put them together with `ppl.gather`. The result is the same as `ppl.fit`, draw for draw.

## Fit more data than a browser could

`ppl.fit` takes up to 5,000,000 rows and 20,000 parameters. `ppl.compile` and the other functions that take a model one step at a time keep to what a browser can carry, unless you say otherwise:

```blood
let bounds = ppl.Bounds.roomy()
let model = ppl.compile_within(source, data, false, bounds)?
```

Give every chain's model the same bounds. `ppl.review_within`, `ppl.prepare_within`, `ppl.recover.begin_within`, `ppl.rewrite.easier_within` and `ppl.budget_within` take them too. To go past the roomy ones, set a field, as in `ppl.Bounds { rows: 20000000, ..ppl.Bounds.roomy() }`. The [limits](language.md#limits) are listed with the language, and [what things cost](math.md#what-it-costs) says what to expect.

## Fit a smooth curve

Use `hsgp`. Then check that the length it found is one the approximation is good for:

```blood
let fit = ppl.fit("s ~ half_normal(2)\nl ~ lognormal(1, 0.5)\nf[t] ~ hsgp(matern52(s, l))\nn ~ half_normal(1)\ny ~ normal(f[t], n)", data, ppl.Options {})?
for note in fit.model.notes { std.sys.Stdio.write_out("$note\n")? }
if fit.summary("l") is .Some(l) { std.sys.Stdio.write_out("length: ${l.low} to ${l.high}\n")? }
```

The note reads like "f is close to the exact curve for lengths from 1.32 to 4.88." If the length runs past either end, change the [waves or the reach](math.md#hsgp) and fit again. Give the length a prior that stays off zero, such as `lognormal` or `inv_gamma`: lengths shorter than the gap between neighbours all fit equally well.

## Mark mistakes in an editor

`ppl.compile` stops at the first mistake. `ppl.review` carries on and lists them all, with a fix where it can think of one. Call it only when a model doesn't compile.

<!-- example: review -->
```blood
/// Find everything wrong with a model, as an editor would.
namespace examples.review

const MODEL: str = "a ~ normall(0, 1)\ny ~ normal(a, noise)\n"

pub fn main() fails { std.sys.IoError, std.Malformed, ppl.Bad } {
    provide { std.sys.Host } {
        for f in ppl.review(MODEL, "y\n1\n2\n").flaws {
            std.sys.Stdio.write_out("line ${f.line}, column ${f.col}: ${f.message}\n")?
            if f.fix.len() > 0 { std.sys.Stdio.write_out("    try: ${f.fix}\n")? }
        }
    }
}
```
<!-- end -->

For completing words, `ppl.words()` lists the language with a description of each.

## Give a model a second table

Some data come at their own length, such as four experiments beside two years of weekly sales. Put the second table behind the first and name its columns with a dot:

```blood
let data = "${sales}${ppl.enclose("tests", lift_tests, "")}"
```

```
tests.lift ~ normal(effect[tests.region], tests.error)
```

Each test then counts once. Joining them to the weekly rows would count each one dozens of times.

## Check that the model can find the truth

Draw a truth from the fit, simulate data from it, fit those, and see where the truth ranks among the new draws. Over many rounds the ranks should be spread evenly. If they pile up, the sampler is missing something.

<!-- example: recover -->
```blood
/// Can this model find the truth? Draw it, simulate from it, fit that, and see where it lands.
namespace examples.recover

const MODEL: str = "mu ~ normal(0, 2)\ns ~ half_normal(2)\ny ~ normal(mu, s)\n"

pub fn main() fails { std.sys.IoError, std.Malformed, ppl.Bad } {
    provide { std.sys.Host } {
        let plan = ppl.nuts.Settings { draws: 400, warmup: 300 }
        let .Some(rounds) = ppl.recover.begin(MODEL, "y\n1\n2\n3\n2\n4\n", plan, 200)? else { return }
        // Ranks should be spread evenly from 0 to 1. Here, count how many fall in each fifth.
        let bins: Vec<u64> = Vec.filled<u64>(5, 0)
        while rounds.next() is .Some(r) {
            bins[std.num.min(4, (r.ranks[0] * 5.0).to_u64())] += 1
        }
        std.sys.Stdio.write_out("mu:")?
        for b in bins { std.sys.Stdio.write_out(" $b")? }
        std.sys.Stdio.write_out("\n")?
    }
}
```
<!-- end -->

## Plan spending

`ppl.budget` finds the split of the same money that the model expects most from.

<!-- example: budget -->
```blood
/// Split the same money better between two channels. The data are simulated.
namespace examples.budget

const MODEL: str = r#"
base ~ normal(20, 10)
tv_gain ~ half_normal(20)
ads_gain ~ half_normal(20)
tv_half ~ half_normal(20)
ads_half ~ half_normal(20)
noise ~ half_normal(3)
sales ~ normal(base + tv_gain * tv / (tv + tv_half) + ads_gain * ads / (ads + ads_half), noise)
"#

const DATA: str = "tv,ads,sales\n20,1,35.6\n25,3,40.1\n30,2,38.7\n10,4,40.8\n40,5,44.9\n5,2,35.1\n35,1,36.6\n15,6,44.0\n50,3,41.5\n8,5,41.4\n45,2,39.6\n12,1,34.1\n"

pub fn main() fails { std.sys.IoError, std.Malformed, ppl.Bad } {
    provide { std.sys.Host } {
        let plan = ppl.Options {}.chain(0)
        let .Some(money) = ppl.budget(MODEL, DATA, "sales", ["tv", "ads"], plan)? else { return }
        // The same total, with each channel free to move by up to half.
        let best = money.best(1.0, 0.5)
        std.sys.Stdio.write_out("tv x${std.text.fmt_f64_fixed(best.dials[0], 2)}, ads x${std.text.fmt_f64_fixed(best.dials[1], 2)}\n")?
        std.sys.Stdio.write_out("adds ${std.text.fmt_f64_fixed(best.gain, 1)} (${std.text.fmt_f64_fixed(best.low, 1)} to ${std.text.fmt_f64_fixed(best.high, 1)}), better with a chance of ${std.text.fmt_f64_fixed(best.sure, 2)}\n")?
    }
}
```
<!-- end -->

It is only as good as what the model says causes what. Spend moves by the same share in every row, and carryover after the last row isn't counted.

## Bring your own sampler

`graph.gradient` gives the log density and its slopes at any position, which is all most methods need. Positions are on a scale without limits: a standard deviation is moved as its logarithm, and the density already allows for that.

<!-- example: sampler -->
```blood
/// Bring your own sampler: a plain random walk that uses only the log density of the model.
namespace examples.sampler

pub fn main() fails { std.sys.IoError, std.Malformed, ppl.Bad } {
    provide { std.sys.Host } {
        let model = ppl.compile("mu ~ normal(0, 2)\ny ~ normal(mu, 3)\n", "y\n1\n2\n3\n2\n4\n")?
        let rng = ppl.nuts.Rng.new(1)
        let q = Vec.filled<f64>(model.graph.size, 0.0)
        let slope = Vec.filled<f64>(model.graph.size, 0.0)
        let here = model.graph.gradient(q, mut slope)
        let values: Vec<f64> = []
        let sum: f64 = 0.0
        for _ in 0..20000u64 {
            let next = q.clone()
            for i in 0..next.len() { next[i] += 2.0 * rng.normal() }
            let there = model.graph.gradient(next, mut slope)
            if std.f64.ln(rng.uniform()) < there - here {
                q = move next
                here = there
            }
            // The position is on the sampler's own scale. This turns it into the model's quantities, in the order of `labels`.
            values.clear()
            model.report(q, mut values)
            sum += values[0]
        }
        std.sys.Stdio.write_out("${model.labels[0]}: ${std.text.fmt_f64_fixed(sum / 20000.0, 2)}\n")?
    }
}
```
<!-- end -->

Discrete parameters that are sampled are not part of the position, so this is for models without them.

## Run it in a browser

The package uses no files, clock, network or randomness from outside, so it compiles to WebAssembly as it is. Blood Draw's own page is built this way: [`lab-web`](../../lab-web/src/labweb.blood) is the edge between the two, [`worker.js`](../../site/lab/worker.js) runs one chain in each worker, and [`build.sh`](../../build.sh) is the whole build. Keep its `--opt 1`: Blood warns that some versions of clang miscompile loops above that.
