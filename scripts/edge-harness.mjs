// Gedeeld door de test en de schermafbeeldingen: laadt een kopie van de extensie in een aparte headless Edge, met een eigen testpagina,
// en geeft toegang tot de pagina en het zijpaneel via het DevTools-protocol. Een ander pad naar Edge geef je met EDGE_PATH.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** De bestanden en mappen die samen de extensie zijn; het inpakscript gebruikt dezelfde lijst. */
export const EXTENSION_FILES = ['manifest.json', 'background.js', 'ruler.js', 'sidepanel.html', 'sidepanel.js', 'icons', '_locales'];

const EDGE = process.env.EDGE_PATH ?? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9335;
const PAGE_PORT = 8768;

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const json = async (url, init) => (await fetch(url, init)).json();

async function connect(url) {

  const socket = new WebSocket(url);

  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });

  let id = 0;
  const pending = new Map();

  socket.onmessage = (message) => {
    const data = JSON.parse(message.data);

    pending.get(data.id)?.(data);
    pending.delete(data.id);
  };

  const send = (method, params = {}) => new Promise((resolve) => {
    id += 1;
    pending.set(id, resolve);
    socket.send(JSON.stringify({ id, method, params }));
  });

  return { send, close: () => socket.close() };
}

export async function evaluate(client, expression) {

  const reply = await client.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });

  return reply.result?.exceptionDetails ? { error: reply.result.exceptionDetails.exception?.description } : reply.result?.result?.value;
}

async function findWorker(name) {

  for (let attempt = 0; attempt < 40; attempt++) {
    await sleep(500);

    try {
      for (const found of (await json(`http://127.0.0.1:${PORT}/json/list`)).filter((entry) => entry.type === 'service_worker')) {
        const client = await connect(found.webSocketDebuggerUrl);

        if ((await evaluate(client, 'chrome.runtime.getManifest().name')) === name) {
          return { client, url: found.url };
        }

        client.close();
      }
    } catch {
      // Edge is nog niet klaar.
    }
  }

  throw new Error('De extensie is niet geladen.');
}

/** Start Edge in de gegeven taal met de extensie en een testpagina; `stop()` ruimt alles weer op. */
export async function startEdge(language, html) {

  const work = mkdtempSync(path.join(tmpdir(), 'liniaal-test-'));
  const extension = path.join(work, 'extension');
  const profile = path.join(work, 'profile');

  mkdirSync(extension);
  mkdirSync(profile);

  for (const name of EXTENSION_FILES) {
    cpSync(path.join(ROOT, name), path.join(extension, name), { recursive: true });
  }

  // In headless Edge kan niemand de vraag om toegang beantwoorden, dus de testkopie krijgt die toegang vooraf.
  const manifest = JSON.parse(readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  writeFileSync(path.join(extension, 'manifest.json'), JSON.stringify({ ...manifest, host_permissions: manifest.optional_host_permissions }));

  const name = JSON.parse(readFileSync(path.join(ROOT, '_locales', language, 'messages.json'), 'utf8')).appName.message;
  const pageUrl = `http://127.0.0.1:${PAGE_PORT}/`;
  const server = http.createServer((request, response) => {
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.end(html);
  }).listen(PAGE_PORT, '127.0.0.1');
  const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, `--load-extension=${extension}`,
    `--disable-extensions-except=${extension}`, '--disable-features=DisableLoadExtensionCommandLineSwitch', '--no-first-run',
    '--no-default-browser-check', `--lang=${language}`, '--window-size=1280,900', 'about:blank'], { stdio: 'ignore' });

  // Stopt alleen de Edge die hier gestart is, met zijn onderliggende processen.
  const stop = async () => {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(edge.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      edge.kill();
    }

    server.close();
    await sleep(1000);

    try {
      rmSync(work, { recursive: true, force: true });
    } catch {
      // Edge houdt soms nog een bestand vast; de map staat in de tijdelijke map van het systeem.
    }
  };

  try {
    const worker = await findWorker(name);
    const extensionId = new URL(worker.url).host;
    const pageInfo = await json(`http://127.0.0.1:${PORT}/json/new?${pageUrl}`, { method: 'PUT' });
    const panelInfo = await json(`http://127.0.0.1:${PORT}/json/new?chrome-extension://${extensionId}/sidepanel.html`, { method: 'PUT' });

    await sleep(6000);

    // Edge kan zelf een tabblad openen dat de focus afpakt; dat sluiten we.
    for (const entry of await json(`http://127.0.0.1:${PORT}/json/list`)) {
      if (entry.type === 'page' && entry.url.startsWith('https://')) {
        await fetch(`http://127.0.0.1:${PORT}/json/close/${entry.id}`);
      }
    }

    const activate = async () => {
      await fetch(`http://127.0.0.1:${PORT}/json/activate/${pageInfo.id}`);
      await sleep(200);
    };

    await activate();

    const page = await connect(pageInfo.webSocketDebuggerUrl);
    const panel = await connect(panelInfo.webSocketDebuggerUrl);

    return { worker: worker.client, page, panel, pageUrl, manifest, activate, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
