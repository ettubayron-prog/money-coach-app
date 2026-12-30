# Money math

Every calculation, its rule and an example you can check by hand. All names and amounts are made up.

Money is stored with 2 decimals. Where amounts are compared, they are compared as whole cents or after rounding to the cent, so `0.10 + 0.20` equals `0.30`.

## Safe to spend (`lib/budget.ts`)

**Rule:** cash minus what you owe on cards minus bills due in the next 14 days, and no more than what is left in this month's budgets; a cash shortfall shows as negative.

Cash $642.18, card $86.40, bills $32.99: `642.18 − 86.40 − 32.99 = 522.79`. Budgets have $600 left, so it shows **$522.79**. With $400 left in budgets it would show $400.00.

**Per day:** that number divided by the days it has to last, counting today: to the end of the month, or to the day before payday when payday comes later. On Dec 30 with payday on Jan 8 that is 9 days: `522.79 / 9 =` **$58.09 a day**. Dividing by the 2 days left in December would say $261.40 a day and leave nothing for the week after.

## Month budgets and refunds (`lib/budget.ts`)

**Rule:** a budget is used by expenses, and money back on a credit card gives it back.

Budget $100, spent $60, refunded $20: `100 − (60 − 20) =` **$60 left**.

**Pace:** "over" when spent is more than the budget, "at risk" when the share spent is more than 20 points ahead of the share of the month gone. $70 of $100 with 40% of the month gone: `70% − 40% = 30` points, **at risk**.

## Bills due (`lib/budget.ts`)

**Rule:** every scheduled payment due up to the end date (overdue ones too), plus expected subscription charges that aren't already scheduled.

Today is Jan 10. Phone due Jan 10 ($10), rent overdue since Jan 1 ($5): **both count, $15**.

## Card payoff (`lib/card.ts`)

**Rule:** each month add one twelfth of the APR on the balance, rounded to the cent, then take off the payment.

$100 at 24%, paying $60: month 1 `100 + 2.00 − 60 = 42.00`; month 2 `42 + 0.84 − 42.84 = 0`. **2 months, $2.84 interest.** At 0% APR, $100 paid $25 at a time takes 4 months. A $0 balance takes 0 months. Past 600 months it says "more than 50 years".

## Utilization and statement dates (`lib/card.ts`)

**Rule:** balance divided by limit; up to 10% is good, up to 30% okay, above that high.

$120 on a $500 limit: `120 / 500 = 24%`, **okay**. To get to 30%: `max(0, 120 − 150) = $0`; to 10%: `120 − 50 =` **$70**. A closing day of 31 means Feb 28, or 29 in a leap year.

## Rewards (`lib/credit.ts`)

**Rule:** a year of your average monthly spending times each category's rate, minus the annual fee.

$100 a month at 3% and $50 at 1%, $10 fee: `36 + 6 − 10 =` **$32**.

## Goal pace (`lib/goals.ts`)

**Rule:** what's left divided by the pay periods left (one every 14 days), rounded up to the cent; "behind" when you are more than 2% of the target under a straight line from start to date.

$100 left, 42 days, 3 paychecks: `100 / 3 = 33.333…`, **$33.34** each (three of $33.33 would leave you a cent short).

## Recurring payments (`lib/recurring.ts`, `lib/ledger.ts`)

**Rule:** the same merchant, a similar amount and a regular gap. Monthly needs 3 charges, or 2 of exactly the same amount; weekly needs 4.

$12.99 on Jan 14, Feb 14, Mar 14: **monthly**, next one expected 30 days later, Apr 13.

## Paycheck matching (`lib/paycheck-math.ts`)

**Rule:** a logged paycheck and a bank deposit are the same money when they are at most 3 days and 20% apart.

Logged Jan 8, $400. A $400 deposit on Jan 11 matches; on Jan 12 it does not.

## Pay (`lib/paycheck-math.ts`) and next payday (`lib/next-steps.ts`)

**Rule:** gross is hours times rate; estimated take-home is gross times your take-home percent. The next payday follows the usual weekday and rhythm of the last 4.

`22.5 × 20.05 = 451.125 →` **$451.13** gross; `451.13 × 82% = 369.9266 →` **$369.93**. Fridays, then one deposit on Saturday Jan 9: the next is still a Friday, **Jan 22**.

## Repeating bills (`lib/schedule.ts`)

**Rule:** monthly and yearly dates are counted from the saved due date, using the last day in shorter months.

Due Jan 31: Feb 28, Mar 31, Apr 30.

Known limit: tapping **Paid** saves the next date, so a bill due on the 31st that you mark paid in January is stored as Feb 28 and stays on the 28th. Fixing that needs a new database column.

## Two equal purchases, and dates

Two $3 coffees on one day are both kept: the second gets occurrence number 2 in its duplicate fingerprint. Re-importing the same file adds nothing. "Today" is the date in New York, including both clock changes.
