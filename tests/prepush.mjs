// The pre-push routine: a fixed set of two-step sequences run in a real
// browser on this machine before every push, at a phone's width with touch,
// a tablet's with and without touch, and a desktop's. Each failure the page
// has had needed two steps to show (do one thing, then another) and most of
// them only on a touch screen, so that is what is run here. After each
// sequence the same things are checked: the curve editor drawn with its 17
// years where the chart has them, the cards on the year last chosen, the
// values typed or dragged in force, nothing moved that should stay put, no
// error in the console and no sideways scroll.
//
// Not a *.test.mjs file, so "node --test" leaves it alone: it needs a browser.
// Local only: it serves this folder with python3 on a free port of its own and
// stops that server when done.
//
//   node tests/prepush.mjs [--known TAG,TAG] [--only N,N] [--headed]
//
// --known marks checks whose fix comes in a later push: they are reported as
// KNOWN and do not fail the run. Only a sequence's own checks carry its tag;
// the checks every run gets (no console errors, no sideways scroll, the run
// reaching its end) carry the tag "page" and are never known, so a new error
// in a sequence with a known failure still fails the run. PLAYWRIGHT in the environment points to
// Playwright's index.mjs when it is not at the default place.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PLAYWRIGHT = process.env.PLAYWRIGHT
  || '/Users/user/Desktop/claude_playground/outcome-testing/node_modules/playwright/index.mjs';

const args = process.argv.slice(2);
const listArg = name => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1].split(',').map(s => s.trim()).filter(Boolean) : [];
};
const KNOWN = new Set(listArg('--known'));
const ONLY = new Set(listArg('--only').map(Number));
const HEADED = args.includes('--headed');

const YEARS = Array.from({ length: 17 }, (_, i) => 2010 + i);
const WIDTHS = {
  phone: { viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true },
  // A large phone: still below 701 px, where a closed input group is
  // display: none and the editor in it has no width
  'phone-600': { viewport: { width: 600, height: 900 }, hasTouch: true, isMobile: true },
  // A large phone held upright: the Dutch readout over the editor is longest
  // against this width
  'phone-480': { viewport: { width: 480, height: 900 }, hasTouch: true, isMobile: true },
  tablet: { viewport: { width: 768, height: 1024 } },
  // A tablet with a touch screen: the row of fields, and taps whose touchend
  // the chart cancels, as on a phone
  'tablet-touch': { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true },
  desktop: { viewport: { width: 1280, height: 900 } },
};

// ---------- the local server ----------

function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

async function startServer() {
  const port = await freePort();
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'],
    { cwd: ROOT, stdio: 'ignore' });
  const url = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(url)).ok) return { server, url }; } catch (e) { /* not up yet */ }
    await new Promise(r => setTimeout(r, 100));
  }
  server.kill();
  throw new Error('the local server did not start');
}

// ---------- results ----------

const results = [];
let current = null;

function check(tag, what, ok, detail = '') {
  results.push({ seq: current.label, tag, what, ok: Boolean(ok), detail: ok ? '' : String(detail) });
}

// ---------- the page ----------

async function open(browser, url, width, { lang = 'en' } = {}) {
  const context = await browser.newContext(WIDTHS[width]);
  await context.addInitScript(l => {
    try { if (!sessionStorage.getItem('prepush')) { localStorage.setItem('language', l); sessionStorage.setItem('prepush', '1'); } } catch (e) { /* none */ }
  }, lang);
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(() => {
    const el = document.querySelector('#vertical-sliders-container .curve-editor-chart');
    const inst = el && window.echarts.getInstanceByDom(el);
    const s = inst && inst.getOption() && inst.getOption().series;
    return s && s.some(x => x.id === 'edit' && x.data && x.data.length === 17);
  }, null, { timeout: 15000 });
  await settle(page);
  return { page, context, errors, width, touch: Boolean(WIDTHS[width].hasTouch), phone: width.startsWith('phone') };
}

async function settle(page, ms = 350) {
  await page.waitForTimeout(ms);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

// Everything the checks read, in one pass over the page
function readPage(page) {
  return page.evaluate(async () => {
    // Where the chart's years stand, as the page works it out for the chart,
    // the editor and the year guide (timeline-frame.js), in the window's pixels.
    const { timelineState } = await import('./js/modules/chart.js');
    const { createTimelineFrame } = await import('./js/modules/timeline-frame.js');
    const frame = createTimelineFrame(document.getElementById('returnChart'));
    frame.drawn(timelineState());
    const at = frame.positions();
    const box = document.getElementById('vertical-sliders-container');
    const el = box && box.querySelector('.curve-editor-chart');
    const inst = el && window.echarts.getInstanceByDom(el);
    const option = inst && inst.getOption();
    const edit = option && (option.series || []).find(s => s.id === 'edit');
    const rect = el ? el.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
    const points = edit && edit.data ? edit.data.map(d => (d.value || d)) : [];
    const visible = n => n && n.getClientRects().length > 0
      && getComputedStyle(n).visibility !== 'hidden';
    const labels = [...document.querySelectorAll('#vertical-sliders-container .curve-editor-cell')]
      .map(cell => {
        const year = cell.querySelector('.curve-editor-year');
        const input = cell.querySelector('.curve-editor-num');
        const r = year.getBoundingClientRect();
        return { year: year.textContent, shown: visible(year) && !cell.closest('[hidden]'),
          x: r.left + r.width / 2, field: visible(input) && !cell.classList.contains('thin-off') };
      });
    const pick = box && box.querySelector('.curve-editor-pick');
    const num = t => Number(String(t).replace('−', '-').replace(/[^\d,.-]/g, '').replace(',', '.'));
    const doc = document.documentElement;
    return {
      chartXs: at ? at.xs : null,
      plotTop: at ? at.top + window.scrollY : null,
      editorTop: box ? box.getBoundingClientRect().top + window.scrollY : null,
      editor: { left: rect.left, top: rect.top, width: rect.width, height: rect.height,
        xs: points.map(p => rect.left + p[0]), values: points.map(p => p[1]) },
      labels,
      phone: box ? box.classList.contains('curve-editor-phone') : false,
      pick: pick && pick.classList.contains('on')
        ? { year: pick.querySelector('.curve-editor-pick-year').textContent,
          value: pick.querySelector('input').value,
          focused: document.activeElement === pick.querySelector('input') } : null,
      cardYears: [...new Set([...document.querySelectorAll('#hv-cards .hv-card-year')].map(n => n.textContent))],
      cards: ['.hv-irr', '.hv-capm', '.hv-diff'].map(s => num((document.querySelector(`#hv-cards ${s}`) || {}).textContent || '')),
      types: Object.fromEntries([...document.querySelectorAll('#hv-cards .hv-type-row')]
        .map(r => [r.dataset.type, num((r.querySelector('.hv-type-value') || {}).textContent || '')])),
      chip: (document.querySelector('#chart-pin .hv-year-num') || {}).textContent || '',
      hint: (document.getElementById('ig-hint') || {}).textContent || '',
      market: !document.getElementById('ig-market').classList.contains('ig-off'),
      sideways: doc.scrollWidth > doc.clientWidth + 1,
    };
  });
}

// ---------- the checks after each step ----------

// The editor drawn with its 17 points, each at the chart's x for its year
// within 1 px, and the year labels that show under them at the same x.
async function editorChecks(tag, s, page, when) {
  const st = await readPage(page);
  check(tag, `${when}: editor drawn (17 points)`, st.editor.xs.length === 17 && st.editor.width > 0,
    `${st.editor.xs.length} points, width ${st.editor.width}`);
  if (st.chartXs && st.editor.xs.length === 17) {
    const off = Math.max(...st.chartXs.map((x, i) => Math.abs(x - st.editor.xs[i])));
    check(tag, `${when}: editor points on the chart's years (<= 1 px)`, off <= 1, `${off.toFixed(2)} px`);
    const shown = st.labels.map((l, i) => ({ ...l, i })).filter(l => l.shown);
    const lOff = shown.length ? Math.max(...shown.map(l => Math.abs(l.x - st.chartXs[l.i]))) : Infinity;
    check(tag, `${when}: year labels on the chart's years (<= 1 px)`, lOff <= 1,
      shown.length ? `${lOff.toFixed(2)} px` : 'no label shows');
  }
  if (s.phone) {
    const want = (await page.evaluate(() => (localStorage.getItem('language') || 'nl')))
      === 'en' ? 'Tap a year and type a value.' : 'Tik op een jaar en typ een waarde.';
    check(tag, `${when}: phone hint`, st.phone && st.hint === want, `${st.phone ? 'phone' : 'not phone'}, "${st.hint}"`);
  }
  return st;
}

async function pageChecks(s, page, when, tag = 'page') {
  const st = await readPage(page);
  check(tag, `${when}: no sideways scroll`, !st.sideways, 'the page scrolls sideways');
  check(tag, `${when}: no console errors`, s.errors.length === 0, s.errors.slice(0, 2).join(' | '));
  return st;
}

function cardsOn(tag, st, year, when) {
  check(tag, `${when}: cards on ${year}`, st.cardYears.length === 1 && st.cardYears[0] === String(year),
    `cards on ${st.cardYears.join('/')}`);
}

// ---------- actions ----------

// A tap (phone) or click at a point of the window, scrolled into view first
async function press(s, x, y) {
  if (s.touch) await s.page.touchscreen.tap(x, y);
  else await s.page.mouse.click(x, y);
}

async function inView(page, selector) {
  await page.evaluate(sel => {
    const n = document.querySelector(sel);
    const r = n.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) window.scrollBy(0, r.top - (window.innerHeight - r.height) / 2);
  }, selector);
  await settle(page, 150);
}

async function tapChartYear(s, year) {
  await inView(s.page, '#returnChart');
  const st = await readPage(s.page);
  const box = await s.page.locator('#returnChart').boundingBox();
  const y = Math.max(st.plotTop - (await s.page.evaluate(() => window.scrollY)) + 30, box.y + box.height * 0.4);
  await press(s, st.chartXs[YEARS.indexOf(year)], y);
  await settle(s.page);
}

async function tapEditorYear(s, year) {
  await inView(s.page, '#vertical-sliders-container');
  const st = await readPage(s.page);
  const x = st.editor.xs[YEARS.indexOf(year)];
  await press(s, x, st.editor.top + st.editor.height / 2);
  await settle(s.page);
}

async function tap(s, selector) {
  const loc = s.page.locator(selector).first();
  await loc.scrollIntoViewIfNeeded();
  if (s.touch) await loc.tap();
  else await loc.click();
  await settle(s.page);
}

// The six 2026 figures at the defaults: IRR, CAPM norm and their difference
// on the first three cards, and the IRR of the three other investor types on
// the fourth (the average's is the first card's)
const DEFAULTS = { irr: 2.78, capm: 6.46, diff: -3.68, institutional: 4.25, private: 0.27, foreign: 3.83 };
const DEFAULTS_TEXT = Object.values(DEFAULTS).join(' / ');
const figures = st => ({ irr: st.cards[0], capm: st.cards[1], diff: st.cards[2],
  institutional: st.types.institutional, private: st.types.private, foreign: st.types.foreign });
const atDefaults = st => Object.entries(figures(st)).every(([k, v]) => v === DEFAULTS[k]);
const shownFigures = st => Object.values(figures(st)).join(' / ');

const openGroup = (s, name) => tap(s, `#ig-tab-${name}`);
const valueOf = (st, year) => st.editor.values[YEARS.indexOf(year)];

// ---------- the sequences ----------

const SEQUENCES = [
  {
    n: 1, tag: 'B3', widths: ['phone', 'phone-600', 'tablet'],
    name: 'change in Investor and DCF model, then open Market',
    async run(s) {
      await openGroup(s, 'investor');
      await tap(s, '.investor-preset-btn[data-preset="private"]');
      const field = s.page.locator('#ig-investor .ig-input[data-key="ltv"][data-type="private"] .ig-num');
      await field.scrollIntoViewIfNeeded();
      await field.fill('55');
      await field.press('Enter');
      await settle(s.page);
      await openGroup(s, 'model');
      await openGroup(s, 'market');
      const st = await editorChecks(this.tag, s, s.page, 'Market opened again');
      cardsOn(this.tag, st, 2026, 'Market opened again');
    },
  },
  {
    n: 2, tag: 'B2', widths: ['phone', 'phone-600', 'desktop'],
    name: 'edit 2026, open Investor, Restore defaults, open Market',
    async run(s) {
      const before = valueOf(await readPage(s.page), 2026);
      if (s.phone) {
        await tapEditorYear(s, 2026);
        await s.page.keyboard.press('ControlOrMeta+A');
        await s.page.keyboard.type('7.5');
        await s.page.keyboard.press('Enter');
      } else {
        const field = s.page.locator('#vertical-sliders-container .curve-editor-cell .curve-editor-num').nth(16);
        await field.click();
        await field.fill('7.5');
        await field.press('Enter');
      }
      await settle(s.page);
      check(this.tag, '2026 edited', valueOf(await readPage(s.page), 2026) === 7.5, valueOf(await readPage(s.page), 2026));
      await openGroup(s, 'investor');
      await tap(s, '#reset-defaults');
      await openGroup(s, 'market');
      const st = await editorChecks(this.tag, s, s.page, 'after Restore defaults');
      check(this.tag, 'after Restore defaults: 2026 back to its default', valueOf(st, 2026) === before,
        `${valueOf(st, 2026)} against ${before}`);
    },
  },
  {
    n: 3, tag: 'B5', widths: ['phone'],
    name: 'tap year A then year B, in the chart and in the editor',
    async run(s) {
      await tapChartYear(s, 2017);
      await tapChartYear(s, 2019);
      let st = await readPage(s.page);
      check(this.tag, 'chart 2017 then 2019: chip on 2019', st.chip === '2019', `chip "${st.chip}"`);
      cardsOn(this.tag, st, 2019, 'chart 2017 then 2019');
      await editorChecks(this.tag, s, s.page, 'chart taps');
      await tapChartYear(s, 2019);
      await s.page.evaluate(() => document.activeElement && document.activeElement.blur());
      await settle(s.page);
      await tapEditorYear(s, 2010);
      await tapEditorYear(s, 2026);
      st = await readPage(s.page);
      check(this.tag, 'editor 2010 then 2026: field on 2026', st.pick && st.pick.year === '2026',
        `field ${st.pick ? st.pick.year : 'none'}`);
      cardsOn(this.tag, st, 2026, 'editor 2010 then 2026');
      await editorChecks(this.tag, s, s.page, 'editor taps');
    },
  },
  {
    n: 4, tag: 'B4', widths: ['phone'], lang: 'nl',
    name: 'type a value without Enter, then tap another year (Dutch)',
    async run(s) {
      await tapEditorYear(s, 2021);
      await s.page.keyboard.press('ControlOrMeta+A');
      await s.page.keyboard.type('3,3');
      await tapEditorYear(s, 2015);
      let st = await readPage(s.page);
      check(this.tag, 'editor: 2021 took 3,3', valueOf(st, 2021) === 3.3, `2021 is ${valueOf(st, 2021)}`);
      cardsOn(this.tag, st, 2015, 'editor: after the tap on 2015');
      await s.page.keyboard.press('ControlOrMeta+A');
      await s.page.keyboard.type('4,4');
      await tapChartYear(s, 2012);
      st = await readPage(s.page);
      check(this.tag, 'chart: 2015 took 4,4', valueOf(st, 2015) === 4.4, `2015 is ${valueOf(st, 2015)}`);
      cardsOn(this.tag, st, 2012, 'chart: after the tap on 2012');
      const before = valueOf(st, 2012);
      // The chart's tap leaves the keyboard down: the field is taken in the editor
      await tapEditorYear(s, 2012);
      await s.page.keyboard.press('ControlOrMeta+A');
      await s.page.keyboard.type('abc');
      await tapEditorYear(s, 2013);
      st = await readPage(s.page);
      check(this.tag, 'text that is no number is dropped: 2012 keeps its value',
        valueOf(st, 2012) === before, `2012 ${before} -> ${valueOf(st, 2012)}`);
      check(this.tag, 'text that is no number is dropped: the field on 2013 without it',
        st.pick && st.pick.year === '2013' && !/abc/.test(st.pick.value), JSON.stringify(st.pick));
      cardsOn(this.tag, st, 2013, 'after the dropped text');
      await editorChecks(this.tag, s, s.page, 'after typing');
    },
  },
  {
    n: 4, tag: 'B4', widths: ['tablet-touch'],
    name: 'type in a row field without Enter, then tap a year in the chart',
    async run(s) {
      // Two years whose fields show at this width, and two others to tap
      const shown = (await readPage(s.page)).labels.map((l, i) => (l.field ? YEARS[i] : null)).filter(Boolean);
      const [a, b] = [shown[shown.length - 2], shown[1]];
      const typeIn = async (year, text) => {
        const field = s.page.locator('#vertical-sliders-container .curve-editor-cell .curve-editor-num').nth(YEARS.indexOf(year));
        await field.scrollIntoViewIfNeeded();
        await field.tap();
        await s.page.keyboard.press('ControlOrMeta+A');
        await s.page.keyboard.type(text);
      };
      await typeIn(a, '3.3');
      await tapChartYear(s, 2015);
      let st = await readPage(s.page);
      check(this.tag, `row field: ${a} took 3.3`, valueOf(st, a) === 3.3, `${a} is ${valueOf(st, a)}`);
      check(this.tag, 'row field: chip on 2015', st.chip === '2015', `chip "${st.chip}"`);
      cardsOn(this.tag, st, 2015, 'row field: after the tap on 2015');
      const before = valueOf(st, b);
      await typeIn(b, 'abc');
      await tapChartYear(s, 2012);
      st = await readPage(s.page);
      check(this.tag, `row field: text that is no number is dropped, ${b} keeps its value`,
        valueOf(st, b) === before, `${b} ${before} -> ${valueOf(st, b)}`);
      cardsOn(this.tag, st, 2012, 'row field: after the tap on 2012');
      await editorChecks(this.tag, s, s.page, 'after typing');
    },
  },
  {
    n: 5, tag: 'V6', widths: ['tablet', 'desktop'],
    name: 'pin and unpin a year',
    async run(s) {
      await s.page.mouse.move(1, 1);
      await settle(s.page);
      const a = await readPage(s.page);
      await tapChartYear(s, 2018);
      const b = await readPage(s.page);
      check(this.tag, 'pinned: chip on 2018', b.chip === '2018', `chip "${b.chip}"`);
      check(this.tag, 'pinned: plot top unchanged', Math.abs(b.plotTop - a.plotTop) < 1, `${a.plotTop} -> ${b.plotTop}`);
      check(this.tag, 'pinned: editor top unchanged', Math.abs(b.editorTop - a.editorTop) < 1, `${a.editorTop} -> ${b.editorTop}`);
      await tap(s, '#chart-pin .hv-year-chip');
      await s.page.mouse.move(1, 1);
      await settle(s.page);
      const c = await readPage(s.page);
      check(this.tag, 'unpinned: no chip', c.chip === '', `chip "${c.chip}"`);
      check(this.tag, 'unpinned: plot top back', Math.abs(c.plotTop - a.plotTop) < 1, `${a.plotTop} -> ${c.plotTop}`);
      check(this.tag, 'unpinned: editor top back', Math.abs(c.editorTop - a.editorTop) < 1, `${a.editorTop} -> ${c.editorTop}`);
      await editorChecks(this.tag, s, s.page, 'after unpin');
    },
  },
  {
    n: 5, tag: 'V6', widths: ['desktop'],
    name: 'hover every year, pin and unpin, at widths from 701 to 1440 px, line and box view',
    // Whether the legend stands in the title row once depended on how wide
    // the pinned year's chip and the box view's readout were at the moment,
    // and once moved down it stayed down; it happened only at the widths where
    // the legend just fitted, which differ by language and view. So every
    // width from a tablet's up is tried, in both views, with every year
    // hovered (the readout follows it) and a year pinned and let go.
    async run(s) {
      const widths = Array.from({ length: 24 }, (_, k) => 701 + 32 * k).concat([1440]);
      const tops = async () => {
        const st = await readPage(s.page);
        return { plot: st.plotTop, editor: st.editorTop };
      };
      for (const view of ['line', 'boxplot']) {
        if (view === 'boxplot') await tap(s, '#boxplot-btn');
        const moved = [];
        for (const width of widths) {
          await s.page.setViewportSize({ width, height: 1000 });
          await settle(s.page, 250);
          await s.page.mouse.move(1, 1);
          await inView(s.page, '#returnChart');
          await settle(s.page, 150);
          const a = await tops();
          const at = (await readPage(s.page)).chartXs;
          const box = await s.page.locator('#returnChart').boundingBox();
          const y = box.y + box.height * 0.6;
          const seen = [];
          if (view === 'boxplot') {
            for (const x of at) {
              await s.page.mouse.move(x, y);
              await s.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
              seen.push(await tops());
            }
          }
          await s.page.mouse.click(at[8], y);
          await settle(s.page, 150);
          seen.push(await tops());
          await s.page.locator('#chart-pin .hv-year-chip').click();
          await s.page.mouse.move(1, 1);
          await settle(s.page, 150);
          seen.push(await tops());
          const off = Math.max(...seen.map(t => Math.max(Math.abs(t.plot - a.plot), Math.abs(t.editor - a.editor))));
          if (off >= 1) moved.push(`${width}: ${off.toFixed(0)} px`);
        }
        check(this.tag, `${view} view, ${widths.length} widths 701-1440: plot and editor tops unchanged by hover, pin and unpin`,
          moved.length === 0, moved.join(', '));
      }
      await s.page.setViewportSize(WIDTHS.desktop.viewport);
      await settle(s.page);
      await editorChecks(this.tag, s, s.page, 'after the widths');
    },
  },
  {
    n: 6, tag: 'stays-put', widths: ['phone', 'tablet'],
    name: 'switch parameter while narrow',
    async run(s) {
      const a = await readPage(s.page);
      for (const param of ['monthly_rent', 'cpb_inflation', 'property_price', 'transfer_tax', 'mortgage_rate']) {
        await tap(s, `.tv-tab[data-param="${param}"]`);
        const b = await readPage(s.page);
        check(this.tag, `${param}: editor top unchanged`, Math.abs(b.editorTop - a.editorTop) < 1,
          `${a.editorTop} -> ${b.editorTop}`);
        await editorChecks(this.tag, s, s.page, param);
      }
    },
  },
  {
    // The readout above the editor is longer in Dutch: there it wrapped onto
    // a second line for some parameters and not for others, at a tablet's
    // width and on a large phone, and moved the editor
    n: 6, tag: 'stays-put', widths: ['phone-480', 'tablet'], lang: 'nl',
    name: 'switch parameter while narrow (Dutch)',
    async run(s) {
      const a = await readPage(s.page);
      for (const param of ['monthly_rent', 'cpb_inflation', 'property_price', 'transfer_tax', 'mortgage_rate']) {
        await tap(s, `.tv-tab[data-param="${param}"]`);
        const b = await readPage(s.page);
        check(this.tag, `${param}: editor top unchanged`, Math.abs(b.editorTop - a.editorTop) < 1,
          `${a.editorTop} -> ${b.editorTop}`);
        await editorChecks(this.tag, s, s.page, param);
      }
      const tab = await s.page.$eval('.tv-tab[data-param="property_price"]', n => n.textContent.replace(/\s+/g, ' ').trim());
      check(this.tag, 'property_price tab: "Gemiddelde verkoopprijs (€ ×1.000)"', tab === 'Gemiddelde verkoopprijs (€ ×1.000)', tab);
    },
  },
  {
    n: 7, tag: 'B3', widths: ['phone'],
    name: 'switch type, view and language with the editor shown and hidden',
    async run(s) {
      const steps = async where => {
        await tap(s, '.investor-preset-btn[data-preset="private"]');
        if (where === 'shown') await editorChecks(this.tag, s, s.page, `${where}: type`);
        await tap(s, '#boxplot-btn');
        await tap(s, '#line-chart-btn');
        if (where === 'shown') await editorChecks(this.tag, s, s.page, `${where}: view`);
        await tap(s, '.lang-btn[data-lang="nl"]');
        await tap(s, '.lang-btn[data-lang="en"]');
        if (where === 'shown') await editorChecks(this.tag, s, s.page, `${where}: language`);
        await tap(s, '.investor-preset-btn[data-preset="average"]');
      };
      await steps('shown');
      await openGroup(s, 'investor');
      await steps('hidden');
      await openGroup(s, 'market');
      await editorChecks(this.tag, s, s.page, 'shown again');
    },
  },
  {
    n: 8, tag: 'V7', widths: ['tablet'],
    name: 'every parameter has a field and a label under every year',
    async run(s) {
      for (const param of ['mortgage_rate', 'monthly_rent', 'cpb_inflation', 'property_price', 'transfer_tax']) {
        await tap(s, `.tv-tab[data-param="${param}"]`);
        const st = await readPage(s.page);
        const fields = st.labels.filter(l => l.field).length;
        const labels = st.labels.filter(l => l.shown).length;
        check(this.tag, `${param}: 17 fields and 17 labels`, fields === 17 && labels === 17, `${fields} fields, ${labels} labels`);
        if (param === 'property_price') {
          // In thousands of euros: the figures short enough for every year's field
          const texts = await s.page.$$eval('#vertical-sliders-container .curve-editor-cell .curve-editor-num', ns => ns.map(n => n.value));
          check(this.tag, 'property_price: shown in thousands of euros', texts.every(t => /^\d{1,3}(,\d{3})?$/.test(t) && Number(t.replace(',', '')) < 2000),
            texts.slice(0, 3).join(' '));
          const tab = await s.page.$eval('.tv-tab[data-param="property_price"]', n => n.textContent.replace(/\s+/g, ' ').trim());
          check(this.tag, 'property_price tab: "Average sale price (€ ×1,000)"', tab === 'Average sale price (€ ×1,000)', tab);
        }
      }
      await editorChecks(this.tag, s, s.page, 'parameters');
    },
  },
  {
    n: 9, tag: 'desktop', widths: ['desktop'],
    name: 'drag a point, type with Enter, Restore defaults',
    async run(s) {
      const a = await readPage(s.page);
      check(this.tag, `defaults: ${DEFAULTS_TEXT}`, atDefaults(a), shownFigures(a));
      await inView(s.page, '#vertical-sliders-container');
      const p = await s.page.evaluate(() => {
        const el = document.querySelector('#vertical-sliders-container .curve-editor-chart');
        const inst = window.echarts.getInstanceByDom(el);
        const d = inst.getOption().series.find(x => x.id === 'edit').data[8].value;
        const [x, y] = inst.convertToPixel('grid', d);
        const r = el.getBoundingClientRect();
        return { x: r.left + x, y: r.top + y };
      });
      await s.page.mouse.move(p.x, p.y);
      await s.page.mouse.down();
      await s.page.mouse.move(p.x, p.y - 12, { steps: 4 });
      await s.page.mouse.move(p.x, p.y - 25, { steps: 4 });
      await s.page.mouse.up();
      await settle(s.page, 500);
      let st = await readPage(s.page);
      check(this.tag, 'drag: 2018 moved up', valueOf(st, 2018) > valueOf(a, 2018), `${valueOf(a, 2018)} -> ${valueOf(st, 2018)}`);
      const field = s.page.locator('#vertical-sliders-container .curve-editor-cell .curve-editor-num').nth(12);
      await field.click();
      await field.fill('5.25');
      await field.press('Enter');
      await settle(s.page);
      st = await readPage(s.page);
      check(this.tag, 'typed with Enter: 2022 is 5.25', valueOf(st, 2022) === 5.25, `2022 is ${valueOf(st, 2022)}`);
      await editorChecks(this.tag, s, s.page, 'after editing');
      await s.page.mouse.move(1, 1);
      await tap(s, '#reset-defaults');
      await s.page.mouse.move(1, 1);
      await settle(s.page, 500);
      st = await readPage(s.page);
      check(this.tag, 'Restore defaults: every value back',
        st.editor.values.every((v, i) => v === a.editor.values[i]), 'values differ');
      check(this.tag, `Restore defaults: ${DEFAULTS_TEXT} again`, atDefaults(st), shownFigures(st));
      await editorChecks(this.tag, s, s.page, 'after Restore defaults');
    },
  },
  {
    n: 10, tag: 'keys', widths: ['desktop'],
    name: 'keyboard on the chart: Tab, arrows, Enter pins, Esc unpins',
    async run(s) {
      let reached = false;
      for (let i = 0; i < 80 && !reached; i++) {
        await s.page.keyboard.press('Tab');
        reached = await s.page.evaluate(() => document.activeElement && document.activeElement.id === 'returnChart');
      }
      check(this.tag, 'Tab reaches the chart', reached, 'not reached in 80 presses');
      if (!reached) return;
      await s.page.keyboard.press('ArrowLeft');
      await s.page.keyboard.press('ArrowLeft');
      await settle(s.page);
      let st = await readPage(s.page);
      cardsOn(this.tag, st, 2024, 'two arrows left');
      await s.page.keyboard.press('Enter');
      await settle(s.page);
      st = await readPage(s.page);
      check(this.tag, 'Enter pins 2024', st.chip === '2024', `chip "${st.chip}"`);
      await s.page.keyboard.press('Escape');
      await settle(s.page);
      st = await readPage(s.page);
      check(this.tag, 'Esc unpins', st.chip === '', `chip "${st.chip}"`);
      await editorChecks(this.tag, s, s.page, 'keyboard');
    },
  },
  {
    n: 11, tag: 'top', widths: ['desktop'],
    name: 'the line under the type tabs, its link to Investor, and the compare link to the Data tab',
    async run(s) {
      const top = () => s.page.evaluate(() => {
        const shows = id => { const n = document.getElementById(id); return Boolean(n && !n.hidden && n.getClientRects().length); };
        return {
          note: shows('average-note'), summary: shows('type-summary'),
          text: (document.getElementById('type-summary') || {}).textContent || '',
          investor: (document.getElementById('ig-tab-investor') || { getAttribute: () => null }).getAttribute('aria-selected'),
          data: (document.getElementById('data-sources') || { style: {} }).style.display,
          bar: shows('analysis-bar'),
        };
      });
      let t = await top();
      check(this.tag, 'average tab: the average note, no settings line', t.note && !t.summary, JSON.stringify(t));
      await tap(s, '.investor-preset-btn[data-preset="private"]');
      t = await top();
      check(this.tag, 'private tab: the settings line, no average note', t.summary && !t.note && /^LTV \d+% · .+ · \d+ /.test(t.text),
        JSON.stringify(t));
      await tap(s, '#type-summary');
      t = await top();
      check(this.tag, 'the settings line opens Investor', t.investor === 'true', `Investor tab aria-selected ${t.investor}`);
      await tap(s, '#compare-types');
      t = await top();
      check(this.tag, 'compare link: the Data tab shown, the type bar hidden', t.data === 'block' && !t.bar, JSON.stringify(t));
      await tap(s, '.tab-button[data-tab="main-analysis"]');
      await openGroup(s, 'market');
      await editorChecks(this.tag, s, s.page, 'back from the Data tab');
    },
  },
  {
    n: 12, tag: 'keyboard', widths: ['phone', 'phone-600'],
    name: 'tap a year in the chart, then in the editor, with the keyboard coming up',
    async run(s) {
      // A stand-in for the visual viewport that the keyboard shrinks: Chromium
      // shows no on-screen keyboard. It starts as the whole window.
      await s.page.evaluate(() => {
        const view = new EventTarget();
        view.offsetTop = 0;
        view.offsetLeft = 0;
        view.width = window.innerWidth;
        view.height = window.innerHeight;
        view.scale = 1;
        Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => view });
      });
      const field = () => s.page.evaluate(() => {
        const input = document.querySelector('#vertical-sliders-container .curve-editor-pick input');
        const r = input.getBoundingClientRect();
        const v = window.visualViewport;
        return { focused: document.activeElement === input, top: r.top, bottom: r.bottom,
          viewTop: v.offsetTop, viewBottom: v.offsetTop + v.height };
      });
      await tapChartYear(s, 2018);
      let st = await readPage(s.page);
      let f = await field();
      check(this.tag, 'chart tap on 2018: the field on 2018', st.pick && st.pick.year === '2018', JSON.stringify(st.pick));
      check(this.tag, 'chart tap on 2018: the field without the keyboard', !f.focused, 'the field has the focus');
      cardsOn(this.tag, st, 2018, 'chart tap on 2018');
      await tapEditorYear(s, 2020);
      st = await readPage(s.page);
      f = await field();
      check(this.tag, 'editor tap on 2020: the field on 2020 with the keyboard', st.pick && st.pick.year === '2020' && f.focused,
        JSON.stringify({ pick: st.pick, focused: f.focused }));
      // The keyboard comes up over the lower 340 px of the window
      await s.page.evaluate(() => {
        window.visualViewport.height = window.innerHeight - 340;
        window.visualViewport.dispatchEvent(new Event('resize'));
      });
      await settle(s.page);
      f = await field();
      check(this.tag, 'keyboard up: the field in sight above it', f.focused && f.top >= f.viewTop && f.bottom <= f.viewBottom,
        JSON.stringify(f));
      // Another year with the keyboard still up, the field pushed under it by
      // a scroll: no focus and no resize come, the tap itself brings it back
      await s.page.evaluate(() => {
        const r = document.querySelector('#vertical-sliders-container .curve-editor-pick input').getBoundingClientRect();
        const v = window.visualViewport;
        window.scrollBy(0, -(v.offsetTop + v.height - r.top + 10));
      });
      f = await field();
      check(this.tag, 'scrolled: the field under the keyboard', f.top > f.viewBottom, JSON.stringify(f));
      await tapEditorYear(s, 2011);
      f = await field();
      check(this.tag, 'another year, no resize: the field back in sight', f.focused && f.top >= f.viewTop && f.bottom <= f.viewBottom,
        JSON.stringify(f));
      await s.page.evaluate(() => {
        const v = window.visualViewport;
        window.scrollTo(0, document.documentElement.scrollHeight);
        v.dispatchEvent(new Event('resize'));
      });
      await settle(s.page);
      f = await field();
      check(this.tag, 'page scrolled to its end, the view resized: the field in sight', f.focused && f.top >= f.viewTop && f.bottom <= f.viewBottom,
        JSON.stringify(f));
      // The field left: the keyboard goes, and the room below the page with it
      await s.page.evaluate(() => {
        document.activeElement.blur();
        window.visualViewport.height = window.innerHeight;
        window.visualViewport.dispatchEvent(new Event('resize'));
      });
      await settle(s.page);
      const room = await s.page.evaluate(() => [...document.querySelectorAll('.keyboard-room')].reduce((h, n) => h + n.offsetHeight, 0));
      check(this.tag, 'field left: no room left below the page', room === 0, `${room} px`);
      cardsOn(this.tag, await readPage(s.page), 2018, 'field left: back to the pinned year');
      await editorChecks(this.tag, s, s.page, 'after the keyboard');
    },
  },
];

// ---------- run ----------

const { chromium } = await import(PLAYWRIGHT);
const { server, url } = await startServer();
// The server is stopped however the run ends: an error on the way (a browser
// that will not start) and an interrupt from the keyboard included.
const stopServer = () => { if (server.exitCode === null && !server.killed) server.kill(); };
process.on('exit', stopServer);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { stopServer(); process.exit(130); });
let browser = null;
const started = Date.now();
try {
  browser = await chromium.launch({ headless: !HEADED });
  for (const seq of SEQUENCES) {
    if (ONLY.size && !ONLY.has(seq.n)) continue;
    for (const width of seq.widths) {
      current = { label: `${seq.n} ${width}${seq.lang === 'nl' ? ' NL' : ''}` };
      let s = null;
      try {
        s = await open(browser, url, width, { lang: seq.lang || 'en' });
        await seq.run.call(seq, s);
        await pageChecks(s, s.page, 'end');
        check('page', `${seq.name}: ran to its end`, true);
      } catch (e) {
        check('page', `${seq.name}: ran to its end`, false, e.message.split('\n')[0]);
      } finally {
        if (s) await s.context.close();
      }
    }
  }
} finally {
  if (browser) await browser.close();
  stopServer();
}

// ---------- report ----------

const status = r => (r.ok ? 'PASS' : KNOWN.has(r.tag) ? 'KNOWN' : 'FAIL');
const rows = results.map(r => [status(r), r.seq, `[${r.tag}]`, r.what, r.detail]);
const w = [0, 1, 2, 3].map(i => Math.max(...rows.map(r => r[i].length)));
for (const r of rows) {
  console.log(`${r[0].padEnd(w[0])}  ${r[1].padEnd(w[1])}  ${r[2].padEnd(w[2])}  ${r[3]}${r[4] ? `  (${r[4]})` : ''}`);
}
const count = k => rows.filter(r => r[0] === k).length;
const failTags = [...new Set(results.filter(r => status(r) === 'FAIL').map(r => r.tag))];
const knownTags = [...new Set(results.filter(r => status(r) === 'KNOWN').map(r => r.tag))];
const runs = new Set(results.map(r => r.seq)).size;
const seconds = Math.round((Date.now() - started) / 1000);
console.log('');
console.log(`Pre-push routine (tests/prepush.mjs, local Chromium): ${runs} runs of `
  + `${new Set(results.map(r => r.seq.split(' ')[0])).size} two-step sequences at 375, 480 and 600 px with touch, `
  + `768 px with and without touch, 1280 px and widths from 701 to 1440 px, two in Dutch, ${results.length} checks in ${seconds} s: `
  + `${count('PASS')} passed, ${count('FAIL')} failed${failTags.length ? ` (${failTags.join(', ')})` : ''}, `
  + `${count('KNOWN')} known${knownTags.length ? ` (${knownTags.join(', ')}, fixed in a later push)` : ''}.`
  + (count('FAIL') ? ' Not ready to push.' : ' Ready to push.'));
process.exit(count('FAIL') ? 1 : 0);
