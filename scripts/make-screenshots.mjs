// Maakt de schermafbeeldingen voor de winkel (1280 × 800, Engels en Nederlands) in store/screenshots/.
// De echte extensie draait in een headless Edge op een verzonnen webpagina; de pagina en het zijpaneel worden naast elkaar gezet.
// Draaien: node scripts/make-screenshots.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { evaluate, ROOT, sleep, startEdge } from './edge-harness.mjs';

const OUT = path.join(ROOT, 'store', 'screenshots');
const PANEL_WIDTH = 380;
const PAGE_WIDTH = 1280 - PANEL_WIDTH;
const HEIGHT = 800;

const TEXT = {
  en: { brand: 'Fern & Field', menu: ['Plants', 'Care guides', 'Workshops'], title: 'Grow something green', intro: 'Easy house plants for every room, with a care card in every box.', button: 'Shop plants', cards: ['Monstera', 'Snake plant', 'Calathea'], names: ['01-measure-en', '02-element-en', '03-guides-en'] },
  nl: { brand: 'Varen & Veld', menu: ['Planten', 'Verzorging', 'Workshops'], title: 'Laat iets groens groeien', intro: 'Makkelijke kamerplanten voor elke ruimte, met een verzorgingskaart in elke doos.', button: 'Bekijk planten', cards: ['Gatenplant', 'Vrouwentong', 'Pauwenplant'], names: ['01-meten-nl', '02-element-nl', '03-hulplijnen-nl'] },
};

const demoPage = (text) => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${text.brand}</title><style>
body { margin: 0; padding: 24px 0 0 24px; font-family: 'Segoe UI', system-ui, sans-serif; color: #1f2a22; background: #fbfaf6; }
nav { display: flex; gap: 32px; padding: 24px 56px; align-items: center; } nav b { font-size: 22px; margin-right: auto; color: #24603f; }
.hero { margin: 8px 56px; padding: 40px 48px; border-radius: 20px; background: #dcead9; } h1 { margin: 0 0 8px; font-size: 40px; } p { margin: 0 0 24px; font-size: 17px; }
button { padding: 12px 28px; border: 0; border-radius: 999px; background: #24603f; color: #fff; font: 600 16px 'Segoe UI', sans-serif; }
.cards { display: flex; gap: 24px; margin: 32px 56px; } .card { flex: 1; height: 220px; border-radius: 16px; background: #fff; border: 1px solid #e3e1d8; padding: 16px; box-sizing: border-box; display: flex; align-items: flex-end; font-weight: 600; }
</style></head><body><nav><b>${text.brand}</b>${text.menu.map((item) => `<span>${item}</span>`).join('')}</nav>
<div class="hero"><h1>${text.title}</h1><p>${text.intro}</p><button id="cta">${text.button}</button></div>
<div class="cards">${text.cards.map((name) => `<div class="card">${name}</div>`).join('')}</div></body></html>`;

async function capture(client) {

  await client.send('Page.bringToFront');
  await sleep(400);

  return (await client.send('Page.captureScreenshot', { format: 'png' })).result.data;
}

async function makeSet(language) {

  const text = TEXT[language];
  const edge = await startEdge(language, demoPage(text));

  try {
    const { page, panel, activate, pageUrl } = edge;

    await page.send('Emulation.setDeviceMetricsOverride', { width: PAGE_WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
    await panel.send('Emulation.setDeviceMetricsOverride', { width: PANEL_WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });

    await panel.send('Emulation.setScrollbarsHidden', { hidden: true });

    const click = async (id) => {
      await activate();
      await evaluate(panel, `document.getElementById('${id}').click()`);
      await sleep(700);
    };

    const mouse = async (type, x, y) => {
      await page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
      await sleep(150);
    };

    const drag = async (from, to) => {
      await mouse('mouseMoved', ...from);
      await mouse('mousePressed', ...from);
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: to[0], y: to[1], button: 'left', buttons: 1 });
      await sleep(150);
      await mouse('mouseReleased', ...to);
      await sleep(500);
    };

    const rectOf = async (selector) => evaluate(page, `(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; })()`);

    // Zet de pagina en het paneel als één venster naast elkaar in een leeg tabblad en fotografeert dat.
    const shoot = async (name) => {
      const pageShot = await capture(page);

      await panel.send('Page.bringToFront');
      await evaluate(panel, `(async () => { const [tab] = await chrome.tabs.query({ url: '${pageUrl}*' }); activeTab = async () => tab; await refreshState(); })()`);
      await sleep(400);

      const panelShot = await capture(panel);
      const compose = `(async () => {
        const load = (data) => new Promise((resolve) => { const image = new Image(); image.onload = () => resolve(image); image.src = 'data:image/png;base64,' + data; });
        const canvas = document.createElement('canvas');
        canvas.width = 1280; canvas.height = ${HEIGHT};
        const context = canvas.getContext('2d');
        context.drawImage(await load('${pageShot}'), 0, 0);
        context.drawImage(await load('${panelShot}'), ${PAGE_WIDTH}, 0);
        context.fillStyle = '#c5cae8';
        context.fillRect(${PAGE_WIDTH}, 0, 1, ${HEIGHT});
        return canvas.toDataURL('image/png').split(',')[1];
      })()`;

      writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(await evaluate(panel, compose), 'base64'));
      console.log(`store/screenshots/${name}.png`);
    };

    await click('toggle');

    const hero = await rectOf('.hero');

    await click('measure');
    await drag([hero.x, hero.y], [hero.x + hero.width, hero.y + hero.height]);
    await shoot(text.names[0]);

    await click('element');

    const button = await rectOf('#cta');

    await activate();
    await mouse('mouseMoved', button.x + 20, button.y + 20);
    await mouse('mousePressed', button.x + 20, button.y + 20);
    await mouse('mouseReleased', button.x + 20, button.y + 20);
    await sleep(600);
    await shoot(text.names[1]);

    await click('element');

    const card = await rectOf('.card');

    await activate();
    await drag([600, 10], [600, Math.round(card.y)]);
    await drag([600, 10], [600, Math.round(card.y + card.height)]);
    await drag([10, 300], [Math.round(hero.x), 300]);
    await drag([10, 300], [Math.round(hero.x + hero.width), 300]);
    await activate();
    await mouse('mouseMoved', 600, 700);
    // Zoals na het opnieuw openen van het paneel: zonder de kaart van het eerder gemeten element.
    await evaluate(panel, `document.getElementById('elementCard').hidden = true`);
    await shoot(text.names[2]);
  } finally {
    await edge.stop();
  }
}

mkdirSync(OUT, { recursive: true });

for (const language of Object.keys(TEXT)) {
  await makeSet(language);
}
