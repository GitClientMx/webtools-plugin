// End-to-end test: laadt de extensie in een aparte headless Edge en bedient het zijpaneel en een testpagina via het DevTools-protocol.
// Draaien: node scripts/test-e2e.mjs   (Node 22 of nieuwer; een ander pad naar Edge geef je met EDGE_PATH)
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { evaluate, ROOT, sleep, startEdge } from './edge-harness.mjs';

const LANGUAGE = process.env.LANGUAGE_UNDER_TEST ?? 'nl';
const MESSAGES = JSON.parse(readFileSync(path.join(ROOT, '_locales', LANGUAGE, 'messages.json'), 'utf8'));
const PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>test</title></head>
<body style="margin:0;min-height:3000px">
<div id="box" class="card big" style="position:absolute;left:300px;top:200px;width:200px;height:100px;margin:10px;padding:5px 15px">inhoud</div>
</body></html>`;

const results = [];

function check(name, actual, expected) {

  const ok = JSON.stringify(actual) === JSON.stringify(expected);

  results.push(ok);
  console.log(`${ok ? 'OK  ' : 'FOUT'} ${name}${ok ? '' : ` -> ${JSON.stringify(actual)}, verwacht ${JSON.stringify(expected)}`}`);
}

let edge;

async function run() {

  edge = await startEdge(LANGUAGE, PAGE);

  const { worker: workerClient, page, panel, manifest, activate } = edge;
  const PAGE_URL = edge.pageUrl;

  const tabId = await evaluate(workerClient, `(async () => (await chrome.tabs.query({ url: '${PAGE_URL}*' }))[0].id)()`);
  const inPage = (func, args = []) => evaluate(workerClient, `(async () => (await chrome.scripting.executeScript({ target: { tabId: ${tabId} }, func: ${func}, args: ${JSON.stringify(args)} }))[0].result)()`);
  const text = (id) => evaluate(panel, `document.getElementById('${id}').textContent.trim()`);
  const chips = (id) => evaluate(panel, `[...document.querySelectorAll('#${id} .chip')].map((chip) => chip.textContent)`);
  const hidden = (id) => evaluate(panel, `getComputedStyle(document.getElementById('${id}')).display === 'none'`);
  const pressed = () => evaluate(panel, `['toggle', 'measure', 'element'].map((id) => document.getElementById(id).getAttribute('aria-pressed')).join()`);

  const click = async (id) => {
    await activate();
    await evaluate(panel, `document.getElementById('${id}').click()`);
    await sleep(700);
  };

  const key = async (value) => {
    await activate();
    await evaluate(panel, `document.dispatchEvent(new KeyboardEvent('keydown', { key: '${value}', bubbles: true }))`);
    await sleep(600);
  };

  const mouse = async (type, x, y, modifiers = 0) => {
    await page.send('Input.dispatchMouseEvent', { type, x, y, modifiers, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
    await sleep(120);
  };

  const move = async (x, y) => {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await sleep(150);
  };

  const drag = async (from, to, modifiers = 0) => {
    await move(...from);
    await mouse('mousePressed', ...from);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: to[0], y: to[1], modifiers, button: 'left', buttons: 1 });
    await sleep(150);
    await mouse('mouseReleased', ...to, modifiers);
    await sleep(500);
  };

  const scroll = async (y) => {
    await inPage('(y) => { window.scrollTo(0, y); return true; }', [y]);
    await sleep(500);
  };

  const measured = async () => [await text('from'), await text('to'), await text('width'), await text('height')];

  // Linialen en meldingen
  check('versie', await text('version'), MESSAGES.version.message.replace('$1', manifest.version));
  await key('h');
  check('H zonder linialen', await text('status'), MESSAGES.noRulers.message);
  await click('toggle');
  check('linialen aan', await pressed(), 'true,false,false');

  // Hulplijnen met toetsen
  await move(600, 400);
  await key('h');
  await key('v');
  await move(200, 150);
  await key('h');
  check('posities in het paneel', [await chips('horizontal'), await chips('vertical')], [['150 px', '400 px'], ['600 px']]);
  check('afstand tussen de lijnen', await evaluate(panel, `document.querySelector('#horizontal .gaps').textContent`), MESSAGES.gaps.message.replace('$1', '250 px'));

  // Slepen
  await drag([800, 400], [800, 450]);
  check('hulplijn verslepen', await chips('horizontal'), ['150 px', '450 px']);
  await drag([800, 10], [800, 300]);
  check('nieuwe hulplijn vanaf de liniaal', await chips('horizontal'), ['150 px', '300 px', '450 px']);
  await drag([800, 300], [800, 8]);
  check('terug op de liniaal haalt de lijn weg', await chips('horizontal'), ['150 px', '450 px']);
  await drag([10, 500], [900, 500]);
  check('verticale lijn vanaf de linker liniaal', await chips('vertical'), ['600 px', '900 px']);

  // Bewaren
  await click('toggle');
  check('linialen uit', [await pressed(), await hidden('guideList')], ['false,false,false', true]);
  await page.send('Page.reload');
  await sleep(1200);
  await click('toggle');
  check('hulplijnen terug na herladen', [await chips('horizontal'), await chips('vertical')], [['150 px', '450 px'], ['600 px', '900 px']]);
  await key('c');
  await click('toggle');
  await click('toggle');
  check('na C blijven ze weg', await hidden('guideList'), true);

  // Gebied meten en Shift
  await click('measure');
  await scroll(100);
  await drag([120, 200], [400, 350]);
  check('begin, eind, breedte en hoogte', await measured(), ['X 120 · Y 300', 'X 400 · Y 450', '280', '150']);
  await drag([100, 100], [400, 130], 8);
  check('Shift: rechte lijn', await measured(), ['X 100 · Y 200', 'X 400 · Y 200', '300', '0']);
  await drag([100, 100], [300, 260], 8);
  check('Shift: vierkant', await measured(), ['X 100 · Y 200', 'X 300 · Y 400', '200', '200']);
  await click('followLabel');
  check('vinkje uit: posities op het scherm', (await measured())[0], 'X 100 · Y 100');
  await click('followLabel');
  await scroll(0);

  // Element meten
  await click('element');
  check('element meten aan, gebied uit', await pressed(), 'true,false,true');
  await move(350, 250);
  await sleep(400);
  check('element onder de muis', [await text('elementName'), await text('elementSize'), await text('elementMargin'), await text('elementPadding')], ['div#box.card.big', '230 × 110 px', '10 10 10 10', '5 15 5 15']);
  check('kaart Element zichtbaar', await hidden('elementCard'), false);
  await mouse('mousePressed', 350, 250);
  await mouse('mouseReleased', 350, 250);
  await move(900, 600);
  await sleep(300);
  check('klik zet het element vast', await text('elementName'), 'div#box.card.big');
  await activate();
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(700);
  check('Esc zet element meten uit', await pressed(), 'true,false,false');

  // Kopiëren (het klembord zelf vervangen we, zodat de test niet aan het echte klembord komt)
  await evaluate(panel, 'navigator.clipboard.writeText = async (value) => { window.copied = value; }');
  await click('copyElement');
  check('element kopiëren', await evaluate(panel, 'window.copied'), '230 × 110 px');
  await click('copySize');
  check('meting kopiëren', await evaluate(panel, 'window.copied'), '200 × 200');

  // Een oud script in de pagina (extensie herladen zonder de pagina te herladen)
  await click('toggle');
  await inPage('() => { window.__webtoolsRulers = { remove() { delete window.__webtoolsRulers; } }; return true; }');
  await key('h');
  check('oud script wordt gemeld', await text('status'), MESSAGES.stale.message);
  await click('toggle');
  check('en bijgewerkt', await text('status'), MESSAGES.rulersUpdated.message.replace('$1', manifest.version));

  if (process.env.SCREENSHOT) {
    await click('measure');
    await drag([120, 300], [520, 520]);
    await move(600, 400);
    await key('h');
    await move(700, 500);
    await key('h');
    await click('element');
    await move(350, 250);
    await panel.send('Emulation.setDeviceMetricsOverride', { width: 380, height: 1150, deviceScaleFactor: 1, mobile: false });
    await panel.send('Page.bringToFront');
    await sleep(500);
    await evaluate(panel, `(async () => { const [tab] = await chrome.tabs.query({ url: '${PAGE_URL}*' }); activeTab = async () => tab; await refreshState(); })()`);
    // Het wisselen van tabblad hierboven verbergt de kaart Element; voor de afbeelding tonen we die weer.
    await evaluate(panel, `document.getElementById('elementCard').hidden = false`);
    await sleep(500);

    for (const [client, name] of [[panel, 'panel.png'], [page, 'page.png']]) {
      await client.send('Page.bringToFront');
      await sleep(300);
      const shot = await client.send('Page.captureScreenshot', { format: 'png' });

      writeFileSync(path.join(process.env.SCREENSHOT, name), Buffer.from(shot.result.data, 'base64'));
    }
  }

  page.close();
  panel.close();
  workerClient.close();
}

try {
  await run();
} catch (error) {
  results.push(false);
  console.log('FOUT:', error);
} finally {
  await edge?.stop();
}

const passed = results.every(Boolean);

console.log(`${results.filter(Boolean).length} van ${results.length} controles geslaagd`);
process.exit(passed ? 0 : 1);
