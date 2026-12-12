// Maakt het pakket voor de winkel: controleert manifest, vertalingen en iconen en zipt de extensie naar
// release/liniaalmetingen-<versie>.zip, met het manifest in de root. Draaien: node scripts/package.mjs
// Geen afhankelijkheden: de zip wordt met node:zlib geschreven, met vaste volgorde en tijdstempels (dezelfde schrijver als in hue-lights-plugin).
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { EXTENSION_FILES, ROOT } from './edge-harness.mjs';

const LANGUAGES = ['en', 'nl'];
const MAX_NAME = 45;
const MAX_DESCRIPTION = 132;

// Geeft alle bestanden van een bestand of map, gesorteerd, met `/` als scheiding.
function files(name) {

  if (!statSync(path.join(ROOT, name)).isDirectory()) {
    return [name];
  }

  return readdirSync(path.join(ROOT, name)).sort().flatMap((entry) => files(`${name}/${entry}`));
}

const readText = (name) => readFileSync(path.join(ROOT, name), 'utf8');

function pngSize(name) {

  const data = readFileSync(path.join(ROOT, name));

  return `${data.readUInt32BE(16)}x${data.readUInt32BE(20)}`;
}

// Geeft alle problemen die de winkel of de gebruiker zou merken.
function check(manifest, names) {

  const problems = [];
  const messages = Object.fromEntries(LANGUAGES.map((language) => [language, JSON.parse(readText(`_locales/${language}/messages.json`))]));
  const keys = Object.keys(messages.en);
  const used = [...readText('sidepanel.js').matchAll(/\bt\('(\w+)'/g), ...readText('sidepanel.html').matchAll(/data-i18n="(\w+)"/g), ...readText('manifest.json').matchAll(/__MSG_(\w+)__/g)];

  for (const [, key] of used) {
    if (!keys.includes(key)) {
      problems.push(`tekst ontbreekt: ${key}`);
    }
  }

  for (const language of LANGUAGES) {
    const missing = keys.filter((key) => !messages[language][key]?.message);

    if (missing.length > 0 || Object.keys(messages[language]).length !== keys.length) {
      problems.push(`de vertaling ${language} heeft andere sleutels dan en: ${missing.join(', ')}`);
    }

    if ((messages[language].appName?.message.length ?? 0) > MAX_NAME) {
      problems.push(`naam (${language}) is langer dan ${MAX_NAME} tekens`);
    }

    if ((messages[language].appDescription?.message.length ?? 0) > MAX_DESCRIPTION) {
      problems.push(`omschrijving (${language}) is langer dan ${MAX_DESCRIPTION} tekens`);
    }
  }

  for (const size of [16, 32, 48, 128]) {
    if (pngSize(`icons/icon${size}.png`) !== `${size}x${size}`) {
      problems.push(`icons/icon${size}.png heeft niet de maat ${size}x${size}`);
    }
  }

  if (!/^\d+(\.\d+){0,3}$/.test(manifest.version)) {
    problems.push(`versie ${manifest.version} is geen geldige extensieversie`);
  }

  // Toegang tot websites hoort pas bij gebruik gevraagd te worden.
  if (manifest.host_permissions) {
    problems.push('manifest.json heeft host_permissions; dat hoort optional_host_permissions te zijn');
  }

  // Winkels weigeren code die van internet komt.
  for (const name of names.filter((entry) => /\.(html|js)$/.test(entry))) {
    if (/<(script|link)[^>]+(src|href)=["']?(https?:)?\/\/|importScripts\s*\(|\beval\s*\(/i.test(readText(name))) {
      problems.push(`${name} laadt code van internet of gebruikt eval`);
    }
  }

  return problems;
}

function zip(names) {

  const DOS_DATE = (1 << 5) | 1;
  const parts = [];
  const central = [];
  let offset = 0;

  for (const name of names) {
    const data = readFileSync(path.join(ROOT, name));
    const packed = deflateRawSync(data, { level: 9 });
    const nameBytes = Buffer.from(name, 'utf8');
    const sum = crc32(data);
    const local = Buffer.alloc(30);
    const entry = Buffer.alloc(46);

    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(sum, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    parts.push(local, nameBytes, packed);

    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt16LE(DOS_DATE, 14);
    entry.writeUInt32LE(sum, 16);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBytes);

    offset += local.length + nameBytes.length + packed.length;
  }

  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);

  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...parts, directory, end]);
}

const manifest = JSON.parse(readText('manifest.json'));
const names = EXTENSION_FILES.flatMap(files);
const problems = check(manifest, names);

if (problems.length > 0) {
  console.error(`Het pakket klopt niet:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}

const target = path.join(ROOT, 'release', `liniaalmetingen-${manifest.version}.zip`);

mkdirSync(path.dirname(target), { recursive: true });
writeFileSync(target, zip(names));
console.log(`release/liniaalmetingen-${manifest.version}.zip: ${names.length} bestanden, ${Math.round(statSync(target).size / 1024)} KB`);

for (const name of names) {
  console.log(`  ${name}`);
}
