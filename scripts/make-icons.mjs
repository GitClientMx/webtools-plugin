/*
 * Tekent het icoon (blauwe lynx met een venster met zijpaneel) en schrijft icons/icon{16,32,48,128}.png.
 *
 *   node scripts/make-icons.mjs
 *
 * Geen afhankelijkheden: de vormen worden met supersampling gerasterd en met node:zlib als PNG opgeslagen.
 * Dezelfde aanpak als in het project summarize, maar met een andere katachtige: een lynx, herkenbaar aan de
 * zwarte penseeltjes op de oren en de bakkebaarden.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

const OUTLINE = [22, 32, 96];
const FUR = [70, 112, 232];
const FUR_LIGHT = [150, 182, 250];
const MUZZLE = [226, 236, 255];
const TUFT = [14, 20, 56];
const EYE = [255, 205, 56];
const PUPIL = [14, 20, 56];
const NOSE = [240, 150, 170];
const WINDOW = [255, 255, 255];
const PANEL = [70, 112, 232];

/** Tekent het icoon met vormen in eenheidscoördinaten (0–1) en zet het om naar PNG. */
class IconMaker {
  /** De groottes die geschreven worden. */
  static SIZES = [16, 32, 48, 128];

  /** Aantal deelpunten per richting per pixel, voor gladde randen. */
  static SAMPLES = 4;

  /**
   * Geeft een test of een punt in een ellips ligt.
   *
   * @param {number} cx Middelpunt x.
   * @param {number} cy Middelpunt y.
   * @param {number} rx Straal in x.
   * @param {number} ry Straal in y.
   * @returns {(x: number, y: number) => boolean} De test.
   */
  static ellipse(cx, cy, rx, ry) {

    return (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  }

  /**
   * Geeft een test of een punt in een driehoek ligt.
   *
   * @param {number[]} a Eerste hoek.
   * @param {number[]} b Tweede hoek.
   * @param {number[]} c Derde hoek.
   * @returns {(x: number, y: number) => boolean} De test.
   */
  static triangle(a, b, c) {

    const side = (p, q, x, y) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);

    return (x, y) => {
      const d1 = side(a, b, x, y);
      const d2 = side(b, c, x, y);
      const d3 = side(c, a, x, y);

      return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
    };
  }

  /**
   * Geeft een test of een punt op een lijnstuk met dikte en ronde uiteinden ligt, voor de penseeltjes en pupillen.
   *
   * @param {number[]} a Begin.
   * @param {number[]} b Eind.
   * @param {number} width Dikte.
   * @returns {(x: number, y: number) => boolean} De test.
   */
  static segment(a, b, width) {

    return (x, y) => {
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));

      return Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy)) <= width / 2;
    };
  }

  /**
   * Geeft een test of een punt in een rechthoek met afgeronde hoeken ligt.
   *
   * @param {number} x0 Linkerkant.
   * @param {number} y0 Bovenkant.
   * @param {number} x1 Rechterkant.
   * @param {number} y1 Onderkant.
   * @param {number} r Straal van de hoeken.
   * @returns {(x: number, y: number) => boolean} De test.
   */
  static roundedRect(x0, y0, x1, y1, r) {

    return (x, y) => {
      // Afstand tot de binnenrechthoek die r kleiner is; binnen r daarvan ligt het punt in de afgeronde vorm.
      const dx = Math.max(x0 + r - x, 0, x - (x1 - r));
      const dy = Math.max(y0 + r - y, 0, y - (y1 - r));

      return dx * dx + dy * dy <= r * r;
    };
  }

  /**
   * Spiegelt een punt in de verticale middenlijn.
   *
   * @param {number[]} p Het punt.
   * @returns {number[]} Het gespiegelde punt.
   */
  static mirror(p) {

    return [1 - p[0], p[1]];
  }

  /**
   * Geeft alle vormen van onder naar boven.
   *
   * @returns {{ color: number[]; contains: (x: number, y: number) => boolean; minSize?: number }[]} De vormen; `minSize` is de kleinste grootte waarop ze getekend worden.
   */
  static shapes() {

    const { ellipse, triangle, segment, roundedRect, mirror } = IconMaker;
    const ear = [[0.1, 0.1], [0.1, 0.52], [0.44, 0.3]];
    const earInner = [[0.13, 0.17], [0.13, 0.47], [0.38, 0.31]];
    const ruff = [[0.03, 0.5], [0.17, 0.92], [0.42, 0.8]];
    const ruffInner = [[0.07, 0.56], [0.19, 0.86], [0.38, 0.78]];

    return [
      // Oren met donkere rand, en de zwarte penseeltjes die een lynx herkenbaar maken
      { color: OUTLINE, contains: triangle(...ear) },
      { color: OUTLINE, contains: triangle(...ear.map(mirror)) },
      { color: FUR, contains: triangle(...earInner) },
      { color: FUR, contains: triangle(...earInner.map(mirror)) },
      { color: TUFT, contains: segment([0.1, 0.12], [0.05, 0.0], 0.07) },
      { color: TUFT, contains: segment(mirror([0.1, 0.12]), mirror([0.05, 0.0]), 0.07) },
      // Bakkebaarden onder de kop
      { color: OUTLINE, contains: triangle(...ruff) },
      { color: OUTLINE, contains: triangle(...ruff.map(mirror)) },
      { color: FUR_LIGHT, contains: triangle(...ruffInner) },
      { color: FUR_LIGHT, contains: triangle(...ruffInner.map(mirror)) },
      // Kop met rand
      { color: OUTLINE, contains: ellipse(0.5, 0.58, 0.41, 0.35) },
      { color: FUR, contains: ellipse(0.5, 0.58, 0.385, 0.325) },
      // Gele ogen met een smalle pupil, lichte snuit en neus
      { color: EYE, contains: ellipse(0.35, 0.52, 0.075, 0.06) },
      { color: EYE, contains: ellipse(0.65, 0.52, 0.075, 0.06) },
      { color: PUPIL, minSize: 32, contains: ellipse(0.35, 0.52, 0.018, 0.055) },
      { color: PUPIL, minSize: 32, contains: ellipse(0.65, 0.52, 0.018, 0.055) },
      { color: MUZZLE, contains: ellipse(0.5, 0.7, 0.17, 0.12) },
      { color: NOSE, contains: triangle([0.45, 0.65], [0.55, 0.65], [0.5, 0.71]) },
      // Venster rechtsonder met een zijpaneel aan de rechterkant: donkere rand, wit venster, blauw paneel
      { color: OUTLINE, contains: roundedRect(0.52, 0.5, 0.98, 0.98, 0.08) },
      { color: WINDOW, contains: roundedRect(0.555, 0.535, 0.945, 0.945, 0.055) },
      { color: PANEL, contains: roundedRect(0.75, 0.535, 0.945, 0.945, 0.055) },
    ];
  }

  /**
   * Rastert het icoon naar RGBA-pixels.
   *
   * @param {number} size De breedte en hoogte in pixels.
   * @returns {Buffer} De pixels, vier bytes per pixel.
   */
  static render(size) {

    const shapes = IconMaker.shapes().filter(s => size >= (s.minSize ?? 0)).reverse();
    const pixels = Buffer.alloc(size * size * 4);
    const samples = IconMaker.SAMPLES;

    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        let r = 0;
        let g = 0;
        let b = 0;
        let covered = 0;

        for (let sy = 0; sy < samples; sy++) {
          for (let sx = 0; sx < samples; sx++) {
            const x = (px + (sx + 0.5) / samples) / size;
            const y = (py + (sy + 0.5) / samples) / size;
            const top = shapes.find(s => s.contains(x, y));

            if (top) {
              r += top.color[0];
              g += top.color[1];
              b += top.color[2];
              covered++;
            }
          }
        }

        const i = (py * size + px) * 4;

        if (covered) {
          pixels[i] = Math.round(r / covered);
          pixels[i + 1] = Math.round(g / covered);
          pixels[i + 2] = Math.round(b / covered);
          pixels[i + 3] = Math.round((covered / (samples * samples)) * 255);
        }
      }
    }

    return pixels;
  }

  /**
   * Maakt een PNG-blok.
   *
   * @param {string} type De naam van het blok (vier tekens).
   * @param {Buffer} data De inhoud.
   * @returns {Buffer} Het blok met lengte en controlegetal.
   */
  static chunk(type, data) {

    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);

    return out;
  }

  /**
   * Zet RGBA-pixels om naar een PNG-bestand.
   *
   * @param {number} size De breedte en hoogte in pixels.
   * @param {Buffer} rgba De pixels.
   * @returns {Buffer} Het PNG-bestand.
   */
  static encodePng(size, rgba) {

    const header = Buffer.alloc(13);
    header.writeUInt32BE(size, 0);
    header.writeUInt32BE(size, 4);
    header[8] = 8; // bitdiepte
    header[9] = 6; // RGBA

    const stride = size * 4;
    const raw = Buffer.alloc((stride + 1) * size);

    for (let y = 0; y < size; y++) {
      rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride); // filtertype 0 per rij
    }

    return Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      IconMaker.chunk("IHDR", header),
      IconMaker.chunk("IDAT", deflateSync(raw, { level: 9 })),
      IconMaker.chunk("IEND", Buffer.alloc(0)),
    ]);
  }

  /** Schrijft de extensie-iconen naar `icons/`. */
  static async run() {

    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    const outDir = path.join(root, "icons");
    await mkdir(outDir, { recursive: true });

    for (const size of IconMaker.SIZES) {
      await writeFile(path.join(outDir, `icon${size}.png`), IconMaker.encodePng(size, IconMaker.render(size)));
      console.log(`icon${size}.png`);
    }
  }
}

await IconMaker.run();
