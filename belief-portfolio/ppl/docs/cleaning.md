# Cleaning data

A model needs a tidy table, and files rarely are. `ppl.prepare` takes the text of a file and a list of steps in plain words:

<!-- example: clean -->
```blood
/// Clean a table in plain words, then fit it.
namespace examples.clean

const RAW: str = "store,temp,sales\nNorth,-999,120\nnorth,14,150\nSouth,18,190\nsouth,21,230\nSouth,24,250\nnorth,11,130\n"

const MODEL: str = r#"
temp ~ normal(15, 10)
base ~ normal(100, 50)
warm ~ normal(0, 20)
noise ~ half_normal(30)
sales ~ normal(base + warm * (temp - 15), noise)
"#

pub fn main() fails { std.sys.IoError, std.Malformed, ppl.Bad } {
    provide { std.sys.Host } {
        // What looks wrong with the table, and a step that would deal with it.
        for c in ppl.prepare(RAW, [], 0).sheet.concerns() {
            std.sys.Stdio.write_out("${c.message}\n    ${c.cures[0].1}\n")?
        }
        let clean = ppl.prepare(RAW, ["treat -999 as blank in temp", "tidy store"], 2)
        if clean.trouble.len() > 0 {
            std.sys.Stdio.write_out("Step ${clean.done.len() + 1}: ${clean.trouble}\n")?
            return
        }
        std.sys.Stdio.write_out(ppl.fit(MODEL, clean.sheet.csv(), ppl.Options {})?.table())?
    }
}
```
<!-- end -->

Steps run in order, from the original. A step that can't be done stops the ones after it, and `Cleaned.trouble` says why. It never does half of it. `Cleaned.done` says how many rows and cells each step changed.

`Sheet.concerns` looks for what usually goes wrong, such as duplicate rows, numbers stored as text or codes that stand for a blank, and names the step that would fix it. If a file can't be read at all, `ppl.first_aid` suggests the steps that would let it.

## Steps

Reading steps come first. The rest can go in any order.

| Step | What it does |
| --- | --- |
| `skip first 2 lines` | Passes over titles above the names |
| `pad short rows` | Fills rows that are too short with blanks |
| `number repeated names` | Tells columns with the same name apart |
| `keep rows where sales > 0 and store = "North"` | Keeps some rows |
| `remove rows where sales > 1000` | Leaves some out |
| `remove rows with blanks in sales` | Leaves out rows with a blank there, or anywhere without `in` |
| `remove duplicate rows` | Keeps one of each |
| `remove repeats of store, week` | Keeps the first row of each combination |
| `sort by store, week descending` | Each column has its own direction |
| `treat -999 as blank in temp` | For codes that mean "missing" |
| `fill blanks in temp with median` | Or `mean`, `previous`, `most common`, or a value |
| `replace N with North in store` | Changes whole cells |
| `tidy store` | Makes names that differ only in capitals or spaces the same |
| `merge rare values of store under 2 as other` | Puts small groups together |
| `read price as number` | Understands currencies, percent signs and thousands |
| `read day as date` | Turns dates into year-month-day |
| `limit sales between 0 and 500` | Pulls values outside in to the nearest limit |
| `sales_log = log(sales)` | Makes a column, or replaces one |
| `rename temp to warmth` | Changes a column's name |
| `drop price` | Takes a column out |
| `keep columns store, sales` | Drops the rest |
| `summarise by store: total = sum(sales)` | One row for each group |
| `stack tv, ads into channel, spend` | Columns into rows |
| `spread spend by channel` | Rows into columns |
| `join prices by store` | Adds another table's columns to the rows that match |
| `add rows of february` | Puts another table's rows underneath |

The last two take a table given to `ppl.prepare_with`. A join is refused if a row matches several in the other table, because that would count data twice.

## Formulas

<!-- list: formulas -->
| Write | For |
| --- | --- |
| `log(x)` | natural logarithm |
| `log10(x)` | logarithm to base 10 |
| `exp(x)` | the reverse of log |
| `sqrt(x)` | square root |
| `abs(x)` | distance from zero |
| `round(x, digits)` | to so many digits, or none |
| `floor(x)` | down to a whole number |
| `ceiling(x)` | up to a whole number |
| `bin(x, width)` | the start of its bin |
| `standardize(x, group)` | in sds from the mean, of all rows or of its group |
| `mean(x, group)` | of all rows, or of its group |
| `sum(x, group)` | the same for sums |
| `median(x, group)` | the middle one |
| `sd(x, group)` | standard deviation |
| `min(x, y)` | the smaller of two, or the smallest of a column or group |
| `max(x, y)` | the larger of two, or the largest of a column or group |
| `count(x, group)` | how many aren't blank |
| `first(x, group)` | the first that isn't blank |
| `last(x, group)` | the last that isn't blank |
| `cumsum(x, group)` | the sum so far |
| `lag(x, rows, group)` | from so many rows before |
| `row()` | the row's number |
| `if(test, a, b)` | a where the test holds, b where it doesn't |
| `contains(text, "word")` | 1 where the word is in the text |
| `lower(text)` | in small letters |
| `upper(text)` | in capitals |
| `days(date)` | days since the earliest date |
| `year(date)` |  |
| `month(date)` | 1 to 12 |
| `day(date)` | of the month |
| `weekday(date)` | 1 for Monday to 7 for Sunday |
<!-- end -->

`+ - * / ^`, comparisons, `and`, `or` and `not` work as you would expect. Text goes in quotes.
