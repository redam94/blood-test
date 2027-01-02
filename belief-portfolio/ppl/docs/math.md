# The mathematics

What the package computes, written out: the densities, the scale each parameter is sampled on, the covariances, the Gaussian process approximation, the sampler and the checks. The [language](language.md) says how to write a model. This page says exactly what it then means.

Notation: `z` is a number on the sampler's own scale, which runs over all real numbers. `e` with an index is a standard normal. Logarithms are natural.

## The density that is sampled

A model is a joint density. For parameters `x`, which are functions `x(z)` of unbounded numbers `z`, the sampler sees

```text
log p(z) = sum of log prior(x(z))
         + sum of log likelihood(data | x(z))
         + log |det dx/dz|
```

The last term accounts for the change of volume, so a prior means what it says on the scale you wrote it. Constants that no parameter can change may be left out, which alters no draw. Every slope is worked out in one backward pass over the model's graph, at a small multiple of the cost of the density itself, and is exact up to rounding.

### Scales the sampler moves on

| A parameter that is | Is written as | Log volume |
| --- | --- | --- |
| any number | `x = z` | 0 |
| above zero | `x = exp(z)` | `z` |
| between 0 and 1 | `x = 1 / (1 + exp(-z))` | `log x + log(1 - x)` |
| `uniform(a, b)` | `x = a + (b - a) u`, `u = 1 / (1 + exp(-z))` | `log u + log(1 - u)`. The width cancels the density |
| `truncated`, one limit | `x = low + exp(z)` or `x = high - exp(z)` | `z` |
| `truncated`, two limits | `x = low + (high - low) u` | `log u + log(1 - u)` |
| `ordered` | `x1 = z1`, `x(i) = x(i-1) + exp(z(i))` | sum of `z(i)` for `i` above 1 |
| `dirichlet` | stick breaking: `x(j) = u(j) * (what is left)`, each `u` a beta | that of each `u` |
| `lkj` | partial correlations `2u - 1`, each `u` a beta | that of each `u` |
| `wishart`, `inv_wishart` | the Bartlett factor: gammas on the diagonal, normals below it | `z` for each gamma |

`ppl.graph.Graph.gradient` and `Sampler.place` use the numbers `z`. `Model.report` turns them into `x`.

### Centred and noncentered

`u[g] ~ normal(m, s)` samples `u` itself. With `noncentered` at the end it samples `e` and sets

```text
u[g] = m + s * e[g]        e[g] ~ normal(0, 1)
```

The posterior of `u` is the same. The shape the sampler has to cross is not: the first form is easier when each group has plenty of data, and the second when it has little. For `multi_normal(m, S)` the second form is `u = m + L e`, with `L` the Cholesky factor of `S`.

## Distributions

Spreads are standard deviations. Rates are rates, not scales.

### Continuous

| Write | Log density at y | Support |
| --- | --- | --- |
| `normal(m, s)` | `-log s - log(2 pi)/2 - ((y - m)/s)^2 / 2` | all |
| `half_normal(s)` | `log 2` + `normal(0, s)` | y >= 0 |
| `lognormal(m, s)` | `normal(m, s)` at `log y`, less `log y` | y > 0 |
| `student_t(v, m, s)` | `lgamma((v+1)/2) - lgamma(v/2) - log(v pi)/2 - log s - (v+1)/2 * log(1 + ((y-m)/s)^2 / v)` | all |
| `cauchy(m, s)` | `-log(pi s) - log(1 + ((y-m)/s)^2)` | all |
| `half_cauchy(s)` | `log 2` + `cauchy(0, s)` | y >= 0 |
| `laplace(m, s)` | `-log(2 s) - abs(y - m)/s`. The sd is `s * sqrt(2)` | all |
| `logistic(m, s)` | `-r - 2 log(1 + exp(-r)) - log s`, `r = (y-m)/s` | all |
| `exponential(r)` | `log r - r y`. The mean is `1/r` | y >= 0 |
| `gamma(a, r)` | `a log r - lgamma(a) + (a-1) log y - r y`. The mean is `a/r` | y > 0 |
| `inv_gamma(a, b)` | `a log b - lgamma(a) - (a+1) log y - b/y` | y > 0 |
| `weibull(a, b)` | `log(a/y) + a log(y/b) - (y/b)^a` | y > 0 |
| `beta(a, b)` | `lgamma(a+b) - lgamma(a) - lgamma(b) + (a-1) log y + (b-1) log(1-y)` | 0 < y < 1 |
| `uniform(a, b)` | `-log(b - a)` | a to b |

### Whole numbers

| Write | Log probability of y |
| --- | --- |
| `bernoulli(p)`, `bernoulli_logit(o)` | `y log p + (1-y) log(1-p)`, with `p = 1/(1 + exp(-o))` in the second |
| `binomial(n, p)`, `binomial_logit(n, o)` | the same for y of n, plus `log choose(n, y)` |
| `poisson(r)`, `poisson_log(l)` | `y log r - r - log y!`, with `r = exp(l)` in the second |
| `neg_binomial(m, k)` | `lgamma(y+k) - lgamma(k) - log y! + k log(k/(m+k)) + y log(m/(m+k))`. The variance is `m + m^2/k` |
| `ordered_logistic(c, cuts)` | `P(y <= j) = 1/(1 + exp(c - cuts[j]))`, and the chance of j is the difference of two neighbours |
| `uniform_int(a, b)` | `-log(b - a + 1)` |

The `_logit` and `_log` forms take log odds and log rates directly, and stay accurate where a chance would round to 0 or 1. Prefer them to `bernoulli(logistic(x))` and `poisson(exp(x))`.

### Built from others

```text
mixture([w1, w2], d1, d2)     log(w1 * d1(y) + w2 * d2(y))
censored(d, low, high)        log d(y) inside, log P(x <= low) at low, log P(x >= high) at high
truncated(d, low, high)       log d(y) - log P(low <= x <= high)
hidden_markov(s, M, d1, d2)   log of the sum over every sequence of states, by the forward recursion
n ~ ... summed                log of the sum over every value of n, a term for each
```

Each of these sums is taken in a way that can't overflow. None of them samples the thing it sums over.

### Priors for many effects

`horseshoe(scale, slab)` is the regularised horseshoe ([Piironen and Vehtari, 2017](https://arxiv.org/abs/1707.01694)) with four degrees of freedom in its slab:

```text
t ~ half_cauchy(scale)      shared by all
h[j] ~ half_cauchy(1)       its own
c ~ inv_gamma(2, 2)
v = c * slab^2
b[j] = e[j] * t * h[j] * sqrt(v / (v + t^2 * h[j]^2))
```

`r2d2(share, certainty, sd)` starts from the share of variance explained ([Zhang and others, 2022](https://arxiv.org/abs/1609.00046)):

```text
R ~ beta(share * certainty, (1 - share) * certainty)
q ~ dirichlet(1/2, ..., 1/2)
b[j] = e[j] * sd * sqrt(q[j] * R / (1 - R))
```

It assumes columns with an sd of 1, so use `standardize`.

### Series

```text
random_walk(sd)     f[1] = 0             f[t] ~ normal(f[t-1], sd)
ar(rho, sd)         f[1] ~ normal(0, sd / sqrt(1 - rho^2))     f[t] ~ normal(rho * f[t-1], sd)
adstock(x, rate)    s[1] = x[1]          s[t] = x[t] + rate * s[t-1]
```

The start of `ar` is its own long-run distribution. Steps are counted in the order of the column, one step to each value, whatever the gaps. `ode` is solved with fourth-order Runge-Kutta. No step is longer than a fortieth of the last time, and each gap between rows is cut into equal ones.

## Covariances

`multi_normal(m, S)` with `k` columns has

```text
log density = -k/2 log(2 pi) - sum of log L[i,i] - |L^-1 (y - m)|^2 / 2        S = L L'
```

`multi_student_t(v, m, S)` takes the same `S` as its scale matrix. Its covariance is `S * v / (v - 2)` for `v` above 2. Factoring takes time in proportion to `k^3`, once for each matrix and not once for each row.

### Correlations

`lkj(h)` has a density in proportion to `det(C)^(h - 1)` ([Lewandowski, Kurowicka and Joe, 2009](https://doi.org/10.1016/j.jmva.2009.04.008)). 1 is flat over correlation matrices, and larger values pull towards none. Each single correlation then follows a `beta(h - 1 + k/2, h - 1 + k/2)` stretched to run from -1 to 1. So `lkj(2)` is a mild pull for two columns and a stronger one for ten.

### Structures

With `i` and `j` for rows and columns:

| Write | Entry, or matrix | Is a covariance when |
| --- | --- | --- |
| `compound(n, rho)` | 1 if `i = j`, else `rho` | `-1/(n-1) < rho < 1` |
| `ar1(n, rho)` | `rho^abs(i - j)` | `-1 < rho < 1` |
| `ar1(time, rho, g)` | `rho^abs(time[i] - time[j])` within `g`, else 0 | `0 < rho < 1`, or whole steps |
| `toeplitz(r)` | `r[abs(i - j) + 1]` | it depends on `r` |
| `same(g)` | 1 if `g[i] = g[j]`, else 0 | always, but of low rank. Add `identity` |
| `block(A, B)` | `A` and `B` on the diagonal | both are |
| `kron(A, B)` | `A[i,j] * B` in block `i, j` | both are |
| `scaled(C, s)` | `s[i] * C[i,j] * s[j]` | `C` is |
| `low_rank(L, s)` | `L L' + diag(s^2)` | `s` is above zero |

Sums of covariances are covariances, and so are entry by entry products. That makes `*` a way to say "and": `same(store) * ar1(week, rho)` is correlation between rows that share a store and are close in time. `ar1(t, rho)` is the same matrix as the kernel `exp(-d / l)` with `l = -1 / log(rho)`.

## Gaussian processes

`f[x] ~ gp(K)` says that the curve's values at any points are jointly normal, with mean 0 and covariance `K(x, x')`. With `d = abs(x - x')`, `s` for the sd and `l` for the length:

| Kernel | K(x, x') | Curves it draws |
| --- | --- | --- |
| `exp_quad(s, l)` | `s^2 exp(-d^2 / (2 l^2))` | smooth without limit |
| `matern52(s, l)` | `s^2 (1 + a + a^2/3) exp(-a)`, `a = sqrt(5) d / l` | twice differentiable |
| `matern32(s, l)` | `s^2 (1 + a) exp(-a)`, `a = sqrt(3) d / l` | once differentiable |
| `periodic(s, l, p)` | `s^2 exp(-2 sin(pi d / p)^2 / l^2)` | repeat every `p` |
| `linear(s, c)` | `s^2 (x - c) (x' - c)` | straight lines through 0 at `c` |
| `white(s)` | `s^2` if it is the same point, else 0 | noise |

`l` is in the units of the column. Note that the length in `periodic` is not: it compares with a sine, which has no units.

### Three ways to fit one

**The exact curve**, `f[x] ~ gp(K)`. Sampled as `f = L e`, with `L` the Cholesky factor of `K`. To keep rounding from sinking it, a millionth of the average variance is added to the diagonal, here and wherever a `kernel` is used as a covariance. Time grows with the cube of the number of different values `n`, and memory with its square. It works with any outcome.

**The curve integrated out**, for an outcome with normal noise:

```
y ~ multi_normal(m, kernel(x, exp_quad(s, l)) + noise^2 * identity(x))
```

The sum `f + noise` is normal too, so `f` needs no parameters at all. A step costs the same `n^3`, but there are far fewer steps, because nothing is left to sample but `s`, `l` and `noise`. Here `n` is the number of rows.

**The approximation**, `hsgp`, for everything larger.

### hsgp

```
f[x] ~ hsgp(matern52(s, l), 60, 1.5)
```

`hsgp(kernel, waves, reach)` is the Hilbert space approximation of [Solin and Särkkä (2020)](https://arxiv.org/abs/1401.5508), in the form that [Riutort-Mayol and others (2023)](https://arxiv.org/abs/2004.11408) made practical. It replaces the curve by a sum of `m` sines on a box `[-B, B]` around the middle of the data. With `S` for half the range of the column, `B = reach * S`:

```text
w[j]   = pi j / (2 B)                               how fast wave j turns
phi[j] = sin(w[j] (x - middle + B)) / sqrt(B)       the wave itself
f(x)   = sum over j of  sqrt(P(w[j])) * phi[j](x) * e[j]
```

`P` is the spectral density of the kernel, which says how much of each speed its curves contain:

```text
exp_quad    P(w) = s^2 sqrt(2 pi) l exp(-l^2 w^2 / 2)
matern32    P(w) = s^2 12 sqrt(3) / l^3 / (3/l^2 + w^2)^2
matern52    P(w) = s^2 (400 sqrt(5) / 3) / l^5 / (5/l^2 + w^2)^3
```

The waves depend on the data alone, so they are worked out once. Only `P` changes as the sampler moves. A step costs `n * m` where the exact curve costs `n^3`.

**Choosing waves and reach.** The box has to reach past the data by more than the curve remembers, and the fastest wave has to be fast enough for the shortest wiggle. For a length `l`, take the larger of the two reaches:

| Kernel | Reach at least, in the middle | Reach at least, at the ends | Waves at least |
| --- | --- | --- | --- |
| `exp_quad` | `3.2 l / S` | `1 + 1.23 l / S` | `1.75 reach S / l` |
| `matern52` | `4.1 l / S` | `1 + 1.33 l / S` | `2.65 reach S / l` |
| `matern32` | `4.5 l / S` | `1 + 1.37 l / S` | `3.42 reach S / l` |

The first and last of these are the paper's rules. The second is this package's own. The curve is held at 0 at the walls of the box, which takes `k(2 (B - S))` from its variance at the ends of the data, with `k` the kernel for an sd of 1. The rule keeps that below 5%. It matters only when the reach is small: at 1.2, a length the paper's rule allows can lose more than half the variance there.

The reach is never below 1.2. Reach and waves pull against each other: a larger reach needs more waves. So set the reach from the longest length you expect and the waves from the shortest. For a column from 0 to 100, `S` is 50. To allow lengths from 5 to 50 with `exp_quad`, take a reach of `3.2 * 50 / 50 = 3.2` and `1.75 * 3.2 * 50 / 5 = 56` waves.

Left out, they are 40 waves and a reach of 2. That covers these lengths, as shares of `S`:

| Kernel | From | To |
| --- | --- | --- |
| `exp_quad` | 0.088 | 0.63 |
| `matern52` | 0.13 | 0.49 |
| `matern32` | 0.17 | 0.44 |

Every `hsgp` adds a line to `Model.notes` with the range for your data. **After a fit, compare the length with that range.** Inside it, the curve is close to the exact one, at the ends of the data too. Below it, the approximation is smoother than the kernel asks for, so add waves. Above it, raise the reach.

**A curve for each group.** `f[x, g] ~ hsgp(...)` gives every level of `g` a curve of its own, with one `s` and `l` between them. It takes `m` parameters for each group.

**Several parts.** `hsgp` takes one kernel. For a sum, give each part a line and add the curves:

```
slow[x] ~ hsgp(exp_quad(s1, 40), 30, 3)
fast[x] ~ hsgp(matern32(s2, 8), 90, 1.5)
y ~ normal(slow[x] + fast[x], noise)
```

**What it can't do.** It runs along one column. `periodic`, `linear` and `white` have no place in it: `gp` takes them, and for a known period a few sines and cosines do the same job. Far outside the data the curve returns to 0, and at the edge of the box it is exactly 0, so to forecast further ahead, include the future rows as blanks. They then count towards `S`.

`fast_gp(s, l)` is `hsgp(exp_quad(s, l), 40, 2)`, draw for draw, without the note.

**How its weights are sampled.** Plenty of data settles the slow waves and leaves the fast ones to the prior. The first 10 weights are therefore sampled half-way between centred and noncentered, `v[j] ~ normal(0, sqrt(s))` with the other `sqrt(s)` in the height, and the rest are noncentered. The model is the same either way. With thousands of different values the paths still get long. See the times below.

### More than one input

A kernel over two columns is a product of one for each, and it needs the curve integrated out:

```
y ~ multi_normal(m, s^2 * kernel(east, exp_quad(1, l1)) * kernel(north, exp_quad(1, l2)) + noise^2 * identity(east))
```

Keep the sd in one place, as here. Two sds that are multiplied can't be told apart.

## What it costs

Time for one gradient, on one core of an Apple M3, natively compiled. A chain of 1,500 steps needs from ten thousand gradients to several hundred thousand.

| Model | One gradient | Memory |
| --- | --- | --- |
| Regression, 1,000,000 rows | 2.7 ms | 0.4 GB |
| Regression, 5,000,000 rows | 15 ms | 1.9 GB |
| `hsgp`, 1,000 values, 40 waves | 0.018 ms | |
| `hsgp`, 10,000 values, 40 waves | 0.17 ms | |
| `gp`, 100 values | 0.19 ms | |
| `gp`, 300 values | 3.9 ms | |
| `gp`, 1,000 values | 143 ms | 0.1 GB |
| `gp`, 2,000 values | 1,700 ms | 0.4 GB |
| `multi_normal` with a `kernel`, 1,000 rows | 146 ms | |

Whole fits, four chains one after another, on simulated curves:

| Model | `gp` | `hsgp` |
| --- | --- | --- |
| `matern52`, 100 values | 252 s | 1.2 s |
| `matern32`, 100 values | 191 s | 1.5 s |
| `exp_quad`, 5,000 values | not tried | 268 s |

In the first two, the posterior means of the kernel's sd and length, and of the curve at one point, agreed to within 4%. In the last, the time went on long paths: about 300 gradients for every step of a chain. Only different values of `x` count, so rounding a finely measured column to a few hundred values is often the best speed-up there is.

### Limits, and how to raise them

Limits are there so that a slip is refused with a message, before memory runs out. `ppl.compile` keeps the ones that suit a browser. `ppl.fit` uses `Bounds.roomy()`. Any of them can be set:

```blood
let bounds = ppl.Bounds { exact: 2000, ..ppl.Bounds.roomy() }
let fit = ppl.fit(model, data, ppl.Options { bounds })?
let model = ppl.compile_within(source, data, false, bounds)?
```

Only the limit moves. The same model, data and seed give the same draws under any of them. `Bounds.cells` is the one that guards memory: each number takes 8 bytes, and a model needs room for values and slopes. The [language](language.md#limits) lists the main ones, and [`ppl.Bounds`](api.md#pplbounds) all of them.

## The sampler

### NUTS

Each draw follows a path through `z` with a random push `p`, keeping the energy `H = -log p(z) + p' A p / 2` nearly constant by leapfrog steps of size `h`:

```text
p = p + h/2 * slope(z)
z = z + h * A p
p = p + h/2 * slope(z)
```

The path doubles, forwards or backwards at random, until its ends start to come back towards each other or it has doubled 10 times (1,023 steps). The draw is picked from the whole path in proportion to `exp(-H)`, leaning towards the later half ([Hoffman and Gelman, 2014](https://arxiv.org/abs/1111.4246), [Betancourt, 2017](https://arxiv.org/abs/1701.02434)). A path whose energy is off by more than 1,000 has **diverged**.

### Warm-up

- **Start.** Every `z` is drawn between -2 and 2, up to 100 times, until the density and its slopes are finite.
- **Step size.** Dual averaging aims the average acceptance at `target`, 0.9 by default.
- **Scales.** `A` is diagonal, and each entry is `sd(z) / sd(slope)`, as in nutpie. For a normal posterior that is its variance, from few draws. Estimates are refreshed about every 10 draws in the first 30% of warm-up and every 80 after that. The last 15% settles the step size alone.
- **Directions.** With `choose`, which `ppl.fit` turns on, each chain also learns a few directions in which the posterior is long or thin, so `A = D (I + U (Q - I) U') D` ([Seyboldt, Carlson and Carpenter, 2026](https://arxiv.org/abs/2603.18845)). It tries them on draws that were not used to find them, and keeps at most 10, and only if they close about two thirds of the gap the scales leave. `joint` turns them on without the test.

Nothing adapts after warm-up, which is what makes the draws valid.

### The other methods

| Setting | What changes |
| --- | --- |
| `local` | WALNUTS ([Bou-Rabee and others](https://arxiv.org/abs/2506.18746)). A step whose energy error is above `-5 log(target)` is halved, up to 10 times, and the path ends where walking back would have chosen differently |
| `micro` | MAMS ([Robnik and others, 2025](https://arxiv.org/abs/2503.01707)). Speed is fixed at 1 and slopes only turn it. One accept or reject for each path, whose length is random |
| `quick` | Pathfinder ([Zhang and others, 2022](https://arxiv.org/abs/2108.03782)). Climbs towards the peak, fits a normal at each stop from the curvature it has seen, and keeps the one closest to the posterior. Its draws are reweighted, and `Run.reach` is the Pareto k of the weights |

### Whole numbers

Discrete parameters have no slopes. After every path each one is updated given the rest. Where chains rarely change their mind, sum them out with `mixture`, `hidden_markov` or `summed`.

## The checks

**R-hat** compares the spread between chains with the spread within them. Each chain is cut in half. Draws are replaced by the normal scores of their ranks, so heavy tails do no harm. It is worked out again for distances from the median, which catches chains that agree on the middle and not on the width, and the larger is reported ([Vehtari and others, 2021](https://arxiv.org/abs/1903.08008)). 1.01 or more means the chains have not settled.

```text
W = average variance within a half-chain        B = variance of the half-chains' means
R-hat = sqrt(((n - 1)/n W + B) / W)
```

**Effective draws** are the independent draws that would pin a mean down as well: the number of draws over `1 + 2 * (sum of autocorrelations)`, with the sum cut off by Geyer's rule. `Summary.bulk` is for the middle, and `Summary.tail` is the smaller of those for the 5% and 95% quantiles. 400 of each is a good least.

**Intervals** are the 3% and 97% quantiles of the draws: a central 94%.

**Leaving one out.** `ppl.loo.score` estimates how well each value would be predicted by a fit without it, from the draws of the fit with it. Each draw is weighted by `1 / p(y[i] | draw)`, and the largest weights are smoothed with a generalised Pareto ([Vehtari and others, 2024](https://arxiv.org/abs/1507.02646)). Its shape `k` says whether that can be trusted: below `min(1 - 1/log10(draws), 0.7)`. The standard error of a total over `n` values is `sqrt(n * variance)`. For a difference between two models use `ppl.loo.apart`, which takes it from the value by value differences.

**Recovery.** `ppl.recover` draws a truth from the posterior, simulates data from it, fits both data sets together and ranks the truth among the new draws. Over many rounds the ranks should be level ([Säilynoja and others, 2025](https://arxiv.org/abs/2502.03279)).
