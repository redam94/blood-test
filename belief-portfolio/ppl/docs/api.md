# API reference

Every type and function you can rely on, written from the source. Anything else that is public is there for the package's own files and may change without notice.

- [Fit a model](#fit-a-model): [`fit`](#pplfit), [`Options`](#pploptions), [`Bounds`](#pplbounds), [`Bounds.roomy`](#pplboundsroomy), [`Options.chain`](#pploptionschain), [`Fit`](#pplfit-1), [`Fit.warnings`](#pplfitwarnings), [`Fit.table`](#pplfittable), [`Fit.summary`](#pplfitsummary), [`Fit.draws`](#pplfitdraws), [`Fit.find`](#pplfitfind), [`Fit.divergences`](#pplfitdivergences), [`Fit.forecasts`](#pplfitforecasts), [`Fit.score`](#pplfitscore), [`Forecast`](#pplforecast), [`gather`](#pplgather), [`Bad`](#pplbad)
- [Compile a model](#compile-a-model): [`compile`](#pplcompile), [`compile_prior`](#pplcompile_prior), [`compile_within`](#pplcompile_within), [`Model`](#pplmodel), [`Model.report`](#pplmodelreport), [`Model.simulate`](#pplmodelsimulate), [`Model.outline`](#pplmodeloutline), [`Record`](#pplrecord), [`Record.width`](#pplrecordwidth), [`Spot`](#pplspot), [`enclose`](#pplenclose), [`sources_of`](#pplsources_of)
- [Check and describe a model](#check-and-describe-a-model): [`review`](#pplreview), [`review_within`](#pplreview_within), [`Review`](#pplreview-1), [`Flaw`](#pplflaw), [`Piece`](#pplpiece), [`Stand`](#pplstand), [`words`](#pplwords), [`head`](#pplhead), [`nearest`](#pplnearest), [`find_word`](#pplfind_word)
- [Run chains](#run-chains): [`nuts.Settings`](#pplnutssettings), [`nuts.run`](#pplnutsrun), [`nuts.start`](#pplnutsstart), [`nuts.Sampler`](#pplnutssampler), [`nuts.Sampler.advance`](#pplnutssampleradvance), [`nuts.Sampler.now`](#pplnutssamplernow), [`nuts.Sampler.place`](#pplnutssamplerplace), [`nuts.Sampler.worked`](#pplnutssamplerworked), [`nuts.Sampler.finish`](#pplnutssamplerfinish), [`nuts.Run`](#pplnutsrun-1), [`nuts.Rng`](#pplnutsrng), [`nuts.Rng.new`](#pplnutsrngnew), [`nuts.Rng.uniform`](#pplnutsrnguniform), [`nuts.Rng.normal`](#pplnutsrngnormal)
- [Bring your own sampler](#bring-your-own-sampler): [`graph.Graph`](#pplgraphgraph), [`graph.Graph.gradient`](#pplgraphgraphgradient)
- [Summaries and convergence](#summaries-and-convergence): [`diagnose.summarize`](#ppldiagnosesummarize), [`diagnose.Summary`](#ppldiagnosesummary), [`diagnose.quantile`](#ppldiagnosequantile)
- [Check the model against the data](#check-the-model-against-the-data): [`Site`](#pplsite), [`Site.measure`](#pplsitemeasure), [`Site.shown`](#pplsiteshown), [`STATS`](#pplstats), [`BINS`](#pplbins), [`FITTED`](#pplfitted), [`MAX_FITTED`](#pplmax_fitted), [`MAX_PREDICTED`](#pplmax_predicted), [`dist.Support`](#ppldistsupport), [`recover.begin`](#pplrecoverbegin), [`recover.begin_within`](#pplrecoverbegin_within), [`recover.Rounds`](#pplrecoverrounds), [`recover.Rounds.next`](#pplrecoverroundsnext), [`recover.Round`](#pplrecoverround), [`recover.why`](#pplrecoverwhy)
- [Compare models](#compare-models): [`loo.score`](#ppllooscore), [`loo.Score`](#ppllooscore-1), [`loo.apart`](#ppllooapart), [`loo.stacked`](#pplloostacked), [`loo.nudged`](#pplloonudged), [`loo.sensitivity`](#pplloosensitivity), [`MAX_POINTS`](#pplmax_points)
- [Find an easier form](#find-an-easier-form): [`rewrite.easier`](#pplrewriteeasier), [`rewrite.easier_within`](#pplrewriteeasier_within), [`rewrite.Easier`](#pplrewriteeasier-1), [`rewrite.worth`](#pplrewriteworth)
- [Plan spending](#plan-spending): [`budget`](#pplbudget), [`budget_within`](#pplbudget_within), [`Budget`](#pplbudget-1), [`Budget.best`](#pplbudgetbest), [`Spend`](#pplspend), [`Budget.curves`](#pplbudgetcurves), [`CURVE`](#pplcurve), [`expected`](#pplexpected)
- [Clean data](#clean-data): [`prepare`](#pplprepare), [`prepare_with`](#pplprepare_with), [`prepare_within`](#pplprepare_within), [`Cleaned`](#pplcleaned), [`Cleaned.further`](#pplcleanedfurther), [`Cleaned.further_with`](#pplcleanedfurther_with), [`Done`](#ppldone), [`Sheet`](#pplsheet), [`Sheet.csv`](#pplsheetcsv), [`Sheet.find`](#pplsheetfind), [`Sheet.numbers`](#pplsheetnumbers), [`Sheet.concerns`](#pplsheetconcerns), [`Concern`](#pplconcern), [`Other`](#pplother), [`table_name`](#ppltable_name), [`first_aid`](#pplfirst_aid), [`live_steps`](#ppllive_steps), [`quoted`](#pplquoted), [`is_blank`](#pplis_blank), [`formulas`](#pplformulas)

## Fit a model

Start here. One call compiles, samples and summarises.

### ppl.fit

```blood
fn fit(src: str, csv: str, options: Options) -> Fit fails { Bad }
```

Compile a model, run every chain and summarise.

Fails with `Bad` if the model or the data can't be read, if the options make no sense, or if no starting point has a finite
density. A fit that comes back is not yet a fit to trust: read `Fit.warnings` first.

Source: [`fit.blood`](../src/fit.blood)

### ppl.Options

```blood
struct Options {
    // Chains, run one after another. Use at least two, because R-hat compares them.
    pub chains: u64 = 4
    // What every chain does. Its `seed` is where the chains' own seeds come from. See `Options.chain`.
    pub settings: ppl.nuts.Settings = ppl.nuts.Settings { choose: true }
    // Leave the observed values out, so that only the priors speak.
    pub prior: bool = false
    // How big the model and its data may be.
    pub bounds: Bounds = Bounds.roomy()
}
```

How to run a fit. `ppl.Options {}` gives the lab's own defaults.

Source: [`fit.blood`](../src/fit.blood)

### ppl.Bounds

```blood
struct Bounds {
    // Rows in a table.
    pub rows: u64 = 200000
    // Columns in a table.
    pub columns: u64 = 200
    // Numbers the model may keep at once, its values for every row included. Each takes 8 bytes, and 8 more for its slope.
    pub cells: u64 = 20000000
    // The side of a covariance matrix that is factored at every step, and so the distinct inputs of `gp` and `kernel`. The
    // time grows with its cube.
    pub exact: u64 = 100
    // Parameters the sampler moves. Discrete ones are counted apart and have the same limit.
    pub parameters: u64 = 500
    // Groups in a column, and the length of a vector or a list.
    pub levels: u64 = 500
    // Columns or effects in one `multi_normal`, and the side of an `lkj`, `wishart` or `inv_wishart` matrix.
    pub together: u64 = 10
    // Entries a worked-out quantity may have and still be listed among the results.
    pub listed: u64 = 500
    // Characters in a model.
    pub source: u64 = 20000
    // Blank outcomes to predict. Later ones are left out of `Fit.forecasts`. With more blanks than this, changing it changes the
    // simulated outcomes too, though never the draws of the parameters.
    pub predicted: u64 = 200
    // Observed values to follow one by one for `Fit.score`. With more than this there is no score.
    pub points: u64 = 5000
}
```

The sizes a model and its data are allowed, so that a slip is refused with a message instead of running out of memory.

`ppl.Bounds {}` is what a browser tab can carry, and what `ppl.compile` uses. `ppl.Bounds.roomy()` is what `ppl.fit` uses.
To go further, set a field: `ppl.Bounds { exact: 2000, ..ppl.Bounds.roomy() }`.

Source: [`bounds.blood`](../src/bounds.blood)

### ppl.Bounds.roomy

```blood
fn Bounds.roomy() -> Bounds
```

Room for a computer with a few gigabytes of memory to spare.

Source: [`bounds.blood`](../src/bounds.blood)

### ppl.Options.chain

```blood
fn Options.chain(o: Options, i: u64) -> ppl.nuts.Settings
```

The settings for chain `i`, counted from 0, each with a seed of its own.

The seeds are the ones Blood Draw's lab uses, so the same model, data and settings give the same draws here as there.

Source: [`fit.blood`](../src/fit.blood)

### ppl.Fit

```blood
struct Fit {
    // The compiled model. Its `labels`, `notes` and `unused` say what was fitted and what was left out.
    pub model: Model
    // One for each chain, in order.
    pub runs: Vec<ppl.nuts.Run>
    // One for each of `model.labels`, in the same order, over all chains.
    pub summaries: Vec<ppl.diagnose.Summary>
}
```

A finished fit: every chain, and a summary of each quantity.

Source: [`fit.blood`](../src/fit.blood)

### ppl.Fit.warnings

```blood
fn Fit.warnings(f: Fit) -> Vec<str>
```

Reasons not to trust the numbers yet, in words. Empty if the sampler checks pass.

They pass when nothing diverged, every R-hat is under 1.01 and every quantity has 400 effective draws or more. That says
the sampling worked. It doesn't say the model is right. After a quick look only its own check counts: a Pareto k of 0.7 or
more means the approximation missed.

Source: [`fit.blood`](../src/fit.blood)

### ppl.Fit.table

```blood
fn Fit.table(f: Fit) -> str
```

A plain table of every quantity, for a terminal or a log.

Source: [`fit.blood`](../src/fit.blood)

### ppl.Fit.summary

```blood
fn Fit.summary(f: Fit, label: str) -> Option<ppl.diagnose.Summary>
```

The summary of one quantity, by its full name.

Source: [`fit.blood`](../src/fit.blood)

### ppl.Fit.draws

```blood
fn Fit.draws(f: Fit, k: u64) -> Vec<f64>
```

Every draw of quantity `k`, one chain after another.

Source: [`fit.blood`](../src/fit.blood)

### ppl.Fit.find

```blood
fn Fit.find(f: Fit, label: str) -> Option<u64>
```

Where a quantity is among `model.labels`, by its full name, such as `tau` or `theta[A]`.

Source: [`fit.blood`](../src/fit.blood)

### ppl.Fit.divergences

```blood
fn Fit.divergences(f: Fit) -> u64
```

Draws that diverged, over all chains. Any at all means a part of the posterior may have been missed.

Source: [`fit.blood`](../src/fit.blood)

### ppl.Fit.forecasts

```blood
fn Fit.forecasts(f: Fit) -> Vec<Forecast>
```

Predictions for the blank outcomes, in the order of the data, at most `Bounds.predicted` of them.

Source: [`fit.blood`](../src/fit.blood)

### ppl.Fit.score

```blood
fn Fit.score(f: Fit) -> Option<ppl.loo.Score>
```

How well the fit predicts each observed value when that value is left out, for comparing models of the same outcomes.

Nothing when values can't be left out one at a time. `model.outline().why` then says why. Entry `i` of the score is about
`model.outline().spots[i]`.

Source: [`fit.blood`](../src/fit.blood)

### ppl.Forecast

```blood
struct Forecast {
    // The outcome's column.
    pub name: str
    // Its data row, counted from 0.
    pub row: u64
    // The mean of its draws.
    pub mean: f64
    // Ends of the central 94% interval.
    pub low: f64
    pub high: f64
}
```

A blank outcome that the model predicts.

Source: [`fit.blood`](../src/fit.blood)

### ppl.gather

```blood
fn gather(move m: Model, move runs: Vec<ppl.nuts.Run>) -> Fit fails { Bad }
```

Make a fit out of chains that were run elsewhere, such as one in each of several workers.

Every run has to come from the same model, data and number of draws. Fails if their sizes don't match.

Source: [`fit.blood`](../src/fit.blood)

### ppl.Bad

```blood
struct Bad {
    // True when the fault is in the data rather than the model.
    pub data: bool
    // Where it went wrong, both counted from 1.
    pub line: u64
    pub col: u64
    // What went wrong, in plain words.
    pub message: str
}
```

Why something failed: where it went wrong, and what to do about it. Everything in the package that fails, fails with this.

Source: [`table.blood`](../src/table.blood)

## Compile a model

Turn text into something that can be sampled, or find out why it can't be.

### ppl.compile

```blood
fn compile(src: str, csv: str) -> Model fails { Bad }
```

Read a model and its data. Fails with the first thing that is wrong, and says where.

`csv` has names in its first row, separated by commas or tabs. Pass `""` for a model without data. Sources that the model
reads at their own length go behind the main table, each wrapped by `ppl.enclose`.

Source: [`model.blood`](../src/model.blood)

### ppl.compile_prior

```blood
fn compile_prior(src: str, csv: str) -> Model fails { Bad }
```

Read a model and leave the observed values out, so that sampling it shows what the priors alone expect.

Source: [`model.blood`](../src/model.blood)

### ppl.compile_within

```blood
fn compile_within(src: str, csv: str, prior: bool, bounds: Bounds) -> Model fails { Bad }
```

Read a model with other limits on its size. `prior` leaves the observed values out, as `ppl.compile_prior` does.

See `ppl.Bounds`. Nothing else about the model changes: with the same seed it gives the same draws under any limits.

Source: [`model.blood`](../src/model.blood)

### ppl.Model

```blood
struct Model {
    // The log density and its slopes. `graph.size` is how many numbers the sampler moves, and `graph.gradient` scores a position.
    // The rest of it is the engine's own business and may change.
    pub graph: ppl.graph.Graph
    // A name for every number a draw reports, such as `theta[Choate]`.
    pub labels: Vec<str>
    // How many rows the main table has.
    pub rows: u64
    // How many observed statements there are. Zero means the data is never used.
    pub observed: u64
    // Columns the model never mentions. A misspelled outcome shows up here.
    pub unused: Vec<str>
    // What becomes of the blanks in the data, in words.
    pub notes: Vec<str>
    // The observed statements, ready to simulate.
    pub sites: Vec<Site>
    // How many values the discrete parameters hold.
    pub discrete: u64
    // Places where one series runs on into the next, with a cure for each.
    pub leaks: Vec<Flaw>
    // What it says, statement by statement, for drawing it as a graph.
    pub pieces: Vec<Piece>
    // The functions it defines, each with its inputs.
    pub functions: Vec<str>
    // Why outcomes simulated from it can't stand in for the real ones, if they can't. See `ppl.recover`.
    pub lonely: str
    // The sizes it was compiled with.
    pub bounds: Bounds = Bounds {}
    // and private fields
}
```

A compiled model with its data, ready to sample. It knows nothing about chains: `ppl.nuts` moves through it.

Source: [`model.blood`](../src/model.blood)

### ppl.Model.report

```blood
fn Model.report(mut m: Model, q: [f64], mut out: Vec<f64>)
```

Write every reported quantity at position `q` to the end of `out`, in the order of `labels`.

`q` is on the sampler's own scale, where every number is free to go anywhere. `out` is not cleared first.

Source: [`model.blood`](../src/model.blood)

### ppl.Model.simulate

```blood
fn Model.simulate(m: Model, mut r: ppl.nuts.Rng, mut out: Vec<Vec<f64>>)
```

Simulate every observed statement at the parameters last reported, blanks included.

`out` gets one list for each entry of `sites`.

Source: [`predict.blood`](../src/predict.blood)

### ppl.Model.outline

```blood
fn Model.outline(m: Model) -> Record
```

What is recorded about each observed value, or why nothing is.

Source: [`pointwise.blood`](../src/pointwise.blood)

### ppl.Record

```blood
struct Record {
    // What each record has a number for, in order.
    pub spots: Vec<Spot> = []
    // Why values can't be left out one at a time, when they can't.
    pub why: str = ""
    // Whether any prior is made of plain numbers, so that it can be made weaker or stronger.
    pub prior: bool = false
    // Whether anything is recorded at all.
    pub on: bool = false
}
```

What a chain records beside its draws: the log prior, the log likelihood, then one number per spot.

Source: [`pointwise.blood`](../src/pointwise.blood)

### ppl.Record.width

```blood
fn Record.width(r: Record) -> u64
```

How many numbers one record holds. 0 when nothing is recorded.

Source: [`pointwise.blood`](../src/pointwise.blood)

### ppl.Spot

```blood
struct Spot {
    // The statement, by its first column's place in `sites`, and the data row counted from 0.
    pub site: u64
    pub row: u64
}
```

One thing to leave out: a value, or a row of columns modelled together.

Source: [`pointwise.blood`](../src/pointwise.blood)

### ppl.enclose

```blood
fn enclose(name: str, csv: str, trouble: str) -> str
```

The text to put behind the main table's for a source, or for one that can't be read yet and why.

Source: [`beside.blood`](../src/beside.blood)

### ppl.sources_of

```blood
fn sources_of(src: str) -> Vec<str>
```

The names of the sources a model reads from, whether or not they exist.

Source: [`beside.blood`](../src/beside.blood)

## Check and describe a model

For editors: every mistake at once, where it is, and what the model says piece by piece.

### ppl.review

```blood
fn review(src: str, csv: str) -> Review
```

Read a model that doesn't compile, and list what is wrong with it. A line that builds on a broken one
is passed over, so that each mistake is told once.

Source: [`outline.blood`](../src/outline.blood)

### ppl.review_within

```blood
fn review_within(src: str, csv: str, asked: Bounds) -> Review
```

The same, with other limits on size. See `ppl.Bounds`.

Source: [`outline.blood`](../src/outline.blood)

### ppl.Review

```blood
struct Review {
    // What could be read of the model.
    pub pieces: Vec<Piece> = []
    // What is wrong with it, up to 12 at once.
    pub flaws: Vec<Flaw> = []
    // The model's own functions, with their inputs.
    pub functions: Vec<str> = []
}
```

Everything there is to say about a model that may not compile.

Source: [`outline.blood`](../src/outline.blood)

### ppl.Flaw

```blood
struct Flaw {
    // Whether it is in the data and not in the model.
    pub data: bool = false
    pub line: u64
    pub col: u64
    pub end: u64
    pub message: str
    pub fix: str = ""
}
```

Something wrong at one place, counting lines, columns and bytes from 1. `fix` replaces what is there.

Source: [`outline.blood`](../src/outline.blood)

### ppl.Piece

```blood
struct Piece {
    // What it is called.
    pub name: str
    pub stand: Stand
    // The name of its distribution, for something drawn at random.
    pub dist: str = ""
    // What the model says on its right side.
    pub rule: str = ""
    // What there is one of it for: a grouping column, or "row". Empty for something there is one of.
    pub plate: str = ""
    pub copies: u64 = 1
    // The size of each one, if it is a vector or a matrix.
    pub size: str = ""
    // The line it is on, and the names it depends on.
    pub line: u64 = 0
    pub from: Vec<str> = []
}
```

One quantity in a model, and what it hangs on.

Source: [`outline.blood`](../src/outline.blood)

### ppl.Stand

```blood
enum Stand {
    // A column that is only read.
    Data,
    // A parameter with a prior.
    Parameter,
    // A parameter that is a whole number.
    Whole,
    // An outcome.
    Observed,
    // Worked out from the rest.
    Derived,
    // A likelihood of the model's own.
    Term,
}
```

What a quantity in a model is.

Source: [`outline.blood`](../src/outline.blood)

### ppl.words

```blood
fn words() -> Vec<(str, str, bool)>
```

The language's own words: how to write each one, what it is for, and whether it is a distribution.

Source: [`outline.blood`](../src/outline.blood)

### ppl.head

```blood
fn head(usage: str) -> str
```

A word before its bracket.

Source: [`outline.blood`](../src/outline.blood)

### ppl.nearest

```blood
fn nearest(word: str, among: [str]) -> str
```

The word most like this one, if any is close enough to be what was meant.

Source: [`outline.blood`](../src/outline.blood)

### ppl.find_word

```blood
fn find_word(src: str, line: u64, word: str) -> (u64, u64, u64)
```

Where a word is: its line, and where it starts and ends there. A statement can go over several lines, so
if the word isn't on the line it is said to be on, this looks at the ones below and then above, nearest first.
The end is 0 if it is nowhere.

Source: [`outline.blood`](../src/outline.blood)

## Run chains

For running chains side by side, or looking in on one.

### ppl.nuts.Settings

```blood
struct Settings {
    // Where the chain's random numbers come from. The same seed, model and data give the same draws. Give every chain its own.
    pub seed: u64 = 1
    // Transitions spent finding the posterior and tuning the steps. They are thrown away.
    pub warmup: u64 = 500
    // Draws kept after warm-up.
    pub draws: u64 = 1000
    // The share of steps to accept, between 0 and 1. Closer to 1 takes smaller steps: slower, with fewer divergences.
    pub target: f64 = 0.9
    // Use WALNUTS: let the step shrink where the path gets rough. Worth trying on a funnel that can't be rewritten.
    pub local: bool = false
    // Learn directions the posterior is long or thin in, as well as a scale for each coordinate.
    pub joint: bool = false
    // Start with a scale for each coordinate, and go over to directions if they prove better on the way.
    pub choose: bool = false
    // Use MAMS: keep one speed and only change direction. An experiment, and rarely the better choice here.
    pub micro: bool = false
    // Skip the sampling and draw from the closest normal instead (Pathfinder). See `Run.reach` for whether it can be trusted.
    // It works only for models without sampled discrete parameters.
    pub quick: bool = false
    // Doublings allowed for each path, up to 10. Each one can double its length.
    pub depth: u64 = DEPTH
    // How many transitions after warm-up to keep the whole path of, for drawing. See `Run.path`.
    pub traced: u64 = 0
}
```

What one chain does. The defaults are plain NUTS: 500 steps of warm-up, then 1,000 draws.

`ppl.Options {}` also turns on `choose`, as the lab does.

Source: [`nuts.blood`](../src/nuts.blood)

### ppl.nuts.run

```blood
fn run(mut m: ppl.Model, move s: Settings) -> Option<Run>
```

Run one chain from start to end. Nothing for the reasons `start` gives. Compile the model anew for every chain, as there.

Source: [`nuts.blood`](../src/nuts.blood)

### ppl.nuts.start

```blood
fn start(mut m: ppl.Model, move s: Settings) -> Option<Sampler>
```

Get one chain ready without running it. Nothing if no starting point has a finite density, or if a quick look isn't possible.

Call `Sampler.advance` until it returns false, then `Sampler.finish`. Compile the model anew for every chain: it remembers a
little of the last one, and the draws would not repeat exactly.

Source: [`nuts.blood`](../src/nuts.blood)

### ppl.nuts.Sampler

```blood
struct Sampler {
    // What the chain has gathered so far. `Sampler.finish` hands it over.
    pub out: Run
    // With `choose`, whether the directions have been taken up, and the diverged steps since.
    pub turned: bool = false
    // Transitions made, warm-up included.
    pub done: u64 = 0
    // and private fields
}
```

One chain in progress, so that whoever runs it can look in on the way.

Source: [`nuts.blood`](../src/nuts.blood)

### ppl.nuts.Sampler.advance

```blood
fn Sampler.advance(mut a: Sampler, mut m: ppl.Model) -> bool
```

Make one transition. Returns false once there is nothing left to do.

Source: [`nuts.blood`](../src/nuts.blood)

### ppl.nuts.Sampler.now

```blood
fn Sampler.now(a: Sampler, mut m: ppl.Model, mut out: Vec<f64>)
```

Write what the chain reports where it stands now to the end of `out`, in the order of `Model.labels`. `out` is not cleared first.

Source: [`nuts.blood`](../src/nuts.blood)

### ppl.nuts.Sampler.place

```blood
fn Sampler.place(a: Sampler) -> Vec<f64>
```

Where the chain is now, on the scale the sampler moves on. `Model.report` turns it into quantities.

Source: [`nuts.blood`](../src/nuts.blood)

### ppl.nuts.Sampler.worked

```blood
fn Sampler.worked(a: Sampler) -> u64
```

Slopes worked out so far, warm-up included.

Source: [`nuts.blood`](../src/nuts.blood)

### ppl.nuts.Sampler.finish

```blood
fn Sampler.finish(move a: Sampler) -> Run
```

The finished chain. Call it once `Sampler.advance` has returned false.

Source: [`nuts.blood`](../src/nuts.blood)

### ppl.nuts.Run

```blood
struct Run {
    // The draws: a row for each, with a number for each of `Model.labels`. Draw `t` of quantity `k` is at `t * labels.len() + k`.
    pub draws: Vec<f64>
    // Draws whose path ran into trouble. Any at all means a part of the posterior may be missing.
    pub divergences: u64
    // Which draws those were, counted from 0.
    pub lost: Vec<f64>
    // Draws whose trajectory was cut off at the longest allowed.
    pub capped: u64
    // Gradients worked out, warm-up included. This is what the time goes on.
    pub gradients: u64
    // The step size that warm-up settled on.
    pub step: f64
    // With `quick`, the Pareto k of its weights. Below 0.7 the quick look can be trusted. Without `quick` it is 0.
    pub reach: f64 = 0.0
    // With `choose`, whether this chain went over to directions.
    pub turned: bool = false
    // For each simulated data set, `ppl.STATS + ppl.BINS` numbers for every entry of `Model.sites` in turn. See `Site.measure`.
    pub checks: Vec<f64>
    // Draws for the blank outcomes: a row for each draw, with a number for each blank, up to `ppl.Bounds.predicted` of them.
    pub predictions: Vec<f64>
    // Simulated outcomes, for drawing the fit: for each simulated data set, the rows `Site.shown` names of the first
    // `ppl.FITTED` entries of `Model.sites`.
    pub fits: Vec<f64>
    // Rows of `Model.outline().width()` numbers, one every few draws: the log prior, the log likelihood, then each observed
    // value's share of it. This is what `ppl.loo.score` reads. Empty where `Model.outline().on` is false.
    pub records: Vec<f64>
    // Every position the traced transitions passed through on the way to their draws.
    pub path: Vec<f64>
}
```

One finished chain. Its lists are flat: whole rows, one after another.

Source: [`nuts.blood`](../src/nuts.blood)

### ppl.nuts.Rng

```blood
struct Rng { state: u64 }
```

Random numbers that can be repeated (splitmix64).

Source: [`nuts.blood`](../src/nuts.blood)

### ppl.nuts.Rng.new

```blood
fn Rng.new(seed: u64) -> Rng
```

A stream of its own for every seed.

Source: [`nuts.blood`](../src/nuts.blood)

### ppl.nuts.Rng.uniform

```blood
fn Rng.uniform(mut r: Rng) -> f64
```

A number between 0 and 1.

Source: [`nuts.blood`](../src/nuts.blood)

### ppl.nuts.Rng.normal

```blood
fn Rng.normal(mut r: Rng) -> f64
```

A number from the standard normal.

Source: [`nuts.blood`](../src/nuts.blood)

## Bring your own sampler

The log density and its slopes, for any method of your own.

### ppl.graph.Graph

```blood
struct Graph {
    // How many numbers the sampler moves.
    pub size: u64 = 0
    // and fields that may change
}
```

A model as a list of steps, with the slopes worked out backwards. Only `size` and `gradient` are for use from outside.

Source: [`graph.blood`](../src/graph.blood)

### ppl.graph.Graph.gradient

```blood
fn Graph.gradient(mut g: Graph, q: [f64], mut grad: [f64]) -> f64
```

The log density at position `q`, up to a constant, with its slopes left in `grad`. Both lists are `size` long.

Source: [`graph.blood`](../src/graph.blood)

## Summaries and convergence

### ppl.diagnose.summarize

```blood
fn summarize(xs: [f64], chains: u64) -> Summary
```

Summarize one quantity. `xs` holds each chain's draws in turn, the same number from every chain.

Source: [`diagnose.blood`](../src/diagnose.blood)

### ppl.diagnose.Summary

```blood
struct Summary {
    // Its mean and standard deviation.
    pub mean: f64
    pub sd: f64
    // Ends of the central 94% interval.
    pub low: f64
    pub high: f64
    // How far the chains disagree. 1 is full agreement, and 1.01 or more means they haven't settled.
    pub rhat: f64
    // Effective draws for the middle of the distribution and for its ends. 400 of each is a good least.
    pub bulk: f64
    pub tail: f64
    // Every draw of every chain is the same, so there is nothing to check.
    pub still: bool
}
```

One quantity over every draw of every chain, and whether the chains agree on it.

Source: [`diagnose.blood`](../src/diagnose.blood)

### ppl.diagnose.quantile

```blood
fn quantile(sorted: [f64], p: f64) -> f64
```

The value that the share `p` of a sorted list lies below.

Source: [`diagnose.blood`](../src/diagnose.blood)

## Check the model against the data

Simulated outcomes, for posterior predictive checks.

### ppl.Site

```blood
struct Site {
    // Its column, and what kind of values it has.
    pub name: str
    pub support: ppl.dist.Support
    // The observed values, without blanks.
    pub seen: Vec<f64>
    // All of them, row by row, with NaN for blanks.
    pub values: Vec<f64>
    // Data rows, counted from 0, whose outcome is predicted.
    pub blanks: Vec<u64>
    // Where the histogram starts and how wide its bars are.
    pub low: f64
    pub width: f64
    // Whether all the rows are a single draw.
    pub across: bool = false
    // Whether it is only here to fill in blanks for the lines below it.
    pub helper: bool = false
    // The source its rows are in, or nothing for the main table.
    pub source: str = ""
    // and private fields
}
```

One observed statement.

Source: [`predict.blood`](../src/predict.blood)

### ppl.Site.measure

```blood
fn Site.measure(s: Site, xs: [f64], mut out: Vec<f64>)
```

Add the numbers kept for one data set to `out`.

Source: [`predict.blood`](../src/predict.blood)

### ppl.Site.shown

```blood
fn Site.shown(s: Site) -> Vec<u64>
```

The rows kept for drawing: all of them, or an even spread.

Source: [`predict.blood`](../src/predict.blood)

### ppl.STATS

```blood
const STATS: u64 = 4
```

Numbers kept for each simulated data set: mean, sd, lowest (for counts, the share of zeros) and highest.

Source: [`predict.blood`](../src/predict.blood)

### ppl.BINS

```blood
const BINS: u64 = 30
```

Histogram bars that follow them, as shares of the rows.

Source: [`predict.blood`](../src/predict.blood)

### ppl.FITTED

```blood
const FITTED: u64 = 4
```

Statements, and rows of each, whose simulated values are kept whole for drawing against the data.

Source: [`predict.blood`](../src/predict.blood)

### ppl.MAX_FITTED

```blood
const MAX_FITTED: u64 = 300
```

The most rows of one outcome kept for drawing.

Source: [`predict.blood`](../src/predict.blood)

### ppl.MAX_PREDICTED

```blood
const MAX_PREDICTED: u64 = 200
```

Blank outcomes predicted. More than this could not be read anyway.

Source: [`predict.blood`](../src/predict.blood)

### ppl.dist.Support

```blood
enum Support {
    // Any number.
    Real,
    // Above zero.
    Positive,
    // Between 0 and 1.
    Unit,
    // Between two given numbers.
    Range,
    // 0 or 1.
    Binary,
    // Whole numbers from 0 up.
    Count,
    // Choices numbered from 1.
    Category,
}
```

What kind of values a distribution gives.

Source: [`dist.blood`](../src/dist.blood)

### ppl.recover.begin

```blood
fn begin(src: str, csv: str, plan: ppl.nuts.Settings, rounds: u64) -> Option<Rounds> fails { ppl.Bad }
```

Fit the model once. Each round then takes its truth from further along that chain.
Fails with the reason when the model is not one this can check, and is nothing when the sampler can't start.

Source: [`recover.blood`](../src/recover.blood)

### ppl.recover.begin_within

```blood
fn begin_within(src: str, csv: str, plan: ppl.nuts.Settings, rounds: u64, bounds: ppl.Bounds) -> Option<Rounds> fails { ppl.Bad }
```

The same, with other limits on size. See `ppl.Bounds`.

Source: [`recover.blood`](../src/recover.blood)

### ppl.recover.Rounds

```blood
struct Rounds {
    // and private fields
}
```

A check that is under way. Make one with `begin`.

Source: [`recover.blood`](../src/recover.blood)

### ppl.recover.Rounds.next

```blood
fn Rounds.next(mut r: Rounds) -> Option<Round>
```

One round. Nothing when it came to nothing, because the simulated outcomes could not be fitted, or when all are done.

Source: [`recover.blood`](../src/recover.blood)

### ppl.recover.Round

```blood
struct Round {
    // Where the truth fell in each quantity's draws, from 0 to 1, and last of all in the density of everything together.
    // NaN when a quantity never moves, or for that last one when the two models can't be compared.
    pub ranks: Vec<f64>
    // Draws that diverged in this round's fit.
    pub diverged: u64
}
```

What one round found.

Source: [`recover.blood`](../src/recover.blood)

### ppl.recover.why

```blood
fn why(m: ppl.Model) -> Option<str>
```

Why a model can't be checked this way, if it can't.

Source: [`recover.blood`](../src/recover.blood)

## Compare models

How well each one predicts values it hasn't seen (PSIS-LOO).

### ppl.loo.score

```blood
fn score(records: [f64], width: u64) -> Score
```

`records` holds one row per draw, `width` numbers wide, as `ppl.Model.tell` writes them.

Source: [`loo.blood`](../src/loo.blood)

### ppl.loo.Score

```blood
struct Score {
    // Expected log density of each left-out value, and how far to trust it.
    pub each: Vec<f64> = []
    pub shapes: Vec<f64> = []
    // How much better each value is predicted when it has been seen.
    pub gains: Vec<f64> = []
    // The sum of `each`, and its standard error. Higher is better, and only between models of the same values.
    pub total: f64 = 0.0
    pub error: f64 = 0.0
    // Effective number of parameters.
    pub size: f64 = 0.0
    // The shape above which a value's number can't be trusted.
    pub limit: f64 = 0.0
}
```

How well a fit predicts rows it has not seen.

Source: [`loo.blood`](../src/loo.blood)

### ppl.loo.apart

```blood
fn apart(a: [f64], b: [f64]) -> (f64, f64)
```

The sum of the differences between two fits' values, and its standard error.

Source: [`loo.blood`](../src/loo.blood)

### ppl.loo.stacked

```blood
fn stacked(each: [Vec<f64>]) -> Vec<f64>
```

How much of each model goes into the blend that predicts left-out rows best (Yao, Vehtari, Simpson and Gelman 2018).
Each list holds one model's score for every row. Weights are never negative and add up to 1.

Source: [`loo.blood`](../src/loo.blood)

### ppl.loo.nudged

```blood
fn nudged(lp: [f64]) -> Option<(Vec<f64>, Vec<f64>)>
```

Weights for draws from a posterior whose part `lp` has been raised to a power, once each way.
Returns nothing when they could not be trusted.

Source: [`loo.blood`](../src/loo.blood)

### ppl.loo.sensitivity

```blood
fn sensitivity(xs: [f64], up: [f64], down: [f64]) -> f64
```

How much one quantity moves when a part of the model is nudged. Above 0.05 is worth a look.

Source: [`loo.blood`](../src/loo.blood)

### ppl.MAX_POINTS

```blood
const MAX_POINTS: u64 = 5000
```

Observed values followed one by one. Past this, nothing is recorded.

Source: [`pointwise.blood`](../src/pointwise.blood)

## Find an easier form

### ppl.rewrite.easier

```blood
fn easier(src: str, csv: str) -> Easier
```

Try other forms of the same model and keep the ones that sample clearly better.

It adds or takes away `noncentered` and `summed`, one line at a time. The posterior stays the same. It makes short runs of
every form, so allow for a couple of dozen small fits.

Source: [`rewrite.blood`](../src/rewrite.blood)

### ppl.rewrite.easier_within

```blood
fn easier_within(src: str, csv: str, bounds: ppl.Bounds) -> Easier
```

The same, with other limits on size. See `ppl.Bounds`.

Source: [`rewrite.blood`](../src/rewrite.blood)

### ppl.rewrite.Easier

```blood
struct Easier {
    // The model to use.
    pub model: str
    // What was changed, in words. Empty if the model is best left alone.
    pub changes: Vec<str>
    // Effective draws for each thousand gradients, before and after.
    pub before: f64
    pub after: f64
}
```

A model that is easier to sample, or the one that came in if no change was worth it.

Source: [`rewrite.blood`](../src/rewrite.blood)

### ppl.rewrite.worth

```blood
fn worth(src: str, csv: str) -> f64
```

Effective draws for each thousand gradients in a short run, less for every sign of trouble.

Source: [`rewrite.blood`](../src/rewrite.blood)

## Plan spending

For models of what channels bring in.

### ppl.budget

```blood
fn budget(src: str, csv: str, name: str, channels: [str], plan: ppl.nuts.Settings) -> Option<Budget> fails { Bad }
```

Fit the model with one chain and get ready to split the spend better.

`name` is the outcome's column and `channels` are the columns of spend. Fails with the reason when it can't be done, and is
nothing when the sampler can't start. Spend moves by the same share in every row, and carryover after the last row isn't
counted. The plan is only as good as what the model says causes what.

Source: [`budget.blood`](../src/budget.blood)

### ppl.budget_within

```blood
fn budget_within(src: str, csv: str, name: str, channels: [str], plan: ppl.nuts.Settings, bounds: Bounds) -> Option<Budget> fails { Bad }
```

The same, with other limits on size. See `ppl.Bounds`.

Source: [`budget.blood`](../src/budget.blood)

### ppl.Budget

```blood
struct Budget {
    // Each channel's share of what was spent.
    pub shares: Vec<f64>
    // and private fields
}
```

A fit that is ready to plan spending with. Make one with `ppl.budget`.

Source: [`budget.blood`](../src/budget.blood)

### ppl.Budget.best

```blood
fn Budget.best(mut b: Budget, size: f64, reach: f64) -> Spend
```

The best split of `size` times what was spent, when no channel changes by more than `reach` of what it was.

Source: [`budget.blood`](../src/budget.blood)

### ppl.Spend

```blood
struct Spend {
    // What to multiply each channel's spend by.
    pub dials: Vec<f64>
    // The outcome's total as things were.
    pub before: f64
    // How much the plan adds to that total, on average.
    pub gain: f64
    // The ends of the 94% range of what it adds.
    pub low: f64
    pub high: f64
    // The chance that the plan is an improvement.
    pub sure: f64
    // What the next bit of spend brings for each unit of it: as things were, and under the plan.
    pub now: Vec<f64>
    pub then: Vec<f64>
}
```

A way to spend the money, and what the model expects of it.

Source: [`budget.blood`](../src/budget.blood)

### ppl.Budget.curves

```blood
fn Budget.curves(mut b: Budget) -> Vec<f64>
```

What each channel adds as its spend goes from nothing to twice what it was, with the others left alone: for each channel
and each point, the mean and the ends of the 94% range.

Source: [`budget.blood`](../src/budget.blood)

### ppl.CURVE

```blood
const CURVE: u64 = 13
```

Points on each curve, from nothing to twice the spend.

Source: [`budget.blood`](../src/budget.blood)

### ppl.expected

```blood
fn expected(src: str, name: str) -> Option<str>
```

What the outcome `name` is expected to be, written in the model's own language. Nothing if there is no saying.

Source: [`budget.blood`](../src/budget.blood)

## Clean data

Steps in plain words. [Cleaning data](cleaning.md) lists them all.

### ppl.prepare

```blood
fn prepare(raw: str, steps: [str], upto: u64) -> Cleaned
```

Clean a table: read `raw` and carry out at most `upto` steps, in order.

A step is a line of plain words, such as `treat -999 as blank in temp` or `sales_log = log(sales)`. Nothing fails: when a step
can't be done, `Cleaned.trouble` says why, and the steps after it are not run.

Source: [`prep.blood`](../src/prep.blood)

### ppl.prepare_with

```blood
fn prepare_with(raw: str, steps: [str], upto: u64, tables: [Other]) -> Cleaned
```

The same, with other tables at hand for the steps that need them.

Source: [`prep.blood`](../src/prep.blood)

### ppl.prepare_within

```blood
fn prepare_within(raw: str, steps: [str], upto: u64, tables: [Other], bounds: Bounds) -> Cleaned
```

The same, with other limits on rows and columns. See `ppl.Bounds`.

Source: [`prep.blood`](../src/prep.blood)

### ppl.Cleaned

```blood
struct Cleaned {
    // The table as it stands after the last step that ran.
    pub sheet: Sheet
    // What each step did, in order.
    pub done: Vec<Done>
    // Why the step after the last one in `done` couldn't run. Empty if they all did.
    pub trouble: str
}
```

A table after its steps, and what each of them did.

Source: [`clean.blood`](../src/clean.blood)

### ppl.Cleaned.further

```blood
fn Cleaned.further(mut c: Cleaned, step: str)
```

Do one more step. Look at `trouble` afterwards: if it isn't empty, the table may be half changed and must not be used.

Source: [`prep.blood`](../src/prep.blood)

### ppl.Cleaned.further_with

```blood
fn Cleaned.further_with(mut c: Cleaned, step: str, tables: [Other])
```

The same, with other tables at hand for `join` and `add rows of`.

Source: [`prep.blood`](../src/prep.blood)

### ppl.Done

```blood
struct Done {
    // Rows before the step and after it.
    pub rows_before: u64
    pub rows_after: u64
    // Cells with other contents than before.
    pub cells: u64
    // Cells that hold nothing now and held something before, or that a formula had no answer for.
    pub blanked: u64
    // What to say about it, where the counts don't tell.
    pub note: str = ""
}
```

What one step did.

Source: [`clean.blood`](../src/clean.blood)

### ppl.Sheet

```blood
struct Sheet {
    // The names of the columns.
    pub names: Vec<str>
    // The cells as text, column by column.
    pub cells: Vec<Vec<str>>
    // The row of the original that each row came from, counted from 0.
    pub from: Vec<u64>
    // How big it may get.
    pub most: Bounds = Bounds {}
}
```

A table as text, with the row of the original that each row came from.

Source: [`clean.blood`](../src/clean.blood)

### ppl.Sheet.csv

```blood
fn Sheet.csv(s: Sheet) -> str
```

The table as text that `ppl.compile` reads back cell for cell.

Source: [`clean.blood`](../src/clean.blood)

### ppl.Sheet.find

```blood
fn Sheet.find(s: Sheet, name: str) -> Option<u64>
```

Where a column is, by its exact name.

Source: [`clean.blood`](../src/clean.blood)

### ppl.Sheet.numbers

```blood
fn Sheet.numbers(s: Sheet, i: u64) -> Option<Vec<f64>>
```

The numbers of a column, with NaN for blanks. Nothing if some cell is a word.

Source: [`clean.blood`](../src/clean.blood)

### ppl.Sheet.concerns

```blood
fn Sheet.concerns(s: Sheet) -> Vec<Concern>
```

Look for the usual trouble. Nothing here changes the table.

Source: [`prep.blood`](../src/prep.blood)

### ppl.Concern

```blood
struct Concern {
    // The column it is about, or one past the last for the whole table.
    pub column: u64
    // What is the matter, in plain words.
    pub message: str
    // Ways to deal with it: what to call each, and the step to add.
    pub cures: Vec<(str, str)>
}
```

Something in a table that is worth a look, with steps that would deal with it.

Source: [`prep.blood`](../src/prep.blood)

### ppl.Other

```blood
struct Other {
    // What steps call it, and its cells.
    pub name: str
    pub sheet: Sheet
    // Why it can't be used yet. Empty if it can.
    pub trouble: str = ""
}
```

A table beside the main one, to join to it.

Source: [`tables.blood`](../src/tables.blood)

### ppl.table_name

```blood
fn table_name(file: str, taken: [Other]) -> str
```

A name for a file that a step can use: `Prices 2024.csv` becomes `Prices_2024`.

Source: [`tables.blood`](../src/tables.blood)

### ppl.first_aid

```blood
fn first_aid(raw: str) -> Vec<(str, str)>
```

Steps that would let a table be read that can't be read as it is. Where one isn't enough, a cure holds
several, on lines of their own.

Source: [`prep.blood`](../src/prep.blood)

### ppl.live_steps

```blood
fn live_steps(recipe: str) -> Vec<str>
```

The lines of a list of steps that count. A # switches a step off.

Source: [`prep.blood`](../src/prep.blood)

### ppl.quoted

```blood
fn quoted(s: str) -> str
```

A value as a step would have to write it.

Source: [`prep.blood`](../src/prep.blood)

### ppl.is_blank

```blood
fn is_blank(s: str) -> bool
```

Whether a cell holds nothing, or a word that stands for nothing.

Source: [`clean.blood`](../src/clean.blood)

### ppl.formulas

```blood
fn formulas() -> Vec<(str, str)>
```

Every function a formula can use, with what it gives.

Source: [`clean.blood`](../src/clean.blood)
