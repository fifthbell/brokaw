#!/usr/bin/env node
// Renders the TV standby card (src/standby/fifthbell-tv-standby.svg) to the two files beside it: a 1920x1080
// still (.png) and a seamless 20 s loop (.webm) in which the lights drift and the bell's ring marks breathe.
// Needs Google Chrome and ffmpeg:  node scripts/render-standby.mjs
// The card is published by hand to the CDN (assets/fifthbell-tv-standby.webm and .png) and set as the
// program's standby image in Alcántara.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const assets = fileURLToPath(new URL('../src/standby/', import.meta.url));
const svg = readFileSync(join(assets, 'fifthbell-tv-standby.svg'), 'utf8').replace(/^<\?xml[^>]*>\s*/, '');
const FPS = 30;
const SECONDS = 20;
const FRAMES = FPS * SECONDS;

// Each light travels one closed path per loop, so the last frame meets the first. `turns` is whole laps.
const LIGHTS = [
  { id: 'light-red', cx: 440, cy: 340, rx: 190, ry: 120, turns: 1, phase: 0 },
  { id: 'light-ember', cx: 1460, cy: 840, rx: 170, ry: 110, turns: -1, phase: 0.4 },
  { id: 'light-white', cx: 600, cy: 330, rx: 150, ry: 90, turns: 1, phase: 0.7 },
];
// The ring marks fade down and back five times per loop (every 4 s), also whole laps.
const RING_BEATS = 5;

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.setContent(`<!doctype html><html><body style="margin:0;background:#000">${svg}</body></html>`);
const frames = mkdtempSync(join(tmpdir(), 'standby-'));
try {
  for (let frame = 0; frame < FRAMES; frame += 1) {
    await page.evaluate(
      ({ lights, t, beats }) => {
        for (const light of lights) {
          const angle = 2 * Math.PI * (light.turns * t + light.phase);
          const node = document.getElementById(light.id);
          node.setAttribute('cx', String(light.cx + light.rx * Math.cos(angle)));
          node.setAttribute('cy', String(light.cy + light.ry * Math.sin(angle)));
        }
        // Full at the first frame (the still), down to 35% in between.
        const ring = 0.675 + 0.325 * Math.cos(2 * Math.PI * beats * t);
        document.getElementById('rings').setAttribute('opacity', ring.toFixed(4));
      },
      { lights: LIGHTS, t: frame / FRAMES, beats: RING_BEATS },
    );
    await page.screenshot({ path: join(frames, `${String(frame).padStart(4, '0')}.png`) });
    // The still is the loop's first frame.
    if (frame === 0) await page.screenshot({ path: join(assets, 'fifthbell-tv-standby.png') });
  }
  execFileSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', join(frames, '%04d.png'),
    '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuv420p', '-b:v', '0', '-crf', '22', '-row-mt', '1', '-g', String(FPS * 2),
    '-an', join(assets, 'fifthbell-tv-standby.webm'),
  ]);
} finally {
  await browser.close();
  rmSync(frames, { recursive: true, force: true });
}
writeFileSync(process.stdout.fd, `rendered ${FRAMES} frames (${SECONDS} s at ${FPS} fps)\n`);
