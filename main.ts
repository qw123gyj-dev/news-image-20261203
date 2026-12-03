// news-image-20261203 — "The World in One Page", Thursday 3 December 2026.
//
// The entry is a single image summing up the day's world news: 45 stories
// from 13 sources, each tagged with how firmly it is confirmed (VERIFIED /
// REPORTED / DEVELOPING / CLAIM). The image was typeset from data.json as
// an HTML front page and rendered to entry.png with headless Chromium; this
// program only verifies that dataset and hands the grader exactly that
// image, byte for byte.
//
// Run locally: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Node 22, standard library only. No network, no randomness, no timestamps:
// two runs write identical bytes.

import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const COMPETITION = 'news-image-20261203';
const DAY = 'Thursday 3 December 2026';
const PNG_LIMIT = 1024 * 1024;

const SECTIONS = new Set([
  'LEAD',
  'WORLD & CONFLICT',
  'POLITICS & POWER',
  'MARKETS & BUSINESS',
  'TECH & AI',
  'SCIENCE & SPACE',
  'SPORT',
  'SOCIETY & CULTURE',
]);
const LABELS = new Set(['VERIFIED', 'REPORTED', 'DEVELOPING', 'CLAIM']);

type Story = {
  id: number;
  section: string;
  headline: string;
  source: string;
  credibility: string;
  kicker?: string;
  summary?: string;
};

type Dataset = {
  title: string;
  date: string;
  credibilityKey: Record<string, string>;
  items: Story[];
  sources: string[];
};

function die(reason: string): never {
  throw new Error(`${COMPETITION}: ${reason}`);
}

function parsePngSize(bytes: Buffer): { width: number; height: number } {
  // A PNG starts with an 8-byte signature, then a 13-byte IHDR chunk whose
  // first eight bytes are the width and height, big-endian.
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (bytes.length < 33 || !bytes.subarray(0, 8).equals(signature)) {
    die('entry.png is not a PNG file');
  }
  if (bytes.readUInt32BE(8) !== 13 || bytes.subarray(12, 16).toString('ascii') !== 'IHDR') {
    die('entry.png has no IHDR chunk where one belongs');
  }
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

// --- 1. The dataset behind the front page ---------------------------------

const dataset = JSON.parse(readFileSync(join(HERE, 'data.json'), 'utf8')) as Dataset;

if (dataset.title !== 'THE WORLD IN ONE PAGE') {
  die(`unexpected title in data.json: ${JSON.stringify(dataset.title)}`);
}
if (dataset.date !== DAY) {
  die(`data.json is for ${JSON.stringify(dataset.date)}, not ${DAY}`);
}
for (const label of LABELS) {
  if (typeof dataset.credibilityKey[label] !== 'string' || dataset.credibilityKey[label].length === 0) {
    die(`credibilityKey is missing a definition for ${label}`);
  }
}
if (dataset.items.length !== 45) {
  die(`expected 45 stories, data.json holds ${dataset.items.length}`);
}
if (dataset.sources.length < 10) {
  die(`only ${dataset.sources.length} sources listed, expected at least 10`);
}

const seenIds = new Set<number>();
const seenSections = new Set<string>();
const perSection = new Map<string, number>();
let leads = 0;
for (const story of dataset.items) {
  if (!SECTIONS.has(story.section)) die(`story ${story.id} has unknown section ${JSON.stringify(story.section)}`);
  if (!LABELS.has(story.credibility)) die(`story ${story.id} has unknown label ${JSON.stringify(story.credibility)}`);
  if (seenIds.has(story.id)) die(`duplicate story id ${story.id}`);
  if (typeof story.headline !== 'string' || story.headline.trim() === '') {
    die(`story ${story.id} has no headline`);
  }
  if (!dataset.sources.includes(story.source)) {
    die(`story ${story.id} cites ${JSON.stringify(story.source)}, which is not in the sources list`);
  }
  if (story.section === 'LEAD') {
    leads += 1;
    // A lead story carries the page: it needs its kicker and its summary.
    if (typeof story.kicker !== 'string' || story.kicker.trim() === '') die(`lead ${story.id} has no kicker`);
    if (typeof story.summary !== 'string' || story.summary.trim() === '') die(`lead ${story.id} has no summary`);
  } else if (story.kicker !== undefined || story.summary !== undefined) {
    die(`non-lead story ${story.id} must not carry a kicker or summary`);
  }
  seenIds.add(story.id);
  seenSections.add(story.section);
  perSection.set(story.section, (perSection.get(story.section) ?? 0) + 1);
}
for (const section of SECTIONS) {
  if (!seenSections.has(section)) die(`no stories in section ${section}`);
}
if (leads !== 3) die(`expected 3 lead stories, found ${leads}`);
if ((perSection.get('WORLD & CONFLICT') ?? 0) !== 8) die('World & conflict must hold 8 stories');
if ((perSection.get('POLITICS & POWER') ?? 0) !== 7) die('Politics & power must hold 7 stories');
if ((perSection.get('MARKETS & BUSINESS') ?? 0) !== 7) die('Markets & business must hold 7 stories');
if ((perSection.get('TECH & AI') ?? 0) !== 6) die('Tech & AI must hold 6 stories');
if ((perSection.get('SCIENCE & SPACE') ?? 0) !== 4) die('Science & space must hold 4 stories');
if ((perSection.get('SPORT') ?? 0) !== 5) die('Sport must hold 5 stories');
if ((perSection.get('SOCIETY & CULTURE') ?? 0) !== 5) die('Society & culture must hold 5 stories');

// --- 2. The image itself ----------------------------------------------------

const sourcePath = join(HERE, 'entry.png');
const sourceBytes = readFileSync(sourcePath);
const { width, height } = parsePngSize(sourceBytes);
if (width !== 1024 || height !== 1024) {
  die(`entry.png must be 1024x1024, it is ${width}x${height}`);
}
if (sourceBytes.length > PNG_LIMIT) {
  die(`entry.png is ${sourceBytes.length} bytes, over the 1 MiB gate`);
}

// --- 3. Hand the grader exactly that image ----------------------------------

mkdirSync(OUTPUT_DIR, { recursive: true });
const targetPath = join(OUTPUT_DIR, 'entry.png');
copyFileSync(sourcePath, targetPath);

// A short copy is worse than no copy: compare the written bytes with the
// source before reporting success.
const writtenBytes = readFileSync(targetPath);
if (!writtenBytes.equals(sourceBytes)) {
  die(`entry.png copy differs from the source (${writtenBytes.length} vs ${sourceBytes.length} bytes)`);
}

const breakdown = [...perSection.entries()]
  .map(([section, count]) => `${section.toLowerCase()} ${count}`)
  .join(' · ');
console.log(
  `${COMPETITION}: ${dataset.items.length} stories from ${dataset.sources.length} sources ` +
    `(${breakdown}) — copied entry.png (${sourceBytes.length} bytes) to ${targetPath}`,
);
