# CHANGES-EMBER — Perfecting pass (fresh eyes)

Scope: `index.html` only (single-file static app, no build, no prior tests),
plus a new test file. No redesign, no new features, no layout or visible
content changes. The one removal (favicon link) and the one invisible
addition (aria-labels) are disclosed below. No git commands were run.

## Fixes applied

### 1. Impossible calendar dates passed validation

- Before: `validateInput` only checked the shape `DDMMM[YY]` with a regex.
  `31feb25`, `29feb25`, `31apr25`, `00jan25`, `12xyz25`, `99zzz99`,
  `32jan25` all validated. `31Feb25` then rolled over to Mar 3 in the
  `Date` parser and produced garbage results (e.g. D-H-M days `-2`).
- Fix: new `isValidDateString` checks the month abbreviation against a
  real month list, the day against that month's length, and Feb 29
  against leap years (current year for 5-char dates, `20YY` otherwise).
- After: impossible dates are marked invalid and the calculation shows
  `---` in every result column.

### 2. Invalid Diff-in-Days still computed when no dates were entered

- Before: typing `-5` or `1.5` in Diff. in Days (possible in a
  `type="number"` field) marked the field invalid, but the gating
  condition let the calculation run anyway when both date fields were
  empty (or only one date was filled). Result: `-5` days / `-119` hours
  for `-5` with 00:00 to 01:00.
- Fix: the calculation is now blocked when Diff. in Days is invalid,
  unless both dates are present and valid (dates override Diff. in
  Days, as before).
- After: `-5` / `1.5` with no dates, or with only one date, shows `---`.
  With both valid dates the diff is still ignored and dates are used.

### 3. Date spans crossing a DST transition lost or gained an hour/day

- Before: the D-H-M path floored the midnight-to-midnight millisecond
  difference by 24h, ignoring the entered times. In America/New_York:
  09Mar25 to 10Mar25 (spring forward, 23 elapsed hours) showed `0`
  total hours; 02Nov25 to 03Nov25 (fall back, 25 elapsed hours) showed
  24; 08Mar25 to 10Mar25 showed 24 instead of 47.
- Fix: both datetimes now get `setHours` (as the Y-M path already did)
  and total minutes are the rounded elapsed difference.
- After: 23h, 25h and 47h respectively. Behavior change to note: spans
  crossing a DST change now report elapsed time. Spans that do not
  cross a transition are unchanged.

### 4. Negative differences decomposed into parts that did not sum back

- Before: `Math.floor` on negative quotients mixed with signed `%`.
  A -30 minute difference showed D-H-M parts summing to -1530 and H-M
  parts summing to -90; a -1500 minute difference showed D-H-M summing
  to -2940.
- Fix: `Math.trunc` for the day/hour divisions, matching the sign
  behavior of `%`.
- After: parts always sum to the true difference (e.g. -1500 minutes
  shows D-H-M `-1, -1, 0` and H-M `-25, 0`).

### 5. Unknown stored theme crashed page load

- Before: `setTheme('bogus')` threw `TypeError` (null `classList`),
  because the value is read from `localStorage` at load and no button
  matches an unknown value. The throw happened before the initial rows
  were added. `localStorage` read/write could also throw in contexts
  where storage is unavailable.
- Fix: unknown values fall back to `auto`; storage access is wrapped
  in try/catch; the active-button lookup is null-guarded.
- After: a corrupt stored value applies the auto theme and rows load.

### 6. Removal: broken favicon link

- The page linked `favicon.png`, which is not in this tree, so every
  load requested a missing file (404). Removed the comment and link.
  Disclosure: the page now shows no custom favicon, which matches what
  the tree could ever serve. Add the file back and restore the link if
  the owner wants a favicon.

### 7. Invisible accessibility fix: aria-labels on generated inputs

- The five inputs created per row had placeholders only. Each now has
  an `aria-label` (e.g. `Start date, DDMMM or DDMMMYY`). Attributes
  only; no visible layout or content change.

## Found, not fixed (owner decision needed)

1. **5-char dates always use the current year.** `28Dec` to `03Jan`
   reads as end-before-start: Y-M clamps to `0, 0` and D-H-M now shows
   a consistent negative. Mechanism: `dateStr.length === 5` selects
   `currentYear` for both dates. Not fixed because automatically adding
   a year to the end date is indistinguishable from a deliberately
   reversed same-year entry.
2. **Two-digit years always mean `20YY`.** `12Jun99` is 2099, never
   1999. Mechanism: `"20" + dateStr.slice(5)`. Not fixed because the
   century pivot is the owner's convention to choose.
3. **Y-M month-end conventions.** The borrow algorithm gives
   Oct 31 to Nov 30 as 0 months and Jan 31 to Feb 28 as 0 months
   (day-of-month borrow: `days < 0` decrements months). A
   clamped-add-months algorithm would answer 1 month for both.
   Not fixed because which convention is "correct" is a product
   choice, and changing it alters long-standing outputs beyond the
   defect itself.
4. **End-before-start is inconsistent across columns.** Y-M clamps to
   `0, 0` (pre-existing `endDateTime < startDateTime` branch) while
   D-H-M and H-M now show signed negative values (fix 4). Retained:
   changing the clamp is a behavior decision for the owner.
5. **Auto theme is evaluated once at load.** A page left open across
   06:00 or 18:00 keeps the old theme until reload or a manual click.
   Mechanism: `setTheme` runs only in `window.onload` and on click.
   Not fixed because refreshing it needs a timer or listener (new
   behavior).
6. **Brief unthemed flash before load.** CSS variables exist only
   under `[data-theme="light"]` / `[data-theme="dark"]`, which JavaScript
   sets in `window.onload`, so first paint can be unstyled. Not fixed
   because the remedy (default attribute or blocking script) needs an
   owner-chosen default theme.
7. **Times inside the DST gap roll forward.** Entering 02:30 on the
   spring-forward day is a nonexistent local time; `setHours` rolls it
   to 03:30 (engine-dependent). The Y-M path had the same behavior
   before this pass. Not handled explicitly.
8. **`parseInt` without radix** remains in the start/end time parsing
   (4 calls). Harmless here because the input is digits-only and
   validated (`/^\d+$/`), and modern engines parse decimal; left
   alone to keep the diff minimal.

## Restated as correct (no change)

- Time validation (HHMM, hour < 24, minute < 60, empty invalid;
  `padStart(4, '0')` convention), empty-date-is-valid rule, and the
  `---` display on blocked calculations.
- Dates override Diff. in Days when both dates are valid; Diff. in
  Days path and Y-M `---` without dates; time-of-day difference
  combined with day count.
- Theme choices Light / Dark / Auto (06:00-18:00 light) and the
  `calculatorTheme` storage key.
- Row creation (10 rows at load, Add Row appends, sequential numbers),
  inline digit-stripping for time fields, `maxlength=4`.
- No XSS surface found: user values are never inserted into
  `innerHTML`; row markup interpolates only the internal counter.

## Tests

No test harness existed in the repo. Added `tests/calculator.test.mjs`
(zero dependencies, Node >= 18 built-in `node:test`). It extracts the
inline script from `index.html`, runs it in a vm context against a
minimal DOM stub, and drives the real `validateInput`,
`calculateTime`, `setTheme`, and `addRow` functions. Run from the repo
root (`Time-Difference-Calculator/`):

```
node --test tests/calculator.test.mjs
```

Exact result on this machine (Node v24.21.0):

```
tests 19
pass 19
fail 0
skipped 0
```

Coverage: date-validation table (invalid and valid sets, leap day,
empty), impossible-date blocking, Diff.-in-Days gating (no dates, one
date, both-dates override), three DST spans, negative-total sums
(-1500 and -30 minutes), normal date span, Diff.-in-Days path, default
row, invalid time, theme fallback / apply / throwing storage, favicon
absence, aria-labels and row generation. The suite sets
`process.env.TZ = 'America/New_York'` itself for the DST cases.

There is no build command to run: the app is one static HTML file.
Defects were first reproduced with throwaway DOM-stub probes in `/tmp`
(before: bogus dates valid, `-5` computed, DST spans 0h/24h/24h,
-30 summing to -1530/-90, `setTheme('bogus')` throwing; after: all
correct). Those probes are not part of the deliverable; the durable
suite above pins the same behaviors.

## Unverified (plainly)

- The page was **not opened in a real browser**. Rendering, CSS
  theming, real DOM events (`oninput` digit stripping, number-input
  behavior for `-` / `e` / `.`), and touch/mobile layout are
  unverified; logic was verified in Node against a DOM stub only.
- Browser `Date` string parsing of the `"jun 12, 2025"` format
  (lowercase month) is pre-existing behavior assumed, not verified
  across engines (only V8/Node was exercised). The new calendar
  validation no longer depends on that parser, but the calculations
  still do.
- DST transition dates used in tests are the real 2025 US dates
  exercised under `America/New_York` in Node; other zones' rules were
  not exercised.
- No emulator was started (per instructions), and no network-dependent
  behavior (Google Fonts) was tested.
