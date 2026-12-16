// Tests for index.html. No dependencies: extracts the inline <script>,
// runs it in a vm context against a minimal DOM stub, and drives the
// real validateInput / calculateTime / setTheme / addRow functions.
// Run: node --test tests/calculator.test.mjs   (Node >= 18)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

// DST cases below use the 2025 US transition dates.
process.env.TZ = 'America/New_York';

const htmlPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html');
const html = readFileSync(htmlPath, 'utf8');
const scriptSource = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function makeElement() {
  const classes = new Set();
  const attrs = {};
  return {
    value: '', innerText: '', innerHTML: '', attrs,
    classList: {
      add: c => classes.add(c),
      remove: c => classes.delete(c),
      contains: c => classes.has(c),
    },
    setAttribute(k, v) { attrs[k] = v; },
    removeAttribute(k) { delete attrs[k]; },
    getAttribute(k) { return attrs[k] ?? null; },
    addEventListener() {},
  };
}

function loadApp({ throwingStorage = false } = {}) {
  const elements = new Map();
  const getEl = id => {
    if (!elements.has(id)) elements.set(id, makeElement());
    return elements.get(id);
  };
  const appendedRows = [];
  const tableBody = getEl('tableBody');
  tableBody.appendChild = row => appendedRows.push(row);

  const buttons = ['light', 'dark', 'auto'].map(theme => {
    const btn = makeElement();
    btn.datasetTheme = theme;
    btn.getAttribute = () => theme;
    return btn;
  });
  const documentElement = {
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; },
  };
  const storage = new Map();
  const localStorage = throwingStorage
    ? { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } }
    : { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) };

  const listeners = {};
  const ctx = vm.createContext({
    document: {
      addEventListener: (ev, fn) => { listeners[ev] = fn; },
      getElementById: getEl,
      createElement: () => makeElement(),
      querySelectorAll: sel => (sel.includes('theme-switcher') ? buttons : []),
      querySelector: sel => buttons.find(b => b.datasetTheme === sel.match(/data-theme='([^']*)'/)[1]) || null,
      documentElement,
    },
    window: {},
    localStorage,
    console,
  });
  vm.runInContext(scriptSource, ctx);

  function setupRow(row, { st = '0000', et = '0000', diff = '0', sd = '', ed = '' } = {}) {
    getEl('startTime' + row).value = st;
    getEl('endTime' + row).value = et;
    getEl('differenceInDays' + row).value = diff;
    getEl('startDate' + row).value = sd;
    getEl('endDate' + row).value = ed;
  }
  const out = (row, id) => String(getEl(id + row).innerText);
  return { ctx, getEl, buttons, documentElement, storage, appendedRows, setupRow, out, listeners };
}

test('date validation rejects impossible calendar dates', () => {
  const { ctx, getEl } = loadApp();
  const invalid = ['31feb25', '29feb25', '31apr25', '00jan25', '12xyz25', '99zzz99', '32jan25', '31jun25', '00dec25'];
  for (const d of invalid) {
    assert.equal(ctx.validateInput(d, 'startDate', 1), false, d);
    assert.equal(getEl('startDate1').classList.contains('invalid'), true, d);
  }
});

test('date validation accepts real dates, including leap day', () => {
  const { ctx } = loadApp();
  const valid = ['29feb24', '28feb25', '31jan25', '30apr25', '12jun25', '12jun', '05dec99'];
  for (const d of valid) {
    assert.equal(ctx.validateInput(d, 'endDate', 1), true, d);
  }
  // Empty date stays valid (dates are optional).
  assert.equal(ctx.validateInput('', 'startDate', 1), true);
});

test('impossible date blocks the whole calculation', () => {
  const { ctx, setupRow, out } = loadApp();
  setupRow(1, { sd: '31Feb25', ed: '01Mar25' });
  ctx.calculateTime(1);
  for (const id of ['totalYears', 'totalMonths', 'totalDays_dhm', 'totalHours_dhm', 'totalMinutes_dhm', 'totalHours_hm', 'totalMinutes_hm']) {
    assert.equal(out(1, id), '---', id);
  }
});

test('invalid Diff-in-Days without dates shows --- instead of computing', () => {
  const { ctx, setupRow, out } = loadApp();
  setupRow(1, { st: '0000', et: '0100', diff: '-5' });
  ctx.calculateTime(1);
  assert.equal(out(1, 'totalDays_dhm'), '---');
  assert.equal(out(1, 'totalHours_hm'), '---');
  setupRow(2, { st: '0000', et: '0100', diff: '1.5' });
  ctx.calculateTime(2);
  assert.equal(out(2, 'totalDays_dhm'), '---');
});

test('invalid Diff-in-Days with only one date shows ---', () => {
  const { ctx, setupRow, out } = loadApp();
  setupRow(1, { diff: '-5', sd: '01Jan25' });
  ctx.calculateTime(1);
  assert.equal(out(1, 'totalDays_dhm'), '---');
});

test('valid dates override an invalid Diff-in-Days', () => {
  const { ctx, setupRow, out } = loadApp();
  setupRow(1, { diff: '-5', sd: '01Jan25', ed: '03Jan25' });
  ctx.calculateTime(1);
  assert.equal(out(1, 'totalDays_dhm'), '2');
  assert.equal(out(1, 'totalHours_hm'), '48');
});

test('DST spring-forward day counts 23 elapsed hours', () => {
  const { ctx, setupRow, out } = loadApp();
  setupRow(1, { sd: '09Mar25', ed: '10Mar25' });
  ctx.calculateTime(1);
  assert.equal(out(1, 'totalDays_dhm'), '0');
  assert.equal(out(1, 'totalHours_dhm'), '23');
  assert.equal(out(1, 'totalMinutes_dhm'), '0');
  assert.equal(out(1, 'totalHours_hm'), '23');
});

test('DST fall-back day counts 25 elapsed hours', () => {
  const { ctx, setupRow, out } = loadApp();
  setupRow(1, { sd: '02Nov25', ed: '03Nov25' });
  ctx.calculateTime(1);
  assert.equal(out(1, 'totalDays_dhm'), '1');
  assert.equal(out(1, 'totalHours_dhm'), '1');
  assert.equal(out(1, 'totalHours_hm'), '25');
});

test('DST two-day spring span counts 47 elapsed hours', () => {
  const { ctx, setupRow, out } = loadApp();
  setupRow(1, { sd: '08Mar25', ed: '10Mar25' });
  ctx.calculateTime(1);
  assert.equal(out(1, 'totalDays_dhm'), '1');
  assert.equal(out(1, 'totalHours_dhm'), '23');
  assert.equal(out(1, 'totalHours_hm'), '47');
});

test('negative totals decompose into parts that sum back', () => {
  const { ctx, setupRow, out } = loadApp();
  // Jan 2 12:00 back to Jan 1 11:00 is -1500 minutes.
  setupRow(1, { st: '1200', et: '1100', sd: '02Jan25', ed: '01Jan25' });
  ctx.calculateTime(1);
  const d = Number(out(1, 'totalDays_dhm')), h = Number(out(1, 'totalHours_dhm')), m = Number(out(1, 'totalMinutes_dhm'));
  assert.equal(d * 1440 + h * 60 + m, -1500);
  assert.equal(Number(out(1, 'totalHours_hm')) * 60 + Number(out(1, 'totalMinutes_hm')), -1500);
  // 12:00 back to 11:30 same day is -30 minutes.
  setupRow(2, { st: '1200', et: '1130' });
  ctx.calculateTime(2);
  const d2 = Number(out(2, 'totalDays_dhm')), h2 = Number(out(2, 'totalHours_dhm')), m2 = Number(out(2, 'totalMinutes_dhm'));
  assert.equal(d2 * 1440 + h2 * 60 + m2, -30);
  assert.equal(Number(out(2, 'totalHours_hm')) * 60 + Number(out(2, 'totalMinutes_hm')), -30);
});

test('normal date span still computes Y-M and D-H-M', () => {
  const { ctx, setupRow, out } = loadApp();
  setupRow(1, { st: '0000', et: '1200', sd: '01Jan25', ed: '03Jan25' });
  ctx.calculateTime(1);
  assert.equal(out(1, 'totalYears'), '0');
  assert.equal(out(1, 'totalMonths'), '0');
  assert.equal(out(1, 'totalDays_dhm'), '2');
  assert.equal(out(1, 'totalHours_dhm'), '12');
  assert.equal(out(1, 'totalHours_hm'), '60');
  setupRow(2, { sd: '12Jun25', ed: '13Aug25' });
  ctx.calculateTime(2);
  assert.equal(out(2, 'totalYears'), '0');
  assert.equal(out(2, 'totalMonths'), '2');
});

test('Diff-in-Days path without dates still computes, Y-M shows ---', () => {
  const { ctx, setupRow, out } = loadApp();
  setupRow(1, { st: '1200', et: '1300', diff: '2' });
  ctx.calculateTime(1);
  assert.equal(out(1, 'totalYears'), '---');
  assert.equal(out(1, 'totalDays_dhm'), '2');
  assert.equal(out(1, 'totalHours_dhm'), '1');
  assert.equal(out(1, 'totalHours_hm'), '49');
});

test('default row values compute zero', () => {
  const { ctx, setupRow, out } = loadApp();
  setupRow(1, {});
  ctx.calculateTime(1);
  assert.equal(out(1, 'totalYears'), '---');
  assert.equal(out(1, 'totalDays_dhm'), '0');
  assert.equal(out(1, 'totalHours_hm'), '0');
});

test('invalid time still blocks with ---', () => {
  const { ctx, setupRow, out } = loadApp();
  setupRow(1, { st: '2400', et: '0100', diff: '1' });
  ctx.calculateTime(1);
  assert.equal(out(1, 'totalDays_dhm'), '---');
});

test('setTheme falls back to auto for an unknown stored value', () => {
  const { ctx, buttons, documentElement } = loadApp();
  assert.doesNotThrow(() => ctx.setTheme('bogus'));
  assert.ok(['light', 'dark'].includes(documentElement.attrs['data-theme']));
  assert.equal(buttons.filter(b => b.classList.contains('active')).length, 1);
});

test('setTheme applies a known theme and marks its button active', () => {
  const { ctx, buttons, documentElement, storage } = loadApp();
  ctx.setTheme('light');
  assert.equal(documentElement.attrs['data-theme'], 'light');
  assert.equal(storage.get('calculatorTheme'), 'light');
  assert.equal(buttons[0].classList.contains('active'), true);
  assert.equal(buttons[1].classList.contains('active'), false);
});

test('setTheme still works when storage throws', () => {
  const { ctx, documentElement } = loadApp({ throwingStorage: true });
  assert.doesNotThrow(() => ctx.setTheme('dark'));
  assert.equal(documentElement.attrs['data-theme'], 'dark');
});

test('time longer than four digits is invalid instead of truncated', () => {
  const { ctx, getEl, setupRow, out } = loadApp();
  for (const t of ['12345', '00000', '123456']) {
    assert.equal(ctx.validateInput(t, 'startTime', 1), false, t);
    assert.equal(getEl('startTime1').classList.contains('invalid'), true, t);
  }
  // Four digits and shorter (padStart convention) stay valid.
  assert.equal(ctx.validateInput('1234', 'startTime', 1), true);
  assert.equal(ctx.validateInput('900', 'startTime', 1), true);
  setupRow(1, { st: '12345', et: '0100' });
  ctx.calculateTime(1);
  assert.equal(out(1, 'totalDays_dhm'), '---');
});

test('Diff-in-Days beyond the safe-integer range is invalid', () => {
  const { ctx, setupRow, out } = loadApp();
  for (const d of ['999999999999999999999999', '9999999999999999', '9007199254740992']) {
    assert.equal(ctx.validateInput(d, 'differenceInDays', 1), false, d);
  }
  assert.equal(ctx.validateInput('9007199254740991', 'differenceInDays', 1), true);
  setupRow(1, { st: '0000', et: '0100', diff: '999999999999999999999999' });
  ctx.calculateTime(1);
  assert.equal(out(1, 'totalDays_dhm'), '---');
  assert.equal(out(1, 'totalHours_hm'), '---');
  // Leading zeros still parse to their small value.
  assert.equal(ctx.validateInput('00000000000000000005', 'differenceInDays', 1), true);
  setupRow(2, { st: '0000', et: '0100', diff: '00000000000000000005' });
  ctx.calculateTime(2);
  assert.equal(out(2, 'totalDays_dhm'), '5');
  assert.equal(out(2, 'totalHours_hm'), '121');
});

test('parseEnteredDate builds the entered local date and time numerically', () => {
  const { ctx } = loadApp();
  const d = ctx.parseEnteredDate('12JUN25', 13, 45);
  assert.equal(d.getFullYear(), 2025);
  assert.equal(d.getMonth(), 5);
  assert.equal(d.getDate(), 12);
  assert.equal(d.getHours(), 13);
  assert.equal(d.getMinutes(), 45);
  assert.equal(d.getSeconds(), 0);
  const noYear = ctx.parseEnteredDate('01jan', 0, 0);
  assert.equal(noYear.getFullYear(), new Date().getFullYear());
  // Nonexistent DST-gap time rolls forward, as the old setHours form did.
  assert.equal(ctx.parseEnteredDate('09mar25', 2, 30).getHours(), 3);
  // One definition plus four call sites (both dates, both blocks); no string date parsing left.
  assert.equal(html.split('parseEnteredDate(').length - 1, 5);
  assert.equal(html.includes('${startDate.slice(2, 5)}'), false);
});

test('numeric construction preserves year-boundary and leap-day spans', () => {
  const { ctx, setupRow, out } = loadApp();
  setupRow(1, { sd: '31Dec25', ed: '01Jan26' });
  ctx.calculateTime(1);
  assert.equal(out(1, 'totalYears'), '0');
  assert.equal(out(1, 'totalMonths'), '0');
  assert.equal(out(1, 'totalDays_dhm'), '1');
  assert.equal(out(1, 'totalHours_hm'), '24');
  setupRow(2, { sd: '28Feb24', ed: '01Mar24' });
  ctx.calculateTime(2);
  assert.equal(out(2, 'totalDays_dhm'), '2');
  assert.equal(out(2, 'totalHours_hm'), '48');
});

test('invalid fields carry aria-invalid and clear when fixed', () => {
  const { ctx, getEl } = loadApp();
  assert.equal(ctx.validateInput('31feb25', 'startDate', 1), false);
  assert.equal(getEl('startDate1').attrs['aria-invalid'], 'true');
  assert.equal(ctx.validateInput('28feb25', 'startDate', 1), true);
  assert.equal(getEl('startDate1').attrs['aria-invalid'], undefined);
  assert.equal(ctx.validateInput('2400', 'startTime', 1), false);
  assert.equal(getEl('startTime1').attrs['aria-invalid'], 'true');
  assert.equal(ctx.validateInput('', 'startDate', 1), true);
  assert.equal(getEl('startDate1').attrs['aria-invalid'], undefined);
});

test('setTheme marks the active button aria-pressed', () => {
  const { ctx, buttons } = loadApp();
  ctx.setTheme('dark');
  assert.equal(buttons[0].attrs['aria-pressed'], 'false');
  assert.equal(buttons[1].attrs['aria-pressed'], 'true');
  assert.equal(buttons[2].attrs['aria-pressed'], 'false');
  ctx.setTheme('bogus');
  assert.equal(buttons[2].attrs['aria-pressed'], 'true');
  assert.equal(buttons[1].attrs['aria-pressed'], 'false');
});

test('page has no broken favicon reference', () => {
  assert.equal(html.includes('favicon.png'), false);
});

test('generated inputs carry aria-labels', () => {
  for (const label of ['Start time, four digits HHMM', 'End time, four digits HHMM', 'Difference in days', 'Start date, DDMMM or DDMMMYY', 'End date, DDMMM or DDMMMYY']) {
    assert.ok(html.includes(`aria-label="${label}"`), label);
  }
  const { ctx, appendedRows } = loadApp();
  ctx.addRow();
  assert.equal(appendedRows.length, 1);
  assert.ok(appendedRows[0].innerHTML.includes('id="startTime1"'));
  assert.ok(appendedRows[0].innerHTML.includes('aria-label="Start time'));
});

test('Y-M uses entered wall times when the start falls in the DST gap', () => {
  const { ctx, setupRow, out } = loadApp();
  // 02:30 on 09Mar25 does not exist in America/New_York (clocks jump 02:00->03:00),
  // so the constructed Date reads 03:30. Y-M must still compare the entered
  // labels: identical labels one month apart are 1 month, as for the real
  // 01:30 control below. Elapsed D-H-M is unchanged (743h either way).
  setupRow(1, { st: '0230', et: '0230', sd: '09Mar25', ed: '09Apr25' });
  ctx.calculateTime(1);
  assert.equal(out(1, 'totalMonths'), '1');
  assert.equal(out(1, 'totalHours_hm'), '743');
  setupRow(2, { st: '0130', et: '0130', sd: '09Mar25', ed: '09Apr25' });
  ctx.calculateTime(2);
  assert.equal(out(2, 'totalMonths'), '1');
  // Control: a real 03:30 start to 02:30 still borrows, so Y-M stays 0 months.
  setupRow(3, { st: '0330', et: '0230', sd: '09Mar25', ed: '09Apr25' });
  ctx.calculateTime(3);
  assert.equal(out(3, 'totalMonths'), '0');
});

test('Y-M uses entered wall times when the end falls in the DST gap', () => {
  const { ctx, setupRow, out } = loadApp();
  // Entered labels 02:45 -> 02:30 are 15 minutes short of a month, so the
  // borrow gives 0 months even though the constructed end reads 03:30.
  setupRow(1, { st: '0245', et: '0230', sd: '09Feb25', ed: '09Mar25' });
  ctx.calculateTime(1);
  assert.equal(out(1, 'totalMonths'), '0');
  // Identical entered labels give 1 month.
  setupRow(2, { st: '0230', et: '0230', sd: '09Feb25', ed: '09Mar25' });
  ctx.calculateTime(2);
  assert.equal(out(2, 'totalMonths'), '1');
});

test('init runs on DOMContentLoaded (not window load): theme plus ten rows', () => {
  const { listeners, appendedRows } = loadApp();
  assert.equal(typeof listeners.DOMContentLoaded, 'function');
  assert.equal(html.includes('window.onload'), false);
  assert.equal(appendedRows.length, 0);
  listeners.DOMContentLoaded();
  assert.equal(appendedRows.length, 10);
});

test('font request carries only the weights the page uses (400 and 500, no 700)', () => {
  assert.equal(html.includes('wght@400;500;700'), false);
  assert.equal(html.includes('wght@400;500&display=swap'), true);
  // No CSS rule asks for 700 (explicit weights are 500; body text is the 400 default).
  const weights = [...html.matchAll(/font-weight:\s*(\d+)/g)].map(m => m[1]);
  assert.deepEqual([...new Set(weights)], ['500']);
});

test('README documents how to open the app and run the tests', () => {
  const readme = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'README.md'), 'utf8');
  assert.ok(readme.includes('index.html'));
  assert.ok(readme.includes('node --test tests/calculator.test.mjs'));
});
