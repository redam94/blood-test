# ppl

A probabilistic programming language for Blood. Write a model as text, hand it a table, and get back what the data say about every unknown, with ranges and with a warning when the answer can't be trusted.

It is the engine behind [Blood Draw](https://redam94.github.io/blood-draw/), and it has no dependencies and asks for no permissions: no files, no network, no clock.

<!-- example: schools -->
```blood
/// How much did coaching raise test scores at each of eight schools? The data are real (Rubin 1981).
namespace examples.schools

const MODEL: str = r#"
mu ~ normal(0, 5)
tau ~ half_cauchy(5)
theta[school] ~ normal(mu, tau) noncentered
effect ~ normal(theta[school], error)
"#

const DATA: str = r#"school,effect,error
A,28,15
B,8,10
C,-3,16
D,7,11
E,-1,9
F,1,11
G,18,10
H,12,18
"#

pub fn main() fails { std.sys.IoError, std.Malformed, ppl.Bad } {
    provide { std.sys.Host } {
        let fit = ppl.fit(MODEL, DATA, ppl.Options {})?
        std.sys.Stdio.write_out(fit.table())?
        for w in fit.warnings() { std.sys.Stdio.write_out("Careful: $w\n")? }
    }
}
```
<!-- end -->

```text
quantity   mean     sd      3%     97%  R-hat  effective
mu        4.434  3.396  -2.086  10.760  1.001       2536
tau       3.630  3.283   0.151  11.201  1.000       1314
theta[A]  6.290  5.726  -2.725  19.121  1.000       3045
theta[B]  5.018  4.799  -4.018  14.189  1.000       3459
theta[C]  3.858  5.390  -7.819  13.310  1.001       3275
theta[D]  4.803  4.805  -4.161  13.937  1.001       2827
theta[E]  3.641  4.730  -6.375  11.827  1.000       3366
theta[F]  4.191  4.867  -5.875  12.978  1.001       3124
theta[G]  6.362  5.084  -2.122  17.386  1.001       3294
theta[H]  4.926  5.326  -4.869  15.795  1.000       2978
```

## Install

Blood has no package registry, so a package is a Git repository and a tag:

```sh
blood pkg add github:redam94/blood-draw@v0.1.1 --path=belief-portfolio/ppl
```

That adds `ppl` to your `package.blood` and pins its contents in `package.lock`. A program that prints also needs `caps: [.Stdio]` there. The package itself needs none.

It is written for Blood 0.0.28. Blood changes between versions, and so may this, until both reach 1.0.

## What is in it

| | |
| --- | --- |
| `ppl.fit` | Compile, run four chains, summarise. The place to start |
| `ppl.compile`, `ppl.review` | One mistake with its place, or all of them with fixes |
| `ppl.nuts` | NUTS, with WALNUTS, MAMS and Pathfinder as settings. Whole chains, or one step at a time |
| `ppl.diagnose` | R-hat and effective draws |
| `ppl.loo` | Which model predicts better, and how to blend them |
| `ppl.recover` | Can the model find a truth it made up itself? |
| `ppl.rewrite` | The same model in a form that is easier to sample |
| `ppl.budget` | The best split of the same money |
| `ppl.prepare` | Cleaning a table, in plain words |

## Documents

- [Guide](docs/guide.md): recipes, each with a program that runs
- [The language](docs/language.md): everything a model can say
- [The mathematics](docs/math.md): every density, covariance and check written out, how `hsgp` works, and what things cost
- [Cleaning data](docs/cleaning.md): every step
- [API reference](docs/api.md): every type and function that is supported

They are also [on the site](https://redam94.github.io/blood-draw/docs/), where the API can be searched.

## Options

`ppl.Options {}` runs four chains of 500 steps of warm-up and 1,000 draws, with automatic scaling. Change what you need:

```blood
ppl.fit(model, data, ppl.Options { chains: 2, prior: true })?
```

`prior: true` leaves the outcomes out, to see what the priors alone expect. [`Settings`](docs/api.md#pplnutssettings) holds the rest, such as the seed. The same seed, model and data give the same draws, and the lab's seeds are the same ones.

## Good to know

- **It fails with words.** Everything that can fail does so with `ppl.Bad`: a line, a column and what to do.
- **Chains run one after another** in `ppl.fit`. The [guide](docs/guide.md#show-progress-or-run-chains-side-by-side) shows how to split them over workers.
- **It has limits**, and they can be raised: 5,000,000 rows and 20,000 parameters in `ppl.fit`, less in a browser. [All of them](docs/language.md#limits).
- **For bigger work**, Stan, PyMC and NumPyro are older and far more widely tested.
- **It is free to use, change and sell**, under the [MIT licence](LICENSE). Keep the copyright notice.

## Work on it

```sh
cd belief-portfolio
blood test ppl
node ppl/docs/build.mjs          # after changing a comment, an example or a signature
node ppl/docs/build.mjs --check  # what a reviewer would run
node docs-site.mjs               # the same documents as pages of the site
```

Descriptions live in the source, as `///` comments. `blood map 'ppl.*' --sig --docs` prints them in a terminal, along with the parser's own functions. Only what the API reference lists is meant to last.
