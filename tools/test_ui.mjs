// Minimal CDP-driven smoke test + screenshots. Requires local Chrome.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9333;
const OUT = 'C:\\Users\\gnatho\\AppData\\Local\\Temp\\opencode';
const PAGE = 'file:///C:/Users/gnatho/.t3/projects/50-short-stories/index.html';
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'fss-chrome-'));

const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--disable-gpu', '--hide-scrollbars', 'about:blank'
], { stdio: 'ignore' });

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function getJSON(url, method = 'GET') {
  const res = await fetch(url, { method });
  return res.json();
}
let ws;
let nextId = 1;
const pending = new Map();
const consoleErrors = [];
function send(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
async function evaluate(script) {
  const r = await send('Runtime.evaluate', { expression: script, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
  return r.result.value;
}
async function shot(name, fullPage = false) {
  const p = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: fullPage });
  const file = path.join(OUT, name + '.png');
  fs.writeFileSync(file, Buffer.from(p.data, 'base64'));
  return file;
}
async function waitFor(sel, timeout = 6000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const ok = await evaluate(`!!document.querySelector(${JSON.stringify(sel)})`);
    if (ok) return true;
    await sleep(80);
  }
  return false;
}
async function viewport(w, h, mobile = false) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile });
  if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
}

try {
  for (let i = 0; i < 40; i++) {
    try { const v = await getJSON(`http://127.0.0.1:${PORT}/json/version`); if (v.webSocketDebuggerUrl) break; } catch {}
    await sleep(150);
  }
  const target = await getJSON(`http://127.0.0.1:${PORT}/json/new?about:blank`, 'PUT');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) p.reject(new Error(JSON.stringify(msg.error))); else p.resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push('EXC: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push('CONSOLE: ' + msg.params.args.map(a => a.value || a.description).join(' '));
    }
  };
  await send('Page.enable'); await send('Runtime.enable');

  const files = [];
  const results = {};

  // ---- Library, desktop
  await viewport(1280, 900, false);
  await send('Page.navigate', { url: PAGE });
  await waitFor('.card[href]');
  await sleep(400);
  files.push(await shot('lib-desktop'));

  // ---- Library, iPhone portrait
  await viewport(390, 844, true);
  await send('Page.navigate', { url: PAGE });
  await waitFor('.card[href]');
  await sleep(400);
  files.push(await shot('lib-mobile', true));

  // ---- Open story
  await evaluate(`document.querySelector('a.card[href]').click()`);
  await waitFor('#storyBody .w');
  await sleep(500);
  results.readerTitle = await evaluate(`document.querySelector('.story-head h1').textContent`);
  results.highlighted = await evaluate(`document.querySelectorAll('#storyBody .w').length`);
  results.paragraphs = await evaluate(`document.querySelectorAll('#storyBody p').length`);
  results.firstParagraph = await evaluate(`document.querySelector('#storyBody p').textContent.slice(0,90)`);
  files.push(await shot('reader-mobile-top', false));

  // click "marquee" word
  const clicked = await evaluate(`(() => { const ws=[...document.querySelectorAll('#storyBody .w')]; const w=ws.find(x=>x.dataset.k==='marquee'); if(!w) return null; w.scrollIntoView({block:'center'}); w.click(); return w.textContent; })()`);
  await sleep(500);
  results.clicked = clicked;
  results.sheet = await evaluate(`({word:document.querySelector('#sheetWord').textContent, zh:document.querySelector('#sheetZh').textContent, en:document.querySelector('#sheetEn').textContent, ex:document.querySelector('#sheetEx').textContent, shown:document.querySelector('#sheet').classList.contains('show')})`);
  files.push(await shot('reader-sheet-mobile'));

  // save word
  await evaluate(`document.querySelector('#saveBtn').click()`);
  results.savedCount = await evaluate(`document.querySelector('#savedCount').textContent`);
  // close sheet
  await evaluate(`document.querySelector('#sheetClose').click()`);
  await sleep(350);

  // phrase check: a bang slap in the eye
  results.phrase = await evaluate(`(() => { const w=[...document.querySelectorAll('#storyBody .w')].find(x=>x.dataset.k==='a bang slap in the eye'); if(!w) return null; w.click(); return { text:w.textContent, zh:document.querySelector('#sheetZh').textContent }; })()`);
  await sleep(300);
  files.push(await shot('reader-phrase-mobile'));
  await evaluate(`document.querySelector('#sheetClose').click()`);
  await sleep(250);

  // settings modal
  await evaluate(`document.querySelector('#btnSettings').click()`);
  await sleep(350);
  files.push(await shot('settings-mobile'));
  await evaluate(`document.querySelector('#hlToggle').click()`);
  results.noHighlightClass = await evaluate(`document.body.classList.contains('no-highlight')`);
  // theme night + font up
  await evaluate(`document.querySelector('[data-theme="night"]').click(); document.querySelector('#fontUp').click();`);
  await sleep(250);
  files.push(await shot('settings-night-mobile'));
  await evaluate(`document.querySelector('#modalClose').click()`);
  await sleep(300);
  files.push(await shot('reader-night-mobile'));
  // reset to paper
  await evaluate(`document.querySelector('#btnSettings').click()`);
  await sleep(250);
  await evaluate(`document.querySelector('[data-theme="paper"]').click(); document.querySelector('#hlToggle').click();`);
  await sleep(150);
  await evaluate(`document.querySelector('#modalClose').click()`);
  await sleep(200);

  // vocabulary modal
  await evaluate(`document.querySelector('#btnVocab').click()`);
  await sleep(350);
  results.vocabItems = await evaluate(`document.querySelectorAll('.vocab-item').length`);
  files.push(await shot('vocab-mobile'));
  await evaluate(`document.querySelector('#modalClose').click()`);
  await sleep(250);

  // scroll to end to test progress + end
  await evaluate(`window.scrollTo(0, document.documentElement.scrollHeight)`);
  await sleep(600);
  results.progress = await evaluate(`document.querySelector('#progressBar').style.width`);
  results.storedProgress = await evaluate(`localStorage.getItem('fss:progress:v1')`);
  files.push(await shot('reader-end-mobile'));

  // Desktop reader
  await viewport(1280, 900, false);
  await evaluate(`window.scrollTo(0, 1100)`);
  await sleep(300);
  files.push(await shot('reader-desktop'));

  // back to library and check continue chip
  await evaluate(`document.querySelector('#btnBack').click()`);
  await waitFor('.card[href]');
  await sleep(400);
  results.cardMeta = await evaluate(`document.querySelector('.card-meta').textContent`);
  results.cta = await evaluate(`document.querySelector('.card-cta').textContent`);
  files.push(await shot('lib-desktop-after'));

  // resume test
  await evaluate(`localStorage.setItem('fss:progress:v1', JSON.stringify({'the-garden-party':{pct:0.45,y:9000,at:Date.now()}}))`);
  await evaluate(`location.hash = '#/read/the-garden-party'`);
  await waitFor('#storyBody .w');
  await sleep(700);
  results.resumedY = await evaluate(`Math.round(window.scrollY)`);

  // tablet portrait (Android tablet / Firefox)
  await viewport(768, 1024, false);
  await send('Page.navigate', { url: PAGE });
  await waitFor('.card[href]');
  await sleep(400);
  files.push(await shot('lib-tablet', true));
  await evaluate(`document.querySelector('a.card[href]').click()`);
  await waitFor('#storyBody .w');
  await sleep(600);
  files.push(await shot('reader-tablet'));

  // ---- Story 2: IPA + context sentence
  await viewport(390, 844, true);
  await send('Page.navigate', { url: PAGE + '#/read/the-three-day-blow' });
  await waitFor('#storyBody .w');
  await sleep(500);
  results.s2 = {};
  results.s2.title = await evaluate(`document.querySelector('.story-head h1').textContent`);
  results.s2.highlighted = await evaluate(`document.querySelectorAll('#storyBody .w').length`);
  results.s2.firstParagraph = await evaluate(`document.querySelector('#storyBody p').textContent.slice(0,90)`);
  files.push(await shot('s2-reader-mobile-top'));

  // swell: short sentence -> neighbours shown and dimmed
  results.s2.swellClicked = await evaluate(`(() => {
    const w = [...document.querySelectorAll('#storyBody .w')].find(x => x.dataset.k === 'swell');
    if (!w) return null;
    w.scrollIntoView({ block: 'center' });
    w.click();
    return w.textContent;
  })()`);
  await sleep(550);
  results.s2.swellSheet = await evaluate(`({
    word: document.querySelector('#sheetWord').textContent,
    ipa: document.querySelector('#sheetIpa').textContent,
    ipaShown: !document.querySelector('#sheetIpa').hidden && getComputedStyle(document.querySelector('#sheetIpa')).display !== 'none',
    zh: document.querySelector('#sheetZh').textContent,
    ctx: document.querySelector('#sheetCtx').textContent,
    ctxShown: !document.querySelector('#sheetCtxWrap').hidden,
    mark: (document.querySelector('#sheetCtx mark.ctx-mark') || {}).textContent || '',
    dims: document.querySelectorAll('#sheetCtx .ctx-dim').length,
    en: document.querySelector('#sheetEn').textContent
  })`);
  files.push(await shot('s2-sheet-swell-mobile'));
  await evaluate(`document.querySelector('#sheetClose').click()`);
  await sleep(300);

  // short sentence in a multi-sentence paragraph: previous + current + next, neighbours dimmed
  results.s2.soreSheet = await evaluate(`(() => {
    const w = [...document.querySelectorAll('#storyBody .w')].find(x => x.dataset.k === 'sore');
    if (!w) return null;
    w.scrollIntoView({ block: 'center' });
    w.click();
    return {
      word: document.querySelector('#sheetWord').textContent,
      ctx: document.querySelector('#sheetCtx').textContent,
      mark: (document.querySelector('#sheetCtx mark.ctx-mark') || {}).textContent || '',
      dims: [...document.querySelectorAll('#sheetCtx .ctx-dim')].map(x => x.textContent)
    };
  })()`);
  await sleep(500);
  files.push(await shot('s2-sheet-sore-mobile'));
  await evaluate(`document.querySelector('#sheetClose').click()`);
  await sleep(300);

  // long sentence: only the containing sentence, no neighbours
  results.s2.longSheet = await evaluate(`(() => {
    const ws = [...document.querySelectorAll('#storyBody .w')].filter(x => x.dataset.k === 'apricot' && x.textContent === 'apricots');
    const w = ws[1] || ws[0];
    if (!w) return null;
    w.scrollIntoView({ block: 'center' });
    w.click();
    return {
      form: w.textContent,
      word: document.querySelector('#sheetWord').textContent,
      ipa: document.querySelector('#sheetIpa').textContent,
      ctx: document.querySelector('#sheetCtx').textContent,
      mark: (document.querySelector('#sheetCtx mark.ctx-mark') || {}).textContent || '',
      dims: document.querySelectorAll('#sheetCtx .ctx-dim').length
    };
  })()`);
  await sleep(500);
  files.push(await shot('s2-sheet-long-mobile'));
  await evaluate(`document.querySelector('#sheetClose').click()`);
  await sleep(300);

  // phrase lookup with IPA + context
  results.s2.phrase = await evaluate(`(() => {
    const w = [...document.querySelectorAll('#storyBody .w')].find(x => x.dataset.k === 'three-day blow');
    if (!w) return null;
    w.scrollIntoView({ block: 'center' });
    w.click();
    return {
      form: w.textContent,
      word: document.querySelector('#sheetWord').textContent,
      ipa: document.querySelector('#sheetIpa').textContent,
      ctx: document.querySelector('#sheetCtx').textContent,
      mark: (document.querySelector('#sheetCtx mark.ctx-mark') || {}).textContent || '',
      zh: document.querySelector('#sheetZh').textContent
    };
  })()`);
  await sleep(500);
  files.push(await shot('s2-sheet-phrase-mobile'));
  await evaluate(`document.querySelector('#sheetClose').click()`);
  await sleep(300);

  // verse block: context comes from the multi-line verse paragraph
  results.s2.verseSheet = await evaluate(`(() => {
    const w = [...document.querySelectorAll('#storyBody .w')].find(x => x.dataset.k === 'sink');
    if (!w) return null;
    w.scrollIntoView({ block: 'center' });
    w.click();
    return {
      form: w.textContent,
      mark: (document.querySelector('#sheetCtx mark.ctx-mark') || {}).textContent || '',
      ctx: document.querySelector('#sheetCtx').textContent
    };
  })()`);
  await sleep(400);
  await evaluate(`document.querySelector('#sheetClose').click()`);
  await sleep(300);

  // opened from vocabulary list: IPA shown, context hidden
  await evaluate(`document.querySelector('#btnVocab').click()`);
  await sleep(400);
  results.s2.vocab = await evaluate(`(() => {
    const item = [...document.querySelectorAll('.vocab-item')].find(x => x.dataset.k === 'dope');
    if (!item) return null;
    item.click();
    return true;
  })()`);
  await sleep(500);
  results.s2.vocabSheet = await evaluate(`({
    word: document.querySelector('#sheetWord').textContent,
    ipa: document.querySelector('#sheetIpa').textContent,
    ipaShown: !document.querySelector('#sheetIpa').hidden,
    ctxShown: !document.querySelector('#sheetCtxWrap').hidden,
    ctxEmpty: document.querySelector('#sheetCtx').textContent === '',
    zh: document.querySelector('#sheetZh').textContent
  })`);
  files.push(await shot('s2-vocab-sheet-mobile'));
  await evaluate(`document.querySelector('#sheetClose').click()`);
  await sleep(300);
  await evaluate(`localStorage.removeItem('fss:progress:v1')`);

  // story 1 unchanged: no ipa field -> IPA line hidden, no IPA data edited
  await evaluate(`location.hash = '#/read/the-garden-party'`);
  await waitFor('#storyBody .w');
  await sleep(500);
  results.s1Check = await evaluate(`(() => {
    const w = [...document.querySelectorAll('#storyBody .w')].find(x => x.dataset.k === 'marquee');
    if (!w) return null;
    w.click();
    return {
      word: document.querySelector('#sheetWord').textContent,
      ipaShown: !document.querySelector('#sheetIpa').hidden,
      ctx: document.querySelector('#sheetCtx').textContent,
      mark: (document.querySelector('#sheetCtx mark.ctx-mark') || {}).textContent || ''
    };
  })()`);
  await sleep(400);

  // ---- Story 3: The Book of Jonah
  await viewport(390, 844, true);
  await send('Page.navigate', { url: PAGE + '#/read/the-book-of-jonah' });
  await waitFor('#storyBody .w');
  await sleep(500);
  results.s3 = {};
  results.s3.title = await evaluate(`document.querySelector('.story-head h1').textContent`);
  results.s3.byline = await evaluate(`document.querySelector('.byline').textContent`);
  results.s3.highlighted = await evaluate(`document.querySelectorAll('#storyBody .w').length`);
  results.s3.blocks = await evaluate(`document.querySelectorAll('#storyBody p').length`);
  results.s3.firstParagraph = await evaluate(`document.querySelector('#storyBody p').textContent.slice(0,90)`);
  files.push(await shot('s3-reader-mobile-top'));

  results.s3.gourd = await evaluate(`(() => {
    const w = [...document.querySelectorAll('#storyBody .w')].find(x => x.dataset.k === 'gourd');
    if (!w) return null;
    w.scrollIntoView({ block: 'center' });
    w.click();
    return {
      word: document.querySelector('#sheetWord').textContent,
      ipa: document.querySelector('#sheetIpa').textContent,
      ipaShown: !document.querySelector('#sheetIpa').hidden,
      zh: document.querySelector('#sheetZh').textContent,
      ctx: document.querySelector('#sheetCtx').textContent,
      ctxShown: !document.querySelector('#sheetCtxWrap').hidden,
      mark: (document.querySelector('#sheetCtx mark.ctx-mark') || {}).textContent || '',
      en: document.querySelector('#sheetEn').textContent
    };
  })()`);
  await sleep(500);
  files.push(await shot('s3-sheet-gourd-mobile'));
  await evaluate(`document.querySelector('#sheetClose').click()`);
  await sleep(300);

  results.s3.phrase = await evaluate(`(() => {
    const w = [...document.querySelectorAll('#storyBody .w')].find(x => x.dataset.k === 'cast lots');
    if (!w) return null;
    w.scrollIntoView({ block: 'center' });
    w.click();
    return {
      form: w.textContent,
      word: document.querySelector('#sheetWord').textContent,
      ipa: document.querySelector('#sheetIpa').textContent,
      ctx: document.querySelector('#sheetCtx').textContent,
      mark: (document.querySelector('#sheetCtx mark.ctx-mark') || {}).textContent || '',
      dims: [...document.querySelectorAll('#sheetCtx .ctx-dim')].map(x => x.textContent)
    };
  })()`);
  await sleep(500);
  files.push(await shot('s3-sheet-phrase-mobile'));
  await evaluate(`document.querySelector('#sheetClose').click()`);
  await sleep(300);

  // library now shows only the last-read story + a browse button
  await evaluate(`document.querySelector('#btnBack').click()`);
  await waitFor('.card[href]');
  await sleep(400);
  results.libraryCards = await evaluate(`document.querySelectorAll('.card[href]').length`);
  results.libraryLabels = await evaluate(`[...document.querySelectorAll('.card[href]')].map(x => x.getAttribute('aria-label'))`);
  results.libIndexCount = await evaluate(`window.LIBRARY_INDEX.length`);
  results.lastReadLabel = await evaluate(`document.querySelector('#lastReadLabel').textContent`);
  results.featuredTitle = await evaluate(`document.querySelector('.card.featured .card-title').textContent`);
  results.browseHiddenByDefault = await evaluate(`document.querySelector('#libBrowse').hidden`);
  results.browseRowsBefore = await evaluate(`document.querySelectorAll('.story-row').length`);
  results.meterInitial = await evaluate(`({ text: document.querySelector('#readMeterText').textContent, pct: document.querySelector('#readMeterPct').textContent, left: document.querySelector('#readMeterLeft').textContent })`);
  results.autoReadStored = await evaluate(`localStorage.getItem('fss:read:v1')`);
  results.featureReadOn = await evaluate(`document.querySelector('#btnFeatureRead').getAttribute('aria-pressed')`);
  files.push(await shot('lib-last-mobile', true));

  // open browse list: compact rows for all 101 stories, read ones sorted to the end
  await evaluate(`document.querySelector('#btnBrowse').click()`);
  await sleep(350);
  results.browseHiddenAfter = await evaluate(`document.querySelector('#libBrowse').hidden`);
  results.browseRows = await evaluate(`document.querySelectorAll('.story-row').length`);
  results.browseCountText = await evaluate(`document.querySelector('#libCount').textContent`);
  results.browseLabel = await evaluate(`document.querySelector('#browseLabel').textContent`);
  results.rowOrder = await evaluate(`(() => { const rows = [...document.querySelectorAll('.story-row')]; return { first: rows[0].querySelector('.row-title').textContent, last: rows[rows.length - 1].querySelector('.row-title').textContent, lastRead: rows[rows.length - 1].classList.contains('is-read'), lastChecked: rows[rows.length - 1].querySelector('.row-check').getAttribute('aria-pressed') }; })()`);
  files.push(await shot('lib-browse-mobile', true));

  // search filters the compact list
  await evaluate(`(() => { const i = document.querySelector('#libSearch'); i.value = 'lottery'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(200);
  results.searchRows = await evaluate(`[...document.querySelectorAll('.story-row')].map(x => x.querySelector('.row-title').textContent)`);
  results.searchCount = await evaluate(`document.querySelector('#libCount').textContent`);
  await evaluate(`document.querySelector('.story-row .row-link').click()`);
  await waitFor('#storyBody .w');
  await sleep(500);
  results.newStory = {};
  results.newStory.title = await evaluate(`document.querySelector('.story-head h1').textContent`);
  results.newStory.highlighted = await evaluate(`document.querySelectorAll('#storyBody .w').length`);
  results.newStory.sheet = await evaluate(`(() => {
    const w = document.querySelector('#storyBody .w');
    w.scrollIntoView({ block: 'center' });
    w.click();
    return {
      word: document.querySelector('#sheetWord').textContent,
      zh: document.querySelector('#sheetZh').textContent,
      en: document.querySelector('#sheetEn').textContent,
      ex: document.querySelector('#sheetEx').textContent,
      ctx: document.querySelector('#sheetCtx').textContent,
      ipaShown: !document.querySelector('#sheetIpa').hidden
    };
  })()`);
  await sleep(400);
  files.push(await shot('new-story-sheet-mobile'));
  await evaluate(`document.querySelector('#sheetClose').click()`);
  await sleep(250);

  // back to library: featured story becomes the last one read
  await evaluate(`document.querySelector('#btnBack').click()`);
  await waitFor('.card[href]');
  await sleep(350);
  results.lastReadFeatured = await evaluate(`document.querySelector('.card.featured .card-title').textContent`);
  results.lastReadNote = await evaluate(`document.querySelector('#lastReadLabel').textContent`);

  // mark the featured story as read from the library
  await evaluate(`document.querySelector('#btnFeatureRead').click()`);
  await sleep(250);
  results.markedRead = await evaluate(`({ pressed: document.querySelector('#btnFeatureRead').getAttribute('aria-pressed'), label: document.querySelector('#btnFeatureRead').textContent.trim(), kicker: document.querySelector('#lastReadLabel').textContent, cardMeta: document.querySelector('.card.featured .card-meta').textContent, cta: document.querySelector('.card.featured .card-cta').textContent, stored: localStorage.getItem('fss:read:v1'), meter: document.querySelector('#readMeterText').textContent, pct: document.querySelector('#readMeterPct').textContent, left: document.querySelector('#readMeterLeft').textContent })`);
  files.push(await shot('lib-read-marked-mobile', true));

  // persistence after reload: marked book stays read and sorted to end
  await send('Page.navigate', { url: PAGE });
  await waitFor('.card[href]');
  await sleep(350);
  results.afterReload = await evaluate(`({ meter: document.querySelector('#readMeterText').textContent, pct: document.querySelector('#readMeterPct').textContent, left: document.querySelector('#readMeterLeft').textContent })`);
  await evaluate(`document.querySelector('#btnBrowse').click()`);
  await sleep(250);
  await evaluate(`document.querySelector('#libSearch').value = 'lottery'; document.querySelector('#libSearch').dispatchEvent(new Event('input', { bubbles: true }));`);
  await sleep(200);
  results.lotteryRowAfterReload = await evaluate(`(() => { const row = document.querySelector('.story-row'); return { read: row.classList.contains('is-read'), checked: row.querySelector('.row-check').getAttribute('aria-pressed'), status: (row.querySelector('.row-status') || {}).textContent || '' }; })()`);
  // uncheck -> unread again and meter updates
  await evaluate(`document.querySelector('.row-check').click()`);
  await sleep(250);
  results.unmarkedRead = await evaluate(`({ meter: document.querySelector('#readMeterText').textContent, pct: document.querySelector('#readMeterPct').textContent, stored: localStorage.getItem('fss:read:v1'), checked: document.querySelector('.row-check').getAttribute('aria-pressed') })`);

  // The Index (shortest story) loads too
  await evaluate(`location.hash = '#/read/the-index'`);
  await waitFor('#storyBody .w');
  await sleep(450);
  results.indexStory = await evaluate(`({ title: document.querySelector('.story-head h1').textContent, paragraphs: document.querySelectorAll('#storyBody p').length, highlighted: document.querySelectorAll('#storyBody .w').length })`);
  await evaluate(`document.querySelector('#btnBack').click()`);
  await waitFor('.card[href]');
  await sleep(300);

  // desktop library after story 3 is read: compact list open
  await viewport(1280, 900, false);
  await evaluate(`document.querySelector('#btnBrowse').click()`);
  await sleep(350);
  files.push(await shot('lib-browse-desktop'));

  results.errors = consoleErrors;
  results.files = files;
  console.log(JSON.stringify(results, null, 1));
} catch (e) {
  console.log(JSON.stringify({ fatal: String(e), errors: consoleErrors }, null, 1));
} finally {
  try { ws && ws.close(); } catch {}
  try { chrome.kill(); } catch {}
}
