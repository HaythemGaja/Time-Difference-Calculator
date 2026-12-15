# Time Difference Calculator

A single-file calculator (`index.html`) that compares a start and end
time, optionally over a number of days or between two calendar dates,
and shows the difference as years-months, days-hours-minutes, and
total hours-minutes. There is no build step and there are no
dependencies to install.

## Running it

Open `index.html` in a browser (double-click works), or serve this
folder with any static file server. The page loads the Roboto font
from Google Fonts; without a network connection it falls back to the
system sans-serif font.

All dates and times are read in your browser's local time zone. There
is no time-zone selector.

## Inputs

- **Start Time / End Time** — `HHMM`, four digits (for example
  `0930`). Shorter digit strings are padded on the left, so `900`
  means 09:00 and `30` means 00:30.
- **Diff. in Days** — a whole number of days, or empty for zero.
  Negative, fractional, or very large values are marked invalid.
- **Start Date / End Date** — `DDMMM` or `DDMMMYY`, for example
  `12Jun` or `12Jun25`. When both dates are present and valid they
  override Diff. in Days; a single date on its own has no effect.
  Impossible dates (such as `31Feb25`) are marked invalid.

Two fixed conventions:

- A two-digit year always means `20YY`, so `12Jun99` is in 2099.
- Without a year, both dates use the current year, so `28Dec` to
  `03Jan` is read within one calendar year and the end is before
  the start.

Invalid input blocks the calculation and shows `---` in the result
columns.

## Results

- **Y-M** is a calendar years/months difference between the entered
  dates and times (whole months, borrowing from the next unit when
  the end day or time is earlier in the month). It shows `---` when
  no valid pair of dates is entered, and `0, 0` when the end is
  before the start.
- **D-H-M** and **H-M** are elapsed clock time. A day on which the
  clocks go forward counts 23 hours and a day on which they go back
  counts 25 hours (23.5/24.5 in zones with a 30-minute shift). If
  the end is before the start, these columns show the negative
  elapsed time.
- A time that does not exist because the clocks jump forward (for
  example 02:30 on the spring-forward day in America/New_York) is
  treated as the rolled-forward time (03:30) for the elapsed
  results. A time that occurs twice when the clocks go back (for
  example 01:30 on the fall-back day) is treated as its first
  occurrence.

The Light / Dark / Auto theme buttons are in the header. Auto is
light from 06:00 to 18:00 local time and dark otherwise. The choice
is saved to `localStorage` under `calculatorTheme` where storage is available.

## Tests

The tests need Node.js 18 or later (`node:test`, no dependencies,
nothing to install). From this folder:

```
node --test tests/calculator.test.mjs
```

The suite sets the `America/New_York` zone itself for its DST cases,
so the machine needs IANA time-zone data for that zone (included
with normal Node.js installations). `CHANGES-EMBER.md` records what
each review pass changed and found.
