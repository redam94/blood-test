# Blood Draw

**Bayesian models in your browser.** Write a model in a few lines, bring a CSV, and get answers that come with a range. There is nothing to install, and your data never leaves your machine.

[**Open the lab**](https://redam94.github.io/blood-draw/lab/) · [Tutorial](https://redam94.github.io/blood-draw/) · [Examples](https://redam94.github.io/blood-draw/examples/) · [How the engine works](https://redam94.github.io/blood-draw/inside/)

![A media mix model in the lab: the code on the left, and the graph of how its parts depend on each other on the right](docs/images/model.png)

Blood Draw is a probabilistic programming language with a workspace around it. The language, the automatic differentiation, the samplers, the checks and the charts are written in [Blood](https://blood-lang.org) and compiled to WebAssembly. A thin layer of JavaScript passes input along and runs one web worker for each chain.

## What a model looks like

Eight schools tried a coaching programme. Each measured an effect, with an error. How much did it really help, and how much do the schools differ?

```
mu ~ normal(0, 5)
tau ~ half_cauchy(5)
theta[school] ~ normal(mu, tau) noncentered
effect ~ normal(theta[school], error)
```

`~` says where a value comes from. `theta[school]` makes one unknown for each school. `effect`, `error` and `school` are columns of the data, so the last line is where the model meets it.

## What it does

- **Guides you through the work.** Data, model, priors, fit, check, results. Each step says what it is for and what to do next.
- **Cleans data first.** A list of steps in plain words, such as `treat -999 as blank in temp`. The original is never changed. Several files can be cleaned separately and joined.
- **Helps you write the model.** Build one from a form or type it. Mistakes are marked where they are, many with a one-click fix, and a graph of the model follows along.
- **Says when not to trust a fit.** Divergences, R-hat and effective draws are checked every time, and the page suggests what to change.
- **Checks the model, not only the sampler.** Simulated data against yours, models compared on rows they have not seen, and a test of whether the model can find a truth it was given.
- **Answers questions.** Totals and differences by group, "what if" with `do(...)`, and a spending plan for media mix models.

![Results of the media mix model: each quantity with its posterior, mean, interval, chains, effective draws and R-hat](docs/images/results.png)

### In the language

| | |
| --- | --- |
| **Structure** | Group effects, correlated effects, mixtures, Gaussian processes, hidden Markov models, random walks and autoregression |
| **Outcomes** | Counts, yes or no, ordered, censored, truncated, multivariate, with blanks predicted |
| **Priors** | 21 basic distributions, plus LKJ correlations, horseshoe and R2D2 |
| **Your own parts** | Functions, likelihoods, row by row steps and differential equations |
| **Marketing** | `adstock` carryover that starts afresh in each region, and lift tests read from their own table |

### Under the hood

| | |
| --- | --- |
| **NUTS** | The default. It learns the directions in which unknowns move together, and uses them only when they help |
| **WALNUTS** | Steps that shorten where the surface is tight, for funnels ([paper](https://arxiv.org/abs/2506.18746)) |
| **MAMS** | A newer sampler, here as an experiment ([paper](https://arxiv.org/abs/2503.01707)) |
| **Pathfinder** | A quick look that says when it has missed ([paper](https://arxiv.org/abs/2108.03782)) |

The [engine page](https://redam94.github.io/blood-draw/inside/) explains each of these with figures you can push around.

![Two paths into a funnel: with one size of step the path flies off, and with steps that adapt it gets into the neck](docs/images/walnuts.png)

## Start here

- **New to this?** The [tutorial](https://redam94.github.io/blood-draw/) has four short lessons with models that run as you edit them.
- **Want to see what is possible?** There are [27 worked examples](https://redam94.github.io/blood-draw/examples/), from a straight line to supernovae. Each gives the question, how the model answers it, and one change to try.
- **Have data?** [Open the lab](https://redam94.github.io/blood-draw/lab/) and drop a CSV on the page.

## Know the limits

- Blood is early and changes often, and so is this. Check anything important with a second tool.
- In the browser, one model can have up to 500 continuous parameters, 500 discrete values and 200,000 rows. The package goes further. Stan, PyMC and NumPyro are the better choice beyond that, and have years of use behind them.
- It is tested in Chrome, Firefox and WebKit on a desktop. Safari itself and real phones have not been tested.
- A model that passes every check can still be wrong about what causes what.

## Build with the language

The language is a Blood package of its own. One call fits a model and says whether to trust it:

```blood
let fit = ppl.fit(model, csv, ppl.Options {})?
std.sys.Stdio.write_out(fit.table())?
```

[How to add it](https://redam94.github.io/blood-draw/docs/) · [Guide](https://redam94.github.io/blood-draw/docs/guide/) · [Language reference](https://redam94.github.io/blood-draw/docs/language/) · [API reference](https://redam94.github.io/blood-draw/docs/api/)

## Build it yourself

You need [Blood](https://blood-lang.org) 0.0.28 and [wasi-sdk](https://github.com/WebAssembly/wasi-sdk), which `build.sh` looks for in `~/.local/wasi-sdk`. Set `WASI_SDK` to use another place.

```sh
git clone https://github.com/redam94/blood-draw.git
cd blood-draw/belief-portfolio
./build.sh
python3 -m http.server 5199 --bind 127.0.0.1 --directory dist
```

Then open http://localhost:5199. `dist/` is plain files, so any static host will serve it.

```sh
blood test                              # the language, the samplers and the page's state
cd tests && npm install && npm test     # the pages, in three browsers
```

## Find your way around

| Path | What it holds |
| --- | --- |
| [`belief-portfolio/ppl`](belief-portfolio/ppl) | The language: parser, derivatives, distributions, samplers, diagnostics and data cleaning |
| [`belief-portfolio/examples`](belief-portfolio/examples) | Small programs that use the language as a package |
| [`belief-portfolio/lab`](belief-portfolio/lab) | The pages' state, words, charts, examples and lessons |
| [`belief-portfolio/lab-web`](belief-portfolio/lab-web) | The edge between Blood and the browser |
| [`belief-portfolio/site`](belief-portfolio/site) | HTML, CSS, JavaScript, fonts and art |
| [`belief-portfolio/tests`](belief-portfolio/tests) | Browser tests |

The [technical notes](belief-portfolio/README.md) go through the design, the settings, how each check works and the papers behind them. The folder keeps the name of the project this grew out of.

## Licence

Blood Draw is free to use, change and sell under the [MIT licence](LICENSE). The typeface has a licence of its own, below.

## Credits

Made by [Matthew Reda](https://redam94.github.io/). Blood Draw is an independent project written in [Blood](https://blood-lang.org). The typeface is OpenMono, under the [SIL Open Font License](belief-portfolio/site/fonts/OpenMono-OFL.txt).
