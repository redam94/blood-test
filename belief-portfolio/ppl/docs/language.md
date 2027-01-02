# The language

A model is a few lines of text. Each line says what something is: a parameter with a prior, an outcome, or a quantity worked out from the rest.

```
# Each shop has its own usual level, near a shared one.
typical ~ normal(50, 20)
spread ~ half_normal(10)
level[shop] ~ normal(typical, spread)
noise ~ half_normal(10)
sales ~ normal(level[shop], noise)
```

Here `shop` and `sales` are columns of the data. Everything else is made up by the model.

- `~` draws from a distribution, and `=` works something out.
- A name has to be defined above the line that uses it, or be a column.
- Spreads are standard deviations, not variances or precisions.
- `+ - * / ^` work number by number, `@` multiplies matrices, and `< <= > >= == !=` give 1 or 0.
- `#` starts a comment. A statement can go over several lines while a bracket is open.

`ppl.fit` reports every parameter, and every quantity made with `=` that isn't one value for each row.

## Basics

```
slope ~ normal(0, 1)
```

A new name on the left is a parameter with a prior.

```
y ~ normal(slope * x, noise)
```

A column on the left is observed data, one row at a time.

```
odds_ratio = exp(slope)
```

Anything worked out from the rest. Single numbers and group values are reported too.

**Blank cells.** Leave a cell empty or write `NA`. A blank outcome is predicted, except where several columns share a line or a `kernel` does. A blank predictor needs a model of its own above the line that uses it, such as `x ~ normal(0, 1)`, and is then estimated. Both assume the cell isn't blank because of the value it would have held.

## Groups

```
effect[school] ~ normal(mu, tau)
```

One parameter for each value in the school column. Add `noncentered` at the end if chains diverge.

```
(a[g], b[g]) ~ multi_normal((0, 0), (s, t), lkj(2))
```

Effects that vary together. The brackets hold the means and the sds, and `lkj` is the prior for the correlations, which are reported too. Columns from the data can go on the left instead.

```
gain = mean(sales_from_tv, region)
```

A summary for each group. `sum`, `sd`, `min` and `max` work the same way, and `quantile(x, 0.9, region)` gives the value that 90% lie below. Leave out the group to summarise every row.

```
gap = gain["North"] - gain["South"]
```

Picks single groups by name, in quotes.

```
tests.lift ~ normal(effect[tests.region], tests.error)
```

Reads a second table at its own length. `tests` is a second table, passed behind the main one with `ppl.enclose`. It isn't joined. `effect[tests.region]` picks the effect each test is about. Join a table when every main row needs something from it. Read it like this when its rows are measurements of their own, so that each one counts once.

## Whole numbers and mixtures

```
count ~ poisson(4)
```

A discrete distribution makes a whole-number parameter. Chains can be slow to change its mind, so when you can, sum it out with `mixture`.

```
early = if(year < change, a, b)
```

Comparisons give 1 or 0, and `if` picks between two values, row by row.

```
y ~ mixture([p, 1 - p], normal(a, s), normal(b, s))
```

Each row comes from one of several distributions, with these chances. `mixture([p, 1 - p], point(0), poisson(r))` allows for extra zeros. Keep the parts in order, as in `b = a + gap`, so that chains agree on which is which.

## Limits and ratings

```
y ~ censored(normal(m, s), 0, 100)
```

For readings that stop at a limit. A value at the limit means that far or further. Write `inf` or `-inf` where there is no limit. A limit can be a column too, as in `months ~ censored(weibull(2, scale), -inf, if(ended == 1, inf, months))` for people still being followed.

```
y ~ truncated(normal(m, s), 0, inf)
```

For values that could never have been seen outside the limits. This works for priors too.

```
rating ~ ordered_logistic(b * x, cuts)
```

For ratings from 1 up, with `cuts[4] ~ ordered(normal(0, 2))` above it for five steps. Leave the intercept out, since the cuts do its job.

## Time

```
level[week] ~ random_walk(sd)
```

Starts at 0 and takes a normal step each time. `level[week] ~ ar(rho, sd)` is pulled back towards 0 when `rho` is between -1 and 1. Weeks go in number order. Add `noncentered` at the end when the data say little about each week.

```
y ~ normal(a + rho * lag(y, 0), s)
```

Each row leans on the row before it, so put the rows in time order. The second value stands in for the row before the first. `lag(y, 0, store)` looks back within each store. Blank rows at the end are forecast.

```
stock = adstock(ads, rate, store)
```

What this week's advertising leaves behind for the weeks after it. Each row is `ads` plus `rate` times the row before, so `rate ~ beta(2, 2)` is the share that carries over. Name the column that says which series a row belongs to, and each one starts afresh. Leave it out when there is only one. Put the rows in time order.

```
level = cumsum(trend)
```

A running total, for a trend that itself wanders.

## Your own parts

```
curve(x, half) = x / (x + half)
```

A function, for use on the lines below it.

```
level = scan(step, 0, spend, rate)
```

Goes from row to row, with `step(before, x, rate) = rate * before + x` above it. Start with a list, such as `[1, 0]`, to carry several numbers along. Best kept to a few hundred rows.

```
S = ode(slope, [0.99, 0.01], day, rate)
```

A differential equation. `slope(t, s, rate)` gives how fast each part of `s` changes. The list is the state at time 0. It takes 40 fixed steps or more, which suits smooth curves and not sudden ones.

```
log_density(-abs(y - m) / s - log(s))
```

Adds a likelihood of your own, one value for each row. Nothing can be simulated from it, so that part of a model check is missing.

```
lift = mean(mu - do(ads = 0, mu))
```

What would follow if you set something by hand. `do` works out again every definition that leans on it. Set several at once with `do(ads = 0, price = 2, mu)`. `standardize` keeps the scale of the data. Outcomes stay as observed, so with `lag` you get the effect in the same row and not what it would lead to later. The answer is causal only if the model is.

## Easier sampling

```
change ~ uniform_int(1, 100) summed
```

Goes through every value of a single whole number instead of jumping between them. Try it when chains get stuck. Each step costs more.

```
u[store] ~ guided(normal(0, s), sales ~ poisson_log(a + b * x))
```

Group effects measured from their most likely values (a Laplace approximation, corrected, so the posterior is exact). It writes the outcome's line too: the log rate is `a + b * x + u[store]`. It helps most with counts and many rows in each group. Yes or no outcomes work too, but are often faster without it.

```
u[store] ~ integrated(normal(0, s), sales ~ normal(a + b * x, e))
```

Group effects worked out with algebra instead of sampled, for normal outcomes. The sampler never moves them, so a thousand groups cost no more steps than ten. They are drawn afterwards, and mean what they always do. Nothing else may depend on them except quantities you compute with `=`.

## Hidden states and many effects

```
y ~ hidden_markov([1, 1], move, normal(a, s), normal(b, s))
```

Each row comes from a state that tends to last. The list says how likely each state is at the start, and `move[2, 2] ~ dirichlet(2)` above it holds the chances of going from one to another, a row for each state you leave. Add a column at the end to start afresh in each group. Keep the levels in order, as in `m[2] ~ ordered(normal(0, 5))`, so that chains agree on which state is which.

```
share = mean(in_state(y, 2))
```

How likely each row was to be in that state, given every row. It is worked out after each draw, so only quantities you compute with `=` can use it.

```
b[12] ~ horseshoe(0.5, 2)
```

For many effects of which few matter. Most are pulled close to zero and the rest are left alone. The first number is how close to zero most of them sit, and the second how large the real ones can be. Put the columns on one scale, and set the target acceptance to 0.99.

```
b[12] ~ r2d2(0.5, 4, noise)
```

Starts from how much of the outcome the columns explain together: here about half, held as firmly as 4 earlier observations would. The effects then share that out.

## Matrices

```
b[3] ~ normal(0, 1)
```

A vector of 3. `B[school, 2]` and `B[3, 2]` are matrices. `b[2]`, `B[school, 1]` and `B[1]` pick entries and rows, counting from 1.

```
X = [1, price, ads]
```

Columns side by side make a matrix, and `X @ b` multiplies. `[1, 2]` is a vector and `[[1, 2], [3, 4]]` a matrix, row by row. Also `transpose inverse solve cholesky logdet diag diagonal identity softmax`.

```
[y1, y2] ~ multi_normal(X @ B, S)
```

Several columns, each row one draw. Also `multi_student_t(df, mean, S)`, `multinomial(p)` and `dirichlet(a)`. A covariance can be written out, or built as `diag(s) @ C @ diag(s)` with `C[2, 2] ~ lkj(2)`. `wishart` and `inv_wishart` work as priors too.

## Covariance structures

A covariance with a pattern needs only a few numbers, where a free one needs one for every pair. Each of these makes a matrix that works wherever a covariance does.

| Write | For |
| --- | --- |
| `compound(3, rho)` | the same correlation between every pair |
| `ar1(5, rho)` | `rho` one step apart, `rho^2` two steps apart, and so on |
| `toeplitz([v, c1, c2])` | the variance, then a covariance for each distance. End with zeros for a band |
| `block(A, B)` | separate groups: `A` and `B` along the diagonal, zero between them |
| `kron(A, B)` | every pair of two patterns, such as 3 products in 4 quarters. `B` moves fastest |
| `scaled(C, sds)` | a correlation `C` and one sd, or one for each row, as in `diag(sds) @ C @ diag(sds)` |
| `low_rank(L, sds)` | `L @ transpose(L)` plus an sd of its own for each row: many things driven by a few |

They add, multiply and nest:

```
rho ~ uniform(0, 1)
s[3] ~ half_normal(1)
[y1, y2, y3] ~ multi_normal(0, scaled(ar1(3, rho), s))
```

### Across the rows of the data

Give a column in place of a size, and the matrix has a side for each data row. The order of the rows then makes no difference.

```
y ~ multi_normal(m, shared^2 * same(store) + drift^2 * ar1(week, rho, store) + noise^2 * identity(week))
```

| Write | For |
| --- | --- |
| `same(store)` | 1 where two rows share a store, and 0 elsewhere |
| `compound(store, rho)` | 1 for a row with itself, `rho` with others from its store, and 0 elsewhere |
| `ar1(week, rho, store)` | fades with the weeks between two rows of one store. Leave the store out for a single series |
| `identity(week)` | each row by itself. Any column will do |

A `kernel` takes part too: `kernel(week, exp_quad(sd, length)) * same(store)` gives every store a curve of its own.

- These go up to 100 by 100 in the browser and 1,000 by 1,000 in `ppl.fit`, so up to that many data rows. See [limits](#limits).
- `compound` over groups of `n` needs `rho` above `-1/(n - 1)`, and `ar1` needs it between -1 and 1. Times that fall between whole steps need it above 0. `uniform(0, 1)` is a safe prior.
- Two rows at the same time in one series would be copies of each other. `ar1` with a group refuses them. Without one, you get a note, and the model needs some noise from `identity(week)`.
- `toeplitz` doesn't always give a covariance. Fixed numbers that fail are refused, and the sampler steps back from parameters that do.
- In `low_rank`, `L` and `-L` fit equally well, so chains can settle on opposite signs. If every row should follow the factor the same way, use `L[5] ~ half_normal(1)`, and put a minus on any column that runs the other way. Otherwise leave `L[5] ~ normal(0, 1)`, add `loading = if(L[1] < 0, -1, 1) * L`, and read `loading`. The warning about `L` itself is then expected. Limiting one loading alone isn't enough: chains still get stuck.
- If a model defines a function with one of these names, its own is used.

## Smooth curves

```
f[week] ~ hsgp(matern52(sd, length))
```

A smooth curve along a numeric column, centred on zero. This is an approximation that stays quick with thousands of different values, for any kind of outcome. It takes `exp_quad`, `matern52` or `matern32`, from smoothest to roughest. Two more numbers size it, as in `hsgp(matern52(sd, length), 60, 1.5)`: the waves it is made of, 40 if left out, and how far the box around the data reaches, in halves of the column's range, 2 if left out. Each one adds a note with the lengths it is good for. If the fitted length is shorter, add waves. If it is longer, raise the reach. [How to choose them](math.md#hsgp).

```
f[week, store] ~ hsgp(exp_quad(sd, length))
```

A curve for each store, all with the same sd and length.

```
f[week] ~ fast_gp(sd, length)
```

Short for `hsgp(exp_quad(sd, length), 40, 2)`. It suits lengths between a tenth and two thirds of half the column's range.

```
f[week] ~ gp(exp_quad(sd, length))
```

The full Gaussian process. Time grows with the cube of the number of different values, so a hundred take minutes. Kernels add and multiply: `exp_quad(sd, length)`, `matern32(sd, length)`, `matern52(sd, length)`, `periodic(sd, length, period)`, `linear(sd, center)` and `white(sd)`. With normal noise, `y ~ multi_normal(m, kernel(week, exp_quad(sd, length) + white(noise)))` is much faster.

## Every distribution

Their densities are [written out](math.md#distributions).

<!-- list: distributions -->
| Write | For |
| --- | --- |
| `normal(mean, sd)` | a bell curve |
| `half_normal(sd)` | zero or more, for spreads |
| `student_t(df, center, scale)` | a bell curve that allows outliers |
| `lognormal(log_mean, log_sd)` | above zero, with a long tail |
| `exponential(rate)` | above zero, most often small |
| `gamma(shape, rate)` | above zero |
| `beta(a, b)` | a share between 0 and 1 |
| `uniform(low, high)` | anywhere between two numbers |
| `bernoulli(chance)` | yes or no, from a chance |
| `bernoulli_logit(log_odds)` | yes or no, from log odds |
| `poisson(rate)` | a count |
| `poisson_log(log_rate)` | a count, from a log rate |
| `neg_binomial(mean, shape)` | a count with extra spread |
| `binomial(trials, chance)` | successes out of a number of tries |
| `binomial_logit(trials, log_odds)` | successes, from log odds |
| `categorical(weights)` | one of several choices |
| `ordered_logistic(center, cuts)` | a rating from 1 up |
| `uniform_int(low, high)` | any whole number between two |
| `cauchy(center, scale)` | a bell curve with very long tails |
| `half_cauchy(scale)` | zero or more, with a long tail |
| `laplace(center, scale)` | a sharp peak at the centre |
| `logistic(center, scale)` | a bell curve with longer tails |
| `inv_gamma(shape, scale)` | above zero, for variances |
| `weibull(shape, scale)` | a time until something happens |
| `mixture(weights, dist(...), dist(...))` | rows from several distributions |
| `hidden_markov(start, move, dist(...), dist(...))` | rows from a state that comes and goes |
| `censored(dist(...), low, high)` | readings that stop at a limit |
| `truncated(dist(...), low, high)` | nothing outside the limits |
| `ordered(dist(...))` | a vector that only goes up |
| `point(value)` | exactly one value, in a mixture |
| `multi_normal(means, covariance)` | several that vary together |
| `multi_student_t(df, means, covariance)` | several together, with outliers |
| `dirichlet(weights)` | shares that add up to 1 |
| `multinomial(shares)` | counts over several choices |
| `lkj(shape)` | a correlation matrix |
| `wishart(df, scale)` | an inverse covariance |
| `inv_wishart(df, scale)` | a covariance |
| `fast_gp(sd, length)` | a smooth curve, quickly |
| `hsgp(kernel, waves, reach)` | a curve with a kernel of your choice, quickly |
| `gp(kernel)` | a smooth curve, exactly |
| `random_walk(sd)` | a level that drifts |
| `ar(rho, sd)` | a level that is pulled back |
| `horseshoe(scale, slab)` | many effects, most of them near zero |
| `r2d2(share, certainty, sd)` | many effects that share what is explained |
| `guided(dist(...), outcome ~ dist(...))` | group effects from their peak |
| `integrated(normal(...), outcome ~ normal(...))` | group effects worked out, not sampled |
<!-- end -->

The ends of `uniform` and `uniform_int` are numbers or data, not parameters.

## Every function

<!-- list: functions -->
| Write | For |
| --- | --- |
| `standardize(x)` | centred, in units of its sd |
| `exp(x)` |  |
| `log(x)` |  |
| `sqrt(x)` |  |
| `square(x)` |  |
| `abs(x)` |  |
| `logistic(x)` | log odds to a chance |
| `log1p(x)` | log(1 + x) |
| `tanh(x)` |  |
| `sin(x)` |  |
| `cos(x)` |  |
| `lgamma(x)` |  |
| `sum(x, group)` | one total, or one for each group |
| `mean(x, group)` | one average, or one for each group |
| `sd(x, group)` | how spread out, overall or in each group |
| `min(x, group)` | the smallest, overall or in each group |
| `max(x, group)` | the largest, overall or in each group |
| `quantile(x, share, group)` | the value that this share lies below |
| `adstock(x, rate, group)` | effects that carry over from row to row, within each group if one is named |
| `lag(x, first)` | the row before |
| `cumsum(x)` | a running total |
| `in_state(y, number)` | how likely each row was in that hidden state |
| `if(test, yes, no)` | one value or the other |
| `do(name = value, expression)` | what would follow from setting it |
| `scan(step, start, x)` | go from row to row |
| `ode(slope, start, time)` | a differential equation |
| `log_density(x)` | a likelihood of your own |
| `softmax(x)` | a vector to shares |
| `transpose(A)` |  |
| `inverse(A)` |  |
| `solve(A, b)` |  |
| `cholesky(A)` |  |
| `logdet(A)` |  |
| `diag(x)` | a vector to a diagonal matrix |
| `diagonal(A)` |  |
| `identity(n)` | ones on the diagonal: give a size, or a column for the data rows |
| `compound(n, rho)` | the same correlation for every pair, or within each group of a column |
| `ar1(n, rho)` | a correlation that fades with each step |
| `toeplitz(r)` | a covariance for each distance from the diagonal |
| `same(group)` | 1 where two rows share a group, and 0 elsewhere |
| `block(A, B)` | matrices along the diagonal, nothing between them |
| `kron(A, B)` | every pair of two patterns |
| `scaled(C, sds)` | a correlation matrix to a covariance |
| `low_rank(L, sds)` | a few shared factors, and an sd of its own for each |
| `kernel(x, exp_quad(sd, length))` | a covariance along a column |
| `exp_quad(sd, length)` | a kernel for smooth curves |
| `matern32(sd, length)` | a kernel for rough curves |
| `matern52(sd, length)` | a kernel in between |
| `periodic(sd, length, period)` | a kernel that repeats |
| `linear(sd, center)` | a kernel for straight lines |
| `white(sd)` | a kernel for noise |
<!-- end -->

## Limits

| What | `ppl.compile`, and the browser | `ppl.fit` | In `ppl.Bounds` |
| --- | --- | --- | --- |
| Rows in a table | 200,000 | 5,000,000 | `rows` |
| Columns in a table | 200 | 2,000 | `columns` |
| Continuous parameters, and discrete ones | 500 of each | 20,000 of each | `parameters` |
| Different values in a grouping column | 500 | 10,000 | `levels` |
| Different values for an exact `gp`, and sides of a covariance across rows | 100 | 1,000 | `exact` |
| Columns in one `multi_normal` | 10 | 30 | `together` |
| Length of a model, in characters | 20,000 | 200,000 | `source` |
| Numbers kept at once | 20,000,000 | 200,000,000 | `cells` |

These can be [raised](math.md#limits-and-how-to-raise-them), and the larger ones are not a promise of speed: see [what it costs](math.md#what-it-costs). `summed` goes through 500 values at most whatever the bounds.

A model that goes past one of them is refused with the reason. It is never cut short.
