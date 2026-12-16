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

## Second fresh-eyes pass

Scope: same two files (`index.html`, `tests/calculator.test.mjs`). The
first-pass fixes and the first-pass found-not-fixed owner decisions were
not redone. No redesign, no new features, no layout or visible content
changes, and no removals in this pass. Two invisible additions
(`aria-invalid`, `aria-pressed`) are disclosed below.

### Fixes applied

#### 1. Engine-dependent date string parsing replaced with numeric construction

- Before: both calculation blocks built dates with
  `new Date("jun 12, 2025")` (lowercase month, non-ISO format). Parsing
  of non-ISO date strings is implementation-defined, and the duplicated
  code appeared in both the Y-M and the D-H-M blocks. The first pass
  flagged cross-engine behavior as unverified.
- Fix: one helper, `parseEnteredDate(dateStr, hours, minutes)`, returns
  `new Date(year, MONTH_INDEX[month], day, hours, minutes)`. It replaces
  all four construction sites (both dates in both blocks). The month
  name is lowercased inside the helper, and 5-character dates still use
  the current year.
- After: same results in Node/V8, including DST gap rollover from 02:30
  to 03:30 on 09Mar25. Plainly: no failing engine is available on this
  machine, and V8 parsed the old form correctly, so this is portability
  hardening with equivalence pinned by tests, not a reproduced crash.
  The 3000-case fuzz below matched an independent numeric-constructor
  oracle before and after the change.

#### 2. Time strings longer than four digits were silently truncated

- Before: validation checked only the first four characters (via
  `padStart` and substrings). Probe: `12345` and `00000` validated and
  computed as 12:34 and 00:00, while `99999` was invalid only because
  its first four digits were 99:99.
- Fix: `validateInput` now rejects time input longer than four
  characters. One to four digits still validate, so the `padStart`
  convention (for example `900` means 09:00) is unchanged.
- Note: `maxlength="4"` already blocks typing and paste in browsers, so
  the truncated path needed a programmatic or autofill value. Validation
  now matches the field constraint for every value source.

#### 3. Diff. in Days beyond the safe-integer range produced exponential garbage

- Before: probe with no dates entered showed `999999999999999999999999`
  rendering as `1.0000000000000001e+24` days and `2.4e+25` hours, and
  `9999999999999999` silently rounding to `10000000000000000`.
- Fix: the Diff. in Days check now also requires
  `Number.isSafeInteger(parseInt(input, 10))`, with empty input still
  valid. The threshold is representability, not an invented cap: beyond
  `2^53 - 1`, `parseInt` cannot represent the entered value at all.
- After: values above the safe range mark the field invalid and show
  `---`. `9007199254740991` still validates, and leading zeros still
  work (`00000000000000000005` computes as 5 days).

#### 4. Invalid fields now carry `aria-invalid`

- Before: an invalid field was shown only by its red border. Assistive
  technology received no invalid state.
- Fix: `validateInput` sets `aria-invalid="true"` on invalid fields and
  removes the attribute when the field becomes valid or is emptied.
  Attribute only; nothing visible changes.

#### 5. The active theme button now carries `aria-pressed`

- Before: the active Light, Dark, or Auto button was shown only by color.
- Fix: `setTheme` sets `aria-pressed="false"` on every theme button and
  `"true"` on the active one, including the auto fallback for unknown
  stored values. Attribute only; nothing visible changes.

### Found, not fixed (owner decision needed)

1. **Near-limit Diff. in Days values still lose minute precision.**
   Values up to `2^53 - 1` days validate (fix 3), but
   `totalMinutes = days * 24 * 60` then exceeds the safe-integer range,
   so float spacing exceeds one minute and the low digits of the result
   are approximate. Mechanism: float arithmetic in the Diff. in Days
   path. Only values above roughly `6e12` days (about 17 billion years)
   are affected. Choosing a lower product cap is a product convention.
2. **Times inside the DST gap roll forward.** Entering 02:30 on
   09Mar25 computes as 03:30, a 30-minute span to 04:00. This restates
   first-pass found-not-fixed item 7. The numeric construction in fix 1
   keeps the same rollover, now pinned by a unit test.
3. **A single entered date is silently ignored.** With only a start or
   only an end date, the calculator falls back to the Diff. in Days path
   and Y-M shows `---`, with no indication that one date had no effect.
   Mechanism: the date path requires both dates to be present. Whether
   to warn is an owner choice; no message was added.

### Restated as correct (new evidence in this pass)

- A 3000-case fuzz against an independent oracle (numeric `Date`
  construction, biased toward the March and November 2025 DST weekends,
  `America/New_York`): D-H-M and H-M parts summed to the oracle elapsed
  minutes in every case, and Y-M years were never negative with months
  always in 0 to 11. Result was 0 mismatches both before and after
  fix 1. The probe script lived in `/tmp` and is not part of the tree.
- Strict date shape confirmed by probe: spaces, a one-digit day, a
  four-digit year, and `12Sept25` are invalid and show `---`, matching
  the `DDMMM or DDMMMYY` placeholder. Mixed case (`12JUN25`, `12jUn25`)
  is valid.
- In the stub harness, `5e2`, `+5`, and space-padded Diff. in Days
  values are rejected by the digit check. Whether a real number input
  can present those `.value` forms is unverified (see below).
- All 19 first-pass tests still pass with unchanged assertions. The
  test stub's element factory was extended to record attributes, which
  the two `aria-*` tests use.

## Second-pass tests

Six tests were added, for a total of 25. New coverage: time length over
four digits (invalid plus `---`, and short forms still valid), Diff. in
Days safe-integer boundary (invalid above, valid at `2^53 - 1`, leading
zeros compute), `parseEnteredDate` components (including uppercase
month, 5-character current year, and DST-gap rollover) plus a source
check that no string date construction remains, year-boundary and
leap-day spans through the numeric path, `aria-invalid` set and clear,
and theme button `aria-pressed` including the bogus-value fallback.

Run from the repo root (`Time-Difference-Calculator/`):

```
node --test tests/calculator.test.mjs
```

Exact result on this machine (Node v24.21.0):

```
tests 25
pass 25
fail 0
skipped 0
```

There is still no build command: the app is one static HTML file.

## Second-pass unverified (plainly)

- The page was still **not opened in a real browser**. Rendering,
  `aria-*` behavior with a screen reader, real `oninput` events,
  number-input `.value` serialization for forms such as `5e2`, the
  `maxlength` paste and autofill paths, and mobile layout remain
  unverified. Logic was verified in Node against a DOM stub only.
- The old string-parsing failure was **not reproduced on any engine
  here**: only Node/V8 is available, and it parsed the old form
  correctly. Fix 1 rests on the specification distinction (the numeric
  constructor is standardized; non-ISO string parsing is not), plus
  V8 equivalence evidence from the fuzz and the suite.
- DST evidence remains Node under `America/New_York` with the real 2025
  US transition dates. Other zones were not exercised.
- No emulator was started, no network behavior was tested, and no git
  commands were run in this pass either.

## Third pass (targeted: clean checkout, README, time zone/DST)

Scope: the three named themes only. First- and second-pass fixes and
owner decisions were not redone. Changes: two lines in `index.html`
(plus a two-line comment), three tests, and a new `README.md`. No
redesign, no new features, no layout or visible content changes, and
no removals.

### Fix 1. Y-M borrowed a month for entered times inside the DST gap

- Before: the Y-M block compared `getHours()`/`getMinutes()` of the
  constructed Dates. For an entered time that does not exist (the
  spring-forward gap), the constructed Date rolls forward, so Y-M
  compared the rolled label instead of the entered one. App-level
  probe evidence (real `calculateTime`, before):
  - America/New_York, `09Mar25 0230 -> 09Apr25 0230`: Y-M `0, 0`,
    while the identical-label control `0130 -> 0130` gave Y-M `0, 1`
    and both gave D-H-M `30, 23, 0` (743 elapsed hours).
  - Asia/Beirut, `30Mar25 0000 -> 30Apr25 0000` (default times;
    Beirut springs forward at midnight): Y-M `0, 0`, while the same
    entry in Europe/London gave Y-M `0, 1` with the same 743 hours.
  - America/Havana, `09Mar25 0000 -> 09Apr25 0000`: Y-M `0, 0`.
  - America/Santiago, `07Sep25 0000 -> 07Oct25 0000`: Y-M `0, 0`.
  - End-gap form, America/New_York `09Feb25 0245 -> 09Mar25 0230`:
    Y-M `0, 1`, although the entered labels are 15 minutes short of
    a month and the borrow therefore gives 0 months.
- Fix: the Y-M hours/minutes now use the already-parsed entered
  `startHours`/`startMinutes`/`endHours`/`endMinutes`. Years, months,
  and days still come from the constructed Dates, and the
  end-before-start clamp still compares the constructed instants.
  For every existent local time the entered and constructed labels
  are the same, so nothing changes outside the gap.
- After: all five probe spans above give the entered-label result
  (`0, 1` for identical labels one month apart in every probed zone;
  `0, 0` for the 15-minutes-short end-gap span). Controls are
  unchanged: a real `0330 -> 0230` month span still borrows to
  `0, 0` in all five zones, and every probed D-H-M/H-M value is
  identical before and after. Elapsed results for gap times keep
  the pass-2 pinned roll-forward semantics; only the Y-M calendar
  comparison changed.

### Fix 2. No README: clean checkout had no run or test instructions

- Before: the tree held only `index.html`, `CHANGES-EMBER.md`, and
  `tests/`. The only place stating how to run the tests was this
  log (and a comment at the top of the test file); nothing stated
  how to open the app or what the date/time conventions mean.
- Fix: added `README.md` stating only verified behaviour: open
  `index.html` directly or serve the folder statically, no build
  step or dependencies, Google Fonts with a sans-serif fallback,
  the input formats (including the left-padded short-time forms,
  checked at app level: `900 -> 1000` and `30 -> 130` both compute
  one hour), the `20YY` and current-year conventions, the
  both-dates override and single-date behaviour, elapsed D-H-M/H-M
  including 23h/25h (and 23.5h/24.5h) transition days, the
  gap roll-forward and fall-back first-occurrence rules, the
  `06:00-18:00` auto theme, and the exact test command.
- Clean-checkout evidence: a fresh copy of the tree in `/tmp`
  (outside the repo) passed the suite via an absolute path from a
  different working directory under `env -i`, passed bare
  `node --test` discovery inside the copy, and served
  `index.html` (HTTP 200, 23360 bytes, title present) and
  `README.md` (HTTP 200) from a local static server. There is no
  build command to run because the app is one static file.

### Found, not fixed (with mechanism)

1. **Repeated fall-back times use the first occurrence.** Probe,
   America/New_York: `02Nov25 0130 -> 0230` computes 2 elapsed
   hours (01:30 taken as the EDT occurrence) and `0030 -> 0130`
   computes 1 hour. There is no input to choose the second
   occurrence, so any change needs a new control or a warning,
   which is beyond this pass. The behaviour is now documented in
   the README.
2. **Gap times keep their roll-forward elapsed result.** Probe:
   America/New_York `09Mar25 0230 -> 0400` is 30 elapsed minutes;
   Australia/Lord_Howe `05Oct25 0215 -> 0300` is 15 minutes. This
   restates pass-1 item 7 and pass-2 item 2 for the elapsed
   columns; fix 1 above changes only the Y-M label comparison.
3. **Midnight-transition zones put the 23h day on the following
   leg.** Probe: in America/Havana, America/Santiago, and
   Asia/Beirut (transitions at 00:00), the default-times spans
   give prev-day to transition-day 24h and transition-day to
   next-day 23h, because the entered 00:00 on the transition day
   constructs as 01:00. The constructed-day lengths themselves
   are correct in every probed zone (New York 23h/25h, Lord Howe
   23.5h/24.5h, Chatham 23h/25h), and no valid entered date in the
   2025 scan constructed to a different calendar date. No change
   beyond fix 1; the README documents the elapsed rule.
4. **Owner conventions from passes 1-2 were not redone:** `20YY`
   years, current-year no-year dates, Y-M month-end borrow
   convention, a single entered date being ignored, and the
   end-before-start Y-M clamp. They are now stated in the README
   as the current behaviour instead of only in this log.

### Third-pass tests

Three tests added (28 total): Y-M with a start in the DST gap
(identical entered labels give 1 month, existent 01:30 control
gives 1 month, real 03:30 start still borrows to 0, elapsed
743h pinned), Y-M with an end in the DST gap (15-minutes-short
entered labels give 0 months, identical labels give 1 month),
and a README test asserting `README.md` exists and names
`index.html` and the test command. Before the fixes the suite
read `tests 28, pass 25, fail 3` (start-gap months actual `0`
expected `1`; end-gap actual `1` expected `0`; README missing).

Run from the repo root (`Time-Difference-Calculator/`):

```
node --test tests/calculator.test.mjs
```

Exact result on this machine (Node v24.21.0), in the tree and in
the clean `/tmp` copy alike:

```
tests 28
pass 28
fail 0
skipped 0
```

The suite sets `process.env.TZ = 'America/New_York'` itself; it
also passed here with `TZ=Pacific/Kiritimati` preset in the
environment, so the runtime assignment wins on this machine.

### Third-pass unverified (plainly)

- The page was still **not opened in a real browser**. Rendering,
  `file://` opening in a browser, real input events, the offline
  font fallback, and mobile layout remain unverified. Serving was
  verified over HTTP only; logic was verified in Node against a
  DOM stub and in the cross-zone probes above (all under Node/V8).
- Zones probed at app level: America/New_York, America/Havana,
  America/Santiago, America/Asuncion (no 2025 transitions),
  America/St_Johns, Asia/Beirut, Australia/Lord_Howe,
  Europe/London, Pacific/Apia (no 2025 transitions), and
  Pacific/Chatham. Other zones and years were not exercised.
- The runtime `process.env.TZ` switch the suite relies on is
  verified on this Linux machine only. Windows and other
  platforms were not exercised; on a platform that ignored a
  runtime TZ change the DST tests would run in the local zone.
- Node 18 (the README minimum, from `node:test` availability) was
  not exercised here; only Node v24.21.0 was run.
- No emulator was started, no network behaviour beyond the local
  static-serve check was tested, and no git commands were run.

## Fourth pass (performance and accessibility only)

Scope: `index.html` (two lines), the test harness stub plus two tests,
and this log. Passes 1-3 fixes and owner decisions were not redone.
Bar for this pass: only measurable waste a user could hit, or controls
a user cannot reach or perceive. Everything below that bar is listed
as found-not-fixed with its measurement, not padded into the tree.
Evidence this pass is new: the page was driven in headless Chrome
158 (CDP) in addition to the Node stub — real keyboard Tab order,
focus-ring screenshots, computed styles and sizes, the accessibility
tree, resource/paint/layout-shift timing, and throttled and
unthrottled loads. Probe scripts and screenshots were kept outside
the tree (`/tmp/pass4_*`, `~/.cache/pass4tmp/`).

### Fix 1. Rows were inserted at `window.onload`, shifting the painted page

- Before: init (theme plus the first 10 rows) ran in `window.onload`,
  which waits for the render-blocking Google Fonts stylesheet and
  its font files. Chrome painted the header-only table first, then
  the rows inserted and widened the columns and pushed the Add Row
  container down. Measured layout shift (CLS): `0.0871` in two runs
  (one throttled to 400kbps/150ms, one unthrottled; identical value,
  sources DIV + TH cells), and a further unthrottled run also
  shifted after first paint (0.0031 + 0.0231 seen before truncation).
  Timings that run: DOMContentLoaded 469ms, load 505ms, first paint
  500ms, shift at 533ms.
- Fix: init now runs on `DOMContentLoaded` instead of `window.onload`
  (one line changed at each end of the same handler body). The
  script is a synchronous inline script in `<head>`, so the listener
  is always registered before the event can fire. Final content and
  layout are unchanged; rows and theme are simply in place before
  first paint.
- After: same Chrome probe reads `cls: 0`, no layout-shift entries,
  10 rows present, and the accessibility tree and tab order are
  unchanged (161 structural nodes; Tab reaches Add Row at step 54).
  This also applies the stored/auto theme at DOMContentLoaded rather
  than load, narrowing (not eliminating) the pass-1 unthemed-flash
  window; auto is still evaluated once, with no timer added.

### Fix 2. Font request carried a weight the page never uses

- Before: the CSS2 URL requested Roboto `400;500;700`. The only
  explicit `font-weight` values in the stylesheet are five `500`s;
  all other text uses the 400 default. Chrome's `document.fonts`
  showed the nine `700` faces `unloaded` (never fetched), while the
  font stylesheet measured 16,698 bytes decoded / 1,974 bytes
  transferred (resource timing, two runs identical).
- Fix: the URL now requests `wght@400;500`. Nothing visible or
  behavioural changes: no glyph was ever rendered at 700.
- After: font stylesheet 11,132 bytes decoded (-5,566, -33%) and
  1,891 bytes transferred (-83). Plainly: the wire saving in this
  environment is small because Brotli compresses the repeated
  `@font-face` rules well; the saving is in decoded CSS the browser
  must parse in the render-blocking path. The revert is one token
  if the owner prefers to keep 700 for future bold text.

### Found, not fixed — performance (measured, below the bar)

1. **Duplicate date construction per calculation.** An instrumented
   stub counted 4 `parseEnteredDate` constructions (2 dates x 2
   blocks) and 17 `getElementById` lookups per dated
   `calculateTime`. In Chrome, 2,000 dated calculations took
   29.1ms (15us each, one row per keystroke), so reusing the first
   block's Dates would save low microseconds per keystroke — under
   0.1% of a frame. Mechanism to fix later, if wanted: hoist the
   two Dates above the Y-M block and reuse them in the D-H-M block.
   The per-call `daysInMonth` object in `isValidDateString` is the
   same class of sub-microsecond allocation. Not changed: padding.
2. **Google Fonts is the only external fetch and the largest load
   item.** Font CSS durations across runs were 159-317ms (the rest
   of the page is one 23.4KB file, 4,847 bytes gzipped, no images).
   `display=swap` and both `preconnect` hints are already present.
   Removing the font or inlining it would change visible rendering
   or bloat the single file — an owner decision, not taken here.
   In this environment the woff2 files themselves failed with SSL
   errors (see unverified), so healthy-network font-file timing was
   not measured.
3. **Add Row is unbounded.** 50 `addRow()` calls took 6.5ms in
   Chrome (130us per row); 60 rows probed fine (304 named controls
   in the accessibility tree). Each keystroke still recalculates
   only its own row, so growth cost is linear in rows the user
   chose to add. No cap was added (a product decision).

### Found, not fixed — accessibility (measured, below the bar)

1. **Input/table border contrast is under 3:1.** Computed WCAG
   ratios: light `--border-color #cccccc` on `#f8f9fa` = 1.52:1;
   dark `#45474a` on `#1a1c1e` = 1.83:1 (similar against the surface
   colours). If the border is treated as the essential identifier
   of an input (WCAG 1.4.11), this fails 3:1. In the screenshots
   the fields are still discernible from their fill difference,
   placeholders, and table cells, and the focus ring is strong
   (below). Darkening every border is a visible design-token
   change, so it is left to the owner; the target if taken is at
   least 3:1 against the adjacent background in both themes.
2. **Results have no live region.** There is no `aria-live`
   anywhere (count 0). Results are cell content, reachable by
   browsing the table (accessibility tree: heading named, every
   column header named including the group headers, 161 structural
   nodes at 10 rows), but a screen-reader user typing gets no
   automatic announcement of the new values. Per-row live regions
   (7 per row, unlimited rows, announcing on every keystroke) vs a
   single summary region is a behaviour decision, and no screen
   reader was available here to verify announcement behaviour.
3. **No explicit table semantics beyond the native elements.** No
   `scope=` attributes, no `<caption>` (accessibility-tree table
   name is empty), and the theme-switcher `<div>` has no group
   label or role. Chrome still exposes every header and control
   with correct names (54 named interactive nodes at load), so no
   failure was demonstrated; adding scope/caption/group attributes
   without a failing case was judged below the bar.
4. **No `prefers-reduced-motion` handling — but nothing moves.**
   With reduced motion emulated (`matchMedia` true), transitions
   still run (inputs `all 0.2s`, body `0.3s`). Every transition in
   the page animates only colour, border, background, or
   box-shadow; there is no transform, translation, or animation.
   No motion hazard was identified and no AA criterion fails on
   colour-only fades, so no media query was added.
5. **Narrow viewports need horizontal scrolling to the results.**
   CSS-derived minimum table width is roughly 940-1000px (five
   inputs at `min-width: 80px` plus cell padding, seven result
   columns; measured table width 1,009px at a 1,045px layout width,
   1,208px at 1280px). Below that the page scrolls sideways; the
   controls remain reachable, data tables are exempt from WCAG
   1.4.10 reflow, and an overflow wrapper would be a layout change
   outside this pass. The rendered 375px measurement is unverified
   (see below).
6. **Date placeholders clip at desktop width.** In the 1280px dark
   screenshot the placeholder reads `DDMMM or DE...` inside its
   column. Typed values fit and the full format is in every
   `aria-label`; fixing the clipping is a visible layout change.
7. **Number-input spinner buttons are CSS-hidden** (pre-existing,
   `appearance: none` rules). The field remains fully operable by
   typing and arrow keys, and the accessibility tree exposes it as
   a named spinbutton. Restoring spinners would change the field's
   appearance and behaviour — an owner decision.

### Restated as correct (new evidence this pass)

- **Every control is reachable and named.** At load: 54 controls
  (4 buttons + 50 inputs), all `tabIndex` 0, none disabled, every
  input has an `aria-label`, every button has visible text. The
  Chrome accessibility tree lists 54 named interactive nodes with
  the expected names, and real Tab order runs theme buttons, then
  each row's inputs left-to-right, with Add Row last (tab 54).
- **Keyboard focus is visible in both themes.** Inputs show the
  authored 2px primary/error shadow (contrast 6.08-8.73:1 against
  adjacent backgrounds). Buttons rely on the UA `auto` outline:
  computed style reports `rgb(16,16,16)`, but screenshots at the
  actual focused elements show Chrome painting a contrasting ring
  (white on dark around the Light button and Add Row; black on
  light). A computed-style-only reading would have produced a
  false defect here; the screenshots are the deciding evidence.
  Chrome 158 only — other engines' default rings unverified.
- **All text contrast passes WCAG AA.** Computed for every
  text/background pair in both themes: the lowest ratios are the
  secondary text on breakdown tints in light theme at 4.64:1;
  body text 16.21:1 (light) / 13.22:1 (dark). Zoom is not disabled
  (no `user-scalable`/`maximum-scale` in the viewport meta).
- **Target sizes pass WCAG 2.5.8 (24px minimum).** Rendered in
  Chrome: theme buttons 62x32px, inputs 34px high, Add Row
  113x42px.
- **Real input events compute correctly in Chrome** (previously
  stub-only): dispatching `input` events for 0900->1030 with
  1 diff-day gave 25 total hours; adding 09Mar25->10Mar25 under
  America/Indianapolis gave 1 day, 1:30, 25 total hours (23-hour
  DST day plus the entered times).
- **Page weight:** one file, now 23,387 bytes (4,847 bytes before
  this pass gzipped; the DOMContentLoaded line is longer than the
  `window.onload` line it replaces), no images, no other requests
  besides the font stylesheet, per-calculation cost 15us in Chrome.

## Fourth-pass tests

The harness stub was extended with an `addEventListener` capture on
its document object (the script now registers its init handler
there; earlier stub extensions set the precedent). Two tests added
(30 total): init registers on `DOMContentLoaded` (and `window.onload`
is gone), and firing it applies the theme and adds ten rows; the
font URL requests only `wght@400;500` with no `700` anywhere in the
request, and no CSS rule asks for weight 700. Before the fixes the
suite read `tests 30, pass 28, fail 2` (exactly the two new tests).

Run from the repo root (`Time-Difference-Calculator/`):

```
node --test tests/calculator.test.mjs
```

Exact result on this machine (Node v24.21.0), in the tree and in a
clean copy under `~/.cache/pass4clean` alike:

```
tests 30
pass 30
fail 0
skipped 0
```

There is still no build command: the app is one static HTML file.
After the fixes, the Chrome probe was re-run: CLS 0 with no shift
entries (was 0.0871), font stylesheet 11,132 bytes decoded (was
16,698), tab order and focus rendering unchanged.

## Fourth-pass unverified (plainly)

- **Only Chrome 158 (headless, via CDP) and the Node stub were
  exercised.** No screen reader was used (accessibility-tree and
  screenshot evidence only; announcement and header-association
  behaviour unverified), and Firefox/Safari focus rings and
  rendering are unverified. The first Chrome attempts crashed on
  `/tmp` disk-quota errors when writing the browser profile; the
  successful runs used a profile under `~/.cache`.
- **The Roboto woff2 files did not load in the Chrome probes**
  (SSL handshake errors to `fonts.gstatic.com` in this
  environment; `document.fonts` statuses `error`/`unloaded`), so
  screenshots render in the fallback sans-serif and healthy-network
  font timing is unmeasured. A plain `curl` of the CSS2 URL with a
  generic user agent returned HTTP 200 (768 bytes, a different
  response than Chrome's 16,698-byte decoded stylesheet).
- **Narrow-viewport rendering is unverified.** The 375px device
  emulation reported `innerWidth` 1045 instead of 375, so the
  mobile screenshot does not prove the 375px layout; the overflow
  finding rests on CSS minima and the measured table widths.
- **Timings are few cold-profile headless samples** and vary run to
  run (DOMContentLoaded 194-680ms across probes); the CLS values
  (0.0871 twice before, 0 after) and byte counts were stable, the
  millisecond timings were not treated as exact.
- No emulator was started, no git commands were run, and nothing
  was committed.
