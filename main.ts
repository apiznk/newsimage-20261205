// news-image-20261205: a one-page newspaper front page summing up
// Saturday 5 December 2026 in one image. Pure Node standard library, no
// network, deterministic: two runs write identical bytes to /output/entry.png.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;
const MARGIN = 32;
const COLW = W - MARGIN * 2;
const GAP = 24;
const HALF = Math.floor((COLW - GAP) / 2);

type RGB = [number, number, number];
const PAPER: RGB = [252, 250, 243];
const INK: RGB = [20, 20, 20];
const RED: RGB = [166, 27, 27];
const GRAY: RGB = [96, 96, 96];
const WHITE: RGB = [255, 255, 255];
const DARK: RGB = [32, 32, 32];
const BAND: RGB = [24, 24, 24];

// 5x7 bitmap font. One row per number, bit 4 = leftmost pixel.
// Uppercase letters, digits and punctuation only; all copy is uppercase.
const FONT: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 21, 10],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  "0": [14, 17, 19, 21, 25, 17, 14],
  "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 2, 4, 8, 31],
  "3": [31, 2, 4, 2, 1, 17, 14],
  "4": [2, 6, 10, 18, 31, 2, 2],
  "5": [31, 16, 30, 1, 1, 17, 14],
  "6": [6, 8, 16, 30, 17, 17, 14],
  "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 2, 12],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 12, 12],
  ",": [0, 0, 0, 0, 12, 4, 8],
  ":": [0, 12, 0, 0, 0, 12, 0],
  ";": [0, 12, 0, 0, 12, 4, 8],
  "'": [4, 4, 8, 0, 0, 0, 0],
  '"': [10, 10, 0, 0, 0, 0, 0],
  "-": [0, 0, 0, 14, 0, 0, 0],
  "(": [2, 4, 8, 8, 8, 4, 2],
  ")": [8, 4, 2, 2, 2, 4, 8],
  "%": [24, 25, 2, 4, 8, 19, 3],
  $: [4, 15, 20, 14, 5, 30, 4],
  "&": [12, 18, 20, 8, 21, 18, 13],
  "/": [1, 1, 2, 4, 8, 16, 16],
  "?": [14, 17, 1, 2, 4, 0, 4],
  "!": [4, 4, 4, 4, 4, 0, 4],
  "+": [0, 4, 4, 14, 4, 4, 0],
  "=": [0, 0, 31, 0, 31, 0, 0],
};

function glyph(ch: string): number[] {
  if (ch === "’" || ch === "‘") return FONT["'"];
  return FONT[ch] ?? FONT["?"];
}

const px = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  px[i * 3] = PAPER[0];
  px[i * 3 + 1] = PAPER[1];
  px[i * 3 + 2] = PAPER[2];
}

function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) setPixel(xx, yy, c);
  }
}

function hline(x: number, y: number, w: number, thick: number, c: RGB): void {
  fillRect(x, y, w, thick, c);
}

function textWidth(text: string, scale: number): number {
  if (text.length === 0) return 0;
  return text.length * 6 * scale - scale;
}

function drawChar(x: number, y: number, ch: string, scale: number, c: RGB): void {
  const rows = glyph(ch);
  for (let r = 0; r < 7; r++) {
    for (let col = 0; col < 5; col++) {
      if (rows[r] & (1 << (4 - col))) {
        fillRect(x + col * scale, y + r * scale, scale, scale, c);
      }
    }
  }
}

function drawText(x: number, y: number, text: string, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of text) {
    drawChar(cx, y, ch, scale, c);
    cx += 6 * scale;
  }
}

function drawCentered(y: number, text: string, scale: number, c: RGB): void {
  drawText(Math.round((W - textWidth(text, scale)) / 2), y, text, scale, c);
}

function wrap(text: string, maxWidth: number, scale: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? cur + " " + w : w;
    if (textWidth(next, scale) <= maxWidth || cur === "") {
      cur = next;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// --- PNG encoding (zlib deflate, CRC32) ---
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// --- Stories: Saturday 5 December 2026, as reported that day ---
interface Story {
  kicker: string;
  headline: string;
  body: string;
  source: string;
}

const LEAD: Story = {
  kicker: "LEAD STORY  -  FORT HOOD, TEXAS",
  headline: "HASAN EXECUTED BY FIRING SQUAD",
  body: "FORMER ARMY MAJ. NIDAL HASAN, 56, WAS SHOT BY A 14-SOLDIER FIRING SQUAD AT 1:14 P.M. AT FORT HOOD, THE BASE WHERE HE KILLED 13 PEOPLE IN 2009. HE WAS PRONOUNCED DEAD AT 1:17 P.M. 55 WITNESSES WATCHED.",
  source: "AP",
};

const LEAD_SUB = "FIRST U.S. MILITARY EXECUTION SINCE 1961";

const STORIES: Story[] = [
  {
    kicker: "PAKISTAN",
    headline: "8 HOSTAGES KILLED AT MINE",
    body: "GUNMEN STORMED THE REKO DIQ MINE CAMP. 8 HOSTAGES DEAD; ALL 7 GUNMEN KILLED.",
    source: "BBC",
  },
  {
    kicker: "GULF",
    headline: "F-16 DOWN NEAR HORMUZ",
    body: "A U.S. F-16 WENT DOWN NEAR THE STRAIT OF HORMUZ. THE PILOT WAS RESCUED.",
    source: "AP",
  },
  {
    kicker: "UKRAINE",
    headline: "RUSSIA HITS KYIV AND DAM",
    body: "RUSSIAN MISSILES KILLED AT LEAST 12 IN UKRAINE, HITTING KYIV AND A DNIPRO DAM.",
    source: "AP",
  },
  {
    kicker: "GAMBIA",
    headline: "GAMBIA VOTES FOR PRESIDENT",
    body: "BARROW SEEKS A THIRD TERM. 1.1M VOTERS, 7 CANDIDATES. RESULTS DUE SUNDAY.",
    source: "REUTERS",
  },
  {
    kicker: "SPACE",
    headline: "CHINA SAMPLES ASTEROID",
    body: "TIANWEN-2 TOOK FIRST SAMPLES FROM ASTEROID KAMO'OALEWA AT 03:59 UTC.",
    source: "CNSA",
  },
  {
    kicker: "ECONOMY",
    headline: "U.S. LOSES 6,000 JOBS",
    body: "NOVEMBER PAYROLLS FELL 6,000; UNEMPLOYMENT 4.0%.",
    source: "BLS",
  },
  {
    kicker: "MARKETS",
    headline: "NVIDIA MISSES SEC DEADLINE",
    body: "NVIDIA DELAYED ITS FILING, CITING WEAK INTERNAL CONTROLS.",
    source: "DOW JONES",
  },
  {
    kicker: "WASHINGTON",
    headline: "WALTZ IS PRESS SECRETARY",
    body: "TRUMP NAMED U.N. AMBASSADOR MIKE WALTZ PRESS SECRETARY FROM JANUARY 1.",
    source: "AP",
  },
  {
    kicker: "CHINA",
    headline: "TUNNEL FIRE KILLS 26",
    body: "A TRUCK FIRE IN A FUJIAN HIGHWAY TUNNEL KILLED 26 PEOPLE.",
    source: "AP",
  },
  {
    kicker: "NIGERIA",
    headline: "GUNMEN KILL 50 IN VILLAGES",
    body: "GUNMEN KILLED AT LEAST 50 PEOPLE IN VILLAGES IN CENTRAL PLATEAU STATE.",
    source: "AP",
  },
  {
    kicker: "INDONESIA",
    headline: "PAPUA TOLL REACHES 64",
    body: "UNREST IN PAPUA KILLED 64; OVER 11,100 FLED THEIR HOMES.",
    source: "AP",
  },
  {
    kicker: "SOUTH KOREA",
    headline: "YOON TERM CUT TO 23 YEARS",
    body: "A SEOUL COURT CUT EX-PRESIDENT YOON'S SENTENCE TO 23 YEARS.",
    source: "AP",
  },
  {
    kicker: "DOHA FORUM",
    headline: "MI6 WARNS OF AI RISKS",
    body: "MI6 CHIEF METREWELI WARNED OF CYBER DISRUPTION AT THE DOHA FORUM.",
    source: "REUTERS",
  },
  {
    kicker: "TECHNOLOGY",
    headline: "TSMC'S 5TH ARIZONA FAB",
    body: "TSMC BROKE GROUND ON A FIFTH ARIZONA FAB, ADDING $100 BILLION.",
    source: "AP",
  },
];

const NUMBERS =
  "BY THE NUMBERS: BITCOIN BELOW $41,000 - DOW 50,761 DOWN 0.8% - 1.6M UKRAINE WAR CASUALTIES - 190,000 ON A $40 HIV SHOT IN ZAMBIA";

const ALSO =
  "ALSO: BOLTON GETS 6 MONTHS - HOUTHIS THREATEN RIYADH - IRELAND REACH THE 2027 WOMEN'S WORLD CUP - SPAIN'S CONSERVATIVES WIN - FLOODS HIT PERU AND ECUADOR";

function drawGridStory(x: number, y: number, s: Story): number {
  let cy = y;
  drawText(x, cy, s.kicker, 2, RED);
  const src = "SOURCE: " + s.source;
  drawText(x + HALF - textWidth(src, 2), cy, src, 2, GRAY);
  cy += 16;
  const headLines = wrap(s.headline, HALF, 3);
  for (const ln of headLines) {
    drawText(x, cy, ln, 3, INK);
    cy += 7 * 3 + 4;
  }
  const bodyLines = wrap(s.body, HALF, 2);
  for (const ln of bodyLines) {
    drawText(x, cy, ln, 2, DARK);
    cy += 16;
  }
  return cy;
}

function main(): void {
  // Masthead: black band with the paper name.
  fillRect(0, 0, W, 80, BAND);
  drawCentered(18, "THE WORLD TODAY", 7, WHITE);
  let y = 90;
  drawCentered(y, "SATURDAY, 5 DECEMBER 2026", 3, RED);
  y += 26;
  drawCentered(y, "THE DAY IN WORLD NEWS", 2, INK);
  y += 20;
  hline(MARGIN, y, COLW, 3, INK);
  y += 6;
  hline(MARGIN, y, COLW, 1, INK);
  y += 12;

  // Lead story, larger headline.
  drawText(MARGIN, y, LEAD.kicker, 2, RED);
  drawText(W - MARGIN - textWidth("SOURCE: " + LEAD.source, 2), y, "SOURCE: " + LEAD.source, 2, GRAY);
  y += 16;
  for (const ln of [LEAD.headline, LEAD_SUB]) {
    drawText(MARGIN, y, ln, 4, INK);
    y += 7 * 4 + 4;
  }
  y += 2;
  for (const ln of wrap(LEAD.body, COLW, 2)) {
    drawText(MARGIN, y, ln, 2, DARK);
    y += 16;
  }
  y += 8;
  hline(MARGIN, y, COLW, 2, INK);
  y += 14;

  // Grid: two columns, seven rows, fourteen stories.
  const gridTop = y;
  const rowH = 84;
  for (let r = 0; r < 7; r++) {
    const ry = gridTop + r * rowH;
    const left = STORIES[r * 2];
    const right = STORIES[r * 2 + 1];
    drawGridStory(MARGIN, ry, left);
    drawGridStory(MARGIN + HALF + GAP, ry, right);
    if (r < 6) {
      hline(MARGIN, ry + rowH - 10, COLW, 1, GRAY);
    }
  }
  y = gridTop + 7 * rowH;
  hline(MARGIN, y, COLW, 2, INK);
  y += 6;

  // By the numbers strip.
  for (const ln of wrap(NUMBERS, COLW, 2)) {
    drawText(MARGIN, y, ln, 2, DARK);
    y += 16;
  }
  y += 4;
  hline(MARGIN, y, COLW, 1, INK);
  y += 8;

  // Also line.
  for (const ln of wrap(ALSO, COLW, 2)) {
    drawText(MARGIN, y, ln, 2, DARK);
    y += 16;
  }
  y += 4;
  hline(MARGIN, y, COLW, 1, INK);
  y += 8;
  drawCentered(y, "SOURCES: AP - REUTERS - BBC - CNSA - BLS - DOW JONES - SPACENEWS", 2, GRAY);
  y += 18;
  drawCentered(y, "ALL EVENTS REPORTED SATURDAY, 5 DECEMBER 2026", 2, GRAY);
  y += 18;

  console.log(`layout bottom y=${y} of ${H}`);

  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  const png = encodePng();
  writeFileSync(join(outDir, "entry.png"), png);
  console.log(`wrote ${join(outDir, "entry.png")} (${png.length} bytes, ${W}x${H})`);
}

main();
