# Blood Draw

A probabilistic programming language that runs in a browser. Write a model in a few lines, and it is fitted on the visitor's own machine, with nothing to install and no data sent anywhere. It is written in [Blood](https://blood-lang.org) and compiled to WebAssembly.

```
mu ~ normal(0, 5)
tau ~ half_cauchy(5)
theta[school] ~ normal(mu, tau) noncentered
effect ~ normal(theta[school], error)
```

| Page | What it is for |
| --- | --- |
| `/` | A tutorial: why use the language, four lessons with models that run as they are edited, and how it works |
| `/inside/` | How the engine works: the list of operations, slopes, what Blood does for it, WALNUTS, MAMS and the work it skips, with live figures |
| `/examples/` | The 27 worked examples, one at a time: the question, how the model answers it, a live fit, what to look at and one change to make |
| `/lab/` | The workspace: bring data, clean it, build a model, fit it, check it and read the result |

## Run it

```sh
./build.sh
python3 -m http.server 5199 --bind 127.0.0.1 --directory dist
```

Then open http://localhost:5199. To publish, serve `dist/` from any static host, in any folder.

`blood test` runs the tests natively, without a browser. `blood check` and `blood lint` cover the rest.

The browser tests cover what the page's JavaScript does, in Chrome, Firefox and WebKit (the engine in Safari). After a build:

```sh
cd tests && npm install && npm test
BROWSERS=chrome npm test   # only one
```

They use the Chrome that is installed, and the Firefox and WebKit that Playwright 1.55.1 keeps in its cache (`npx playwright-core install firefox webkit` puts them there). A browser that can't start is reported as skipped. `DIST=path` tests another build. This WebKit merges undo steps at random, on a bare page too, so there the undo test accepts either.

Building needs Blood 0.0.28 and a clang that can target wasm32. `build.sh` looks for [wasi-sdk](https://github.com/WebAssembly/wasi-sdk) in `~/.local/wasi-sdk`. Set `WASI_SDK`, or `BLOOD_CC` and `BLOOD_WASM_LD`, to use another.

## Use the language in your own program

`ppl/` is a Blood package of its own, without the page. [Its README](ppl/README.md) says how to add it, and has a guide, a language reference and an API reference beside it. `examples/` holds small programs that use it: `blood run examples.schools.main`.

After changing a `///` comment, a signature or an example, run `node ppl/docs/build.mjs` and then `node docs-site.mjs`, which writes the same documents as pages in `site/docs/`. `npm test` fails if either is behind.

## Where things are

The text is compiled once into a list of vector operations. Each gradient runs that list forward and back over fixed buffers. Once warm, neither a gradient nor a whole draw asks for memory, except with summed unknowns, learned directions, guided effects and quantiles. Each chain of the No-U-Turn sampler runs in its own web worker, with its own copy of the WebAssembly.

| Path | What it holds |
| --- | --- |
| `ppl/src/model.blood`, `lexer.blood`, `table.blood` | The language, its error messages and the data reader |
| `ppl/src/fit.blood` | The front door for other programs: `ppl.fit` and what can be asked of a fit |
| `ppl/src/beside.blood` | Tables beside the main one, read at their own length as `source.column` |
| `ppl/src/matrices.blood`, `linear.blood` | Matrices, indexing, comparisons and `if`, and the linear algebra underneath |
| `ppl/src/grand.blood` | Multivariate distributions and Gaussian processes |
| `ppl/src/limits.blood`, `series.blood` | Censored, truncated and ordered outcomes, and quantities that follow one another in time |
| `ppl/src/hidden.blood`, `shrink.blood` | Hidden Markov models, and the horseshoe and R2D2 priors |
| `ppl/src/recover.blood`, `lab/src/recover.blood` | Whether a model finds the truth in data it made itself |
| `ppl/src/budget.blood`, `lab/src/money.blood` | The spending plan |
| `ppl/src/shape.blood`, `path.blood` | Directions the posterior is long or thin in, and the quick look (Pathfinder) |
| `ppl/src/custom.blood`, `peak.blood` | A model's own functions, row by row steps, differential equations and densities, what-ifs, and group effects guided by their peaks or worked out with algebra |
| `ppl/src/rewrite.blood` | The search for an easier form of the same model |
| `ppl/src/graph.blood` | Vector operations and reverse-mode derivatives |
| `ppl/src/dist.blood`, `special.blood` | 21 distributions with their partial derivatives, gamma functions |
| `ppl/src/nuts.blood`, `diagnose.blood` | The sampler, its warm-up, R-hat and effective sample size |
| `ppl/src/pointwise.blood`, `loo.blood` | How likely each value is at each draw, leaving rows out, and how much the priors matter |
| `ppl/src/draw.blood`, `predict.blood` | Random draws from every distribution, data sets simulated from the fit, predictions |
| `lab/src/data.blood`, `starter.blood` | Data views, and the first model written for a new table |
| `ppl/src/outline.blood` | What each statement says, every mistake in a model, and the words of the language |
| `ppl/src/clean.blood`, `prep.blood` | Steps that clean a table, formulas, and what is worth cleaning |
| `lab/src/workshop.blood` | The data workspace |
| `lab/src/steps.blood` | The way through a piece of work |
| `lab/src/ink.blood` | Colours, marks, fixes and completion for the editor |
| `lab/src/layout.blood`, `map.blood` | Laying out the graph of a model, and drawing it |
| `lab/src/live.blood`, `detail.blood` | Chains drawn while they run, and the closer look at a result |
| `lab/src/settings.blood` | What the visitor may change about a fit, and the limits |
| `lab/src/divergences.blood` | Divergences by chain, by draw and from fit to fit |
| `lab/src/explore.blood`, `priors.blood`, `sampler.blood`, `honest.blood` | The displays for each stage: the data, the priors, the chains, and whether the model fits |
| `lab/src/verdicts.blood` | What the model misses, one outcome at a time, and what is left over in time and by group |
| `lab/src/unseen.blood` | Models compared on rows they have not seen, and the pull of the priors |
| `lab/src/lessons.blood`, `tour.blood`, `teach.blood` | The tutorial: its models and data, its state, and how a fit is shown |
| `lab/src/chains.blood` | The four chains that run live in the tutorial |
| `lab/src/bowl.blood`, `canvas.blood` | The sampler at work in the tutorial, drawn in 3D |
| `lab/src/`, `lab-web/src/` | The rest of the page's state, words and examples, and its WebAssembly edge |
| `site/index.html`, `tour.js`, `tour.css` | The tutorial's words, and a script that forwards input, runs the workers and hands triangles to WebGL |
| `lab/src/inside.blood`, `plain.blood`, `ppl/src/named.blood` | The page about the engine: its figures, the textbook sums it times itself against, and names for the steps of a model |
| `lab/src/shortcuts.blood` | The figures about the engine's other shortcuts: noncentered, learned directions, summing out, guided effects and the quick look |
| `site/inside/` | That page's words, and a script that holds the stopwatch. Its code is quoted from the source, and a test checks that it still matches |
| `brand/` | The sources of the home-screen icon and of `site/social.png`, the 1200 by 630 picture shown when a link is shared. Open `card.html` at that size and save a screenshot |
| `site/motion.js` | What moves on the tutorial and the engine page: figures going from one answer to the next, the ball's path, the grains. Nothing moves for a visitor who asks for reduced motion |
| `site/stage.js` | Hands the pictures with depth to WebGL, and passes on the pointer and the keys. The pictures themselves are in `lab/src/land.blood` and `lab/src/scene.blood` |
| `lab/src/guide.blood` | What is said about each example, in the same order as `lab.examples.all()`. The Examples page (`lab/src/showcase.blood`, `site/examples/`) and the lab both use it. A test holds every name in it to the model it is about |
| `site/art/` | Backgrounds and icons, generated with fal (`google/nano-banana-3`) and then cropped and recoloured. They are decoration and carry no meaning |
| `site/theme.css` | Every colour, the type and the top bar, for every page |
| `site/fonts/` | OpenMono, by Anomaly, under the SIL Open Font License (`OpenMono-OFL.txt`) |
| `site/lab/` | HTML, CSS and two small scripts that forward input and run the workers |

From Blood, `ppl.compile(model, csv)` returns a model and `ppl.nuts.run(mut model, settings)` runs one chain. After `model.report(position, out)`, `model.simulate(rng, sets)` draws a whole data set at that position.

Effects that vary together share one line, and the correlations are reported:

```
(usual[store], lift[store]) ~ multi_normal((m1, m2), (s1, s2), lkj(2))
```

Blank cells, or `NA`, are allowed in columns of numbers. A blank outcome is left out of the fit and predicted. A blank in a column that has its own continuous model above the line that uses it becomes a parameter. Both assume the cell is not blank because of the value it would have held. A table with one column needs `NA`, because an empty line is skipped. In a column of text, `NA` counts as ordinary text, so it can name a group.

Every outcome has its own verdict and its own score, and the main one comes first. "Judge the model by" changes which one that is. Scores of earlier fits are kept while the data are cleaned, and only fits that explain the same values of the same outcome are compared. What is left over is averaged over stretches of time and by group, and set against the same averages in simulated data: time is flagged when fewer than 1 in 100 simulations stray as far, groups when none do. In 60 fits of a correct model neither was flagged.

A summary can be taken by group: `gain = sum(b * tv, region)` gives a value for each region, and `gain["North"] - gain["South"]` is the difference between two. `sum`, `mean`, `sd`, `min`, `max` and `quantile(x, 0.9)` all work this way. The closer look also gives the difference between any two quantities.

Every fit is listed under the result. One with a name is kept with the work: its model, settings, estimates and scores, up to 12 of them (`lab/src/fits.blood`). Draws are not kept, because the same model, settings and data give them again. Above 2,000 rows only the total score is kept, so that fit is not compared after a reload. "Compare" shows what differs between a fit and the page, and "Open" types its model back into the editor.

After each fit the page compares the data with up to 800 data sets simulated from the posterior. The simulation has its own random stream, so it never changes a fit.

"Can this model find the truth?" under Check draws parameters from the fit, simulates a second set of data from each, and fits both together ([posterior SBC](https://arxiv.org/abs/2502.03279)). Over 100 rounds the truth should land evenly among the draws. Models whose data can't be simulated are refused with a reason. "Share of a blend" in the comparison of fits is the mix of models that predicts left-out rows best ([stacking](https://arxiv.org/abs/1704.02030)).

The spending plan appears for models with `adstock` and two or more spend columns. It reruns the first chain, multiplies each channel by a dial inside a `do`, and climbs the average outcome over 200 draws with a fixed total and a limit for each channel. Slopes come from the same gradient code as the fit. Spend changes by the same share in every row, and carryover past the last row is not counted.

Discrete parameters are updated between the sampler's moves, one at a time given the rest. That can mix slowly, so a `mixture` that sums them out is better where it fits. `f[x] ~ gp(kernel)` is exact and takes minutes near its limit of 100 different values. `hsgp` approximates it with sines and stays quick with thousands of values, `fast_gp` is the same with fixed settings, and `y ~ multi_normal(mean, kernel(...))` is exact and quick when the noise is normal.

A chain can be moved one step at a time with `ppl.nuts.start` and `Sampler.advance`, which is how the page draws long fits. Fits under a quarter of a second skip the animation. The visitor's own model and data are kept in the browser's local storage and are never sent anywhere. The last six pieces of work are kept, newest first.

### The tutorial

Every model on the page is fitted with the lab's own worker and WebAssembly when it comes near the screen, and again after each pause in the typing. The times shown are measured then and there. `lab/src/tour_tests.blood` fits every model and every suggested change, so the text can't promise something the language doesn't do. The cafe data are simulated, and the schools are Rubin's (1981).

"Open this in the lab" passes the model and its data through the tab's session storage. The lab saves it only once it is changed, so looking at a lesson never pushes out saved work.

### Steps

The page is a workspace with six steps: Data, Model, Priors, Fit, Check and Results. Each says what it is for, how it stands and what comes next. None of them is locked. A sound fit opens Check and never Results, because sound numbers from a poor model still mislead. A fit that can't be trusted stays on Fit with the cures. `App.step` says which is open, and `steps.blood` holds the words and the rules.

| Part | What it does |
| --- | --- |
| Start | Your own data, saved work, and the examples, each drawn as the graph of its model |
| Build | Asks what to explain, what it is like and what each column might do, then writes the model. It follows the answers until the code is changed by hand, and then only writes when asked |
| Code | Colours the language, marks every mistake where it is, offers fixes that can be undone, and completes words (Tab accepts, Ctrl+Space asks) |
| Graph | What depends on what, with a box around whatever there is one of per row or group. Nodes show the posterior after a fit. Downloads as SVG or Graphviz |

The parser describes each statement as it compiles (`ppl/src/outline.blood`), and that drives the graph, the marks and the completion, so they can't disagree with what is fitted. `ppl.review` runs only when a model doesn't compile, and carries on past each broken line to list the rest.

### Cleaning data

The Data step has two sides, Explore and Clean. Clean holds an ordered list of steps in plain words, such as `treat -999 as blank in temp` or `sales_log = log(sales)`. They run from the original each time, which is never changed, and any step can be switched off, moved, reworded or taken out.

| Kind | Steps |
| --- | --- |
| Rows | `keep rows where`, `remove rows where`, `remove rows with blanks`, `remove duplicate rows`, `remove repeats of`, `sort by` |
| Values | `treat ... as blank`, `fill blanks in ... with`, `replace ... with ... in`, `tidy`, `merge rare values of`, `read ... as number`, `read ... as date`, `limit ... between` |
| Columns | `name = formula`, `rename`, `drop`, `keep columns` |
| Shape | `summarise by group: total = sum(x)`, `stack a, b into name, value`, `spread value by name` |
| Reading | `skip first n lines`, `pad short rows`, `number repeated names`, always first |
| Other sources | `join prices by store`, `join prices by store = shop, week only matches`, `add rows of february` |

`ppl/src/clean.blood` reads the original and works out formulas, and `prep.blood` holds the steps and what `Sheet.concerns` looks for. `App.derive` in `lab/src/workshop.blood` turns the original and the steps into `App.data`, and the page hands the same text to every chain. Without steps that is the original, letter for letter. A step that can't run stops the ones after it and the fit, and says why. Steps are saved with the visitor's work.

Each file under Sources keeps its own original, steps, suggestions and Undo, and is saved with the work. The main table is the one the model gets, and its joins take the other sources as their own steps leave them. A source that can't be read yet, or has a step that can't run, only stops the fit if the main table takes from it, and the message names it. Replacing a file keeps its steps. `lab/src/sources.blood` swaps the open source with the main table's fields for the length of one action, so nothing outside the workspace can see a side source. A join keeps every row once: if a row matches several in the other table, it is refused with the reason, because doubling rows would count data twice. `spread` refuses two values for one cell in the same way. In a sort each column has its own direction, so `sort by a, b descending` runs up in `a` and down in `b`. Before 31 December 2026 it reversed both.

A model line can also read a source without joining it: `lift_tests.effect ~ normal(b[lift_tests.region], lift_tests.error)` has one term for each row of `lift_tests`. Join a table when every main row needs something from it. Read it from the source when its rows are measurements of their own, because a join would copy each one and count it many times. The page warns when an outcome has been copied like that. The sources a model names travel behind the main table in the text each worker gets (`App.lent`, `ppl.enclose`).

Limits: a source read this way can't have blanks in the columns used, can't be a time series, and isn't drawn in the fit over the data. Sources join into the main table and not into each other. Explore and Text show the main table only. Pressing "Leave it" on a suggestion lasts until the page is reloaded. On 200,000 rows and 5 columns a change takes 0.6 to 0.9 seconds on an M3.

### Settings

| Setting | Default | Range |
| --- | --- | --- |
| Method | Full fit (NUTS) | Full fit with NUTS, full fit with MAMS, or quick look |
| Chains | 4 | 2 to 8 |
| Warm-up | 500 | 100 to 5,000 |
| Draws | 1,000 | 100 to 20,000 |
| Target acceptance | 0.9 | 0.6 to 0.99 |
| Longest path | 10 | 4 to 10 |
| Seed | 1 | 1 to 1,000,000 |
| Step size | One size | One size, or adapts |
| Scaling | Automatic | Each alone, together, or automatic |

Settings that the chosen method ignores are not listed: the step size under MAMS, and everything but chains, draws and seed under the quick look. They are per chain, stated with each result and saved with the visitor's own work. The same settings and seed give the same draws.

Steps that adapt follow WALNUTS ([Bou-Rabee et al. 2025](https://arxiv.org/abs/2506.18746)): each step is cut into halves until its energy error is small. One difference from the paper: a step that would not be cut the same way backwards ends the path. On the centred eight schools the exact mean of `tau` is 3.60. Steps that adapt gave 3.58 with no divergences, and steps of one size gave 4.00 with 286 in 40,000 draws. They need more draws where the posterior is tight, and gain nothing elsewhere, so they are off unless chosen.

Scaling parameters together learns a few long or thin directions from recent draws and gradients, after [Seyboldt et al. 2026](https://arxiv.org/abs/2603.18845). Automatic scaling lets each chain learn such directions from part of its warm-up and take them up only if other draws agree: they have to remove at least 65% of the mismatch that separate scales leave, with at most ten directions. A chain that then diverges goes back. A chain that never takes them up gives the draws it always did. The quick look is [Pathfinder](https://arxiv.org/abs/2108.03782) with one climb for each chain. Its draws are weighted by Pareto smoothed importance sampling, and the page calls it a miss when k reaches 0.7. It is only used when chosen.

MAMS ([Robnik et al. 2025](https://arxiv.org/abs/2503.01707)) is an experiment. The first half of its warm-up uses the usual sampler, and with one parameter the whole fit does. On the 18 examples there were at the time it gave fewer effective draws per second than the default on every one, and it did again on six of the nine added later, in single runs of one thousand draws a chain. At those settings only Dark energy, of the last seven, passed the checks under MAMS; the others need more draws or NUTS.

"Look for an easier form" runs short chains with one line changed at a time, `noncentered` on or off and whole numbers summed out or not, and keeps what gives at least 1.4 times the effective draws for the same work. `guided` puts each group effect at the peak of its Laplace approximation plus a scaled standard normal, and scores the exact density there. With 1 to 60 rows in each of 100 groups it gave about 5 times the effective draws per second on counts, and a third as many on yes or no outcomes.
 Draws are cut when chains, draws and quantities multiply to more than 12 million numbers.

### Displays

| Part of the result | What it shows | Where the idea comes from |
| --- | --- | --- |
| Explore | The outcome with odd rows named, what goes with it, columns that repeat each other, blanks | Wickham and Grolemund, *R for Data Science*, ch. 7 |
| Priors | Data simulated before seeing the data, and how far each quantity narrowed | Gabry et al. 2019; Kallioinen et al. 2021 |
| Closer look | 100 dots with a cut-off to drag, and ridgelines for groups | Kay et al. 2016; Fernandes et al. 2018 |
| Sampler | Every divergence by chain and draw, how earlier fits of the same data went, rank plots and paths | Vehtari et al. 2021; Gabry et al. 2019 |
| The fit over the data | Rows counted together, along a column, or against the prediction, whichever suits the fit, with how to read it. Zeros and ones are put in groups first. Dots are amber only when more miss than luck allows, or when one is very far out | Gabry et al. 2019 |
| Model check | A line-up with the real data hidden in it, and whether ranges and chances are honest | The line-up protocol in the nullabor package; Säilynoja et al. 2022 and 2025 |

Divergences are counted beside every result, zero included, and shown live in long fits. The list of earlier fits holds the last 12, says which settings changed, and starts again with new data. `draws.csv` has a `diverged` column of 0 or 1. Only kept draws count, not the warm-up.

`ppl.compile_prior(model, csv)` compiles a model that ignores the observed values. The page samples it once after each fit, or on its own from "Try the priors first". 

An example can bring a source and a target acceptance of its own (`lab/src/examples.blood`). A table of more than 60 quantities lists single numbers before groups. Every example passes the sampler checks with the settings it opens with. Real data in `lab/src/records.blood` come from the data folder of [pymc-challenges](https://github.com/redam94/pymc-challenges). The two Mundlak machines follow McElreath's name for putting group averages beside group effects. Over six simulated tables of shops the plain group model put the effect of ads, truly 0, at 0.27 to 0.42, and the Mundlak machine at -0.07 to 0.11. A stochastic volatility example was left out because about one run in three had a stuck chain.

After each fit the page scores the model at predicting each observed value left out, by Pareto-smoothed importance sampling ([Vehtari et al. 2024](https://arxiv.org/abs/1507.04544)), and sets it against earlier models of the same outcomes. Differences under 4, or within two standard errors, are called too close. It matched ArviZ 0.21 to two decimals on five examples. It is not worked out for more than 5,000 observed values, or when all rows are a single draw. The Priors tab says which quantities would move if the priors were 1% stronger or weaker ([Kallioinen et al. 2024](https://arxiv.org/abs/2107.14054)). Both use draws noted down as the chains run: `ppl.nuts.Run.records`, laid out by `Model.outline`.

Limits: 500 continuous parameters, 500 discrete values, 200,000 rows, files up to 20 MB. `multi_normal` over named effects takes up to 10 names, and the page lists up to 60 predictions. Blank counts or yes/no values can be predicted but not used as predictors.

