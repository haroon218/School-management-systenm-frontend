// Renders the parents' app icon and splash screens (brand gradient + mortarboard) into the native
// projects. Run after changing the brand look: `node scripts/native-assets.mjs`. Uses Playwright's Chromium.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const RES = 'projects/mobile/android/app/src/main/res';
const IOS = 'projects/mobile/ios/App/App/Assets.xcassets';

// Same scale as src/styles/tokens.css (--brand-h 262, --brand-c 0.2) and the mobile --m-hero gradient.
const GRADIENT = `radial-gradient(120% 90% at 100% 0%, oklch(0.62 0.2 302) 0%, transparent 55%),
  linear-gradient(150deg, oklch(0.6 0.2 262) 0%, oklch(0.46 0.184 262) 55%, oklch(0.32 0.13 262) 100%)`;

// A mortarboard with a tassel, drawn on a 100×100 box.
const GLYPH = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" fill="none">
  <path d="M50 18 6 38l44 20 44-20z" fill="#fff"/>
  <path d="M24 47v17c0 7 12 14 26 14s26-7 26-14V47L50 59z" fill="#fff" fill-opacity=".82"/>
  <path d="M86 41.5V64" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>
  <circle cx="86" cy="67" r="5.5" fill="#ffd66b"/>
</svg>`;

/** glyph: fraction of the shorter side; bg: paint the gradient; radius: corner radius as a fraction. */
function page({ glyph = 0.6, bg = true, radius = 0, word = false }) {
  return `<!doctype html><html><head><style>
    html,body{margin:0;width:100%;height:100%;background:transparent}
    .c{position:fixed;inset:0;display:grid;place-items:center;overflow:hidden;
       ${bg ? `background:${GRADIENT};` : ''}border-radius:${radius * 100}%}
    .g{width:${glyph * 100}vmin;height:${glyph * 100}vmin;display:flex;flex-direction:column;align-items:center}
    .g svg{width:100%;height:100%;filter:drop-shadow(0 1.2vmin 2.4vmin rgb(20 8 60 / .3))}
    .w{position:fixed;left:0;right:0;bottom:9vmin;text-align:center;color:#fff;
       font:700 4.2vmin/1 system-ui,sans-serif;letter-spacing:.02em;opacity:.9}
  </style></head><body><div class="c"><div class="g">${GLYPH}</div></div>
  ${word ? '<div class="w">Campus OS</div>' : ''}</body></html>`;
}

const ANDROID_DENSITY = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const jobs = [];
for (const [d, k] of Object.entries(ANDROID_DENSITY)) {
  const icon = 48 * k;
  const fg = 108 * k;
  jobs.push({
    out: `${RES}/mipmap-${d}/ic_launcher.png`,
    w: icon,
    h: icon,
    opts: { radius: 0.22 },
  });
  jobs.push({
    out: `${RES}/mipmap-${d}/ic_launcher_round.png`,
    w: icon,
    h: icon,
    opts: { radius: 0.5 },
  });
  // Adaptive icon layers: the launcher masks a 108dp square; keep the glyph in the 66dp safe zone.
  jobs.push({
    out: `${RES}/mipmap-${d}/ic_launcher_foreground.png`,
    w: fg,
    h: fg,
    opts: { bg: false, glyph: 0.42 },
  });
  jobs.push({
    out: `${RES}/mipmap-${d}/ic_launcher_background.png`,
    w: fg,
    h: fg,
    opts: { glyph: 0 },
  });
}
const SPLASH = {
  drawable: [480, 320],
  'drawable-land-mdpi': [480, 320],
  'drawable-land-hdpi': [800, 480],
  'drawable-land-xhdpi': [1280, 720],
  'drawable-land-xxhdpi': [1600, 960],
  'drawable-land-xxxhdpi': [1920, 1280],
  'drawable-port-mdpi': [320, 480],
  'drawable-port-hdpi': [480, 800],
  'drawable-port-xhdpi': [720, 1280],
  'drawable-port-xxhdpi': [960, 1600],
  'drawable-port-xxxhdpi': [1280, 1920],
};
for (const [dir, [w, h]] of Object.entries(SPLASH)) {
  jobs.push({ out: `${RES}/${dir}/splash.png`, w, h, opts: { glyph: 0.26, word: true } });
}
jobs.push({
  out: `${IOS}/AppIcon.appiconset/AppIcon-512@2x.png`,
  w: 1024,
  h: 1024,
  opts: { glyph: 0.6 },
});
for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
  jobs.push({ out: `${IOS}/Splash.imageset/${f}`, w: 2732, h: 2732, opts: { glyph: 0.16 } });
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ deviceScaleFactor: 1 });
const tab = await ctx.newPage();
for (const j of jobs) {
  await tab.setViewportSize({ width: j.w, height: j.h });
  await tab.setContent(page(j.opts));
  mkdirSync(dirname(j.out), { recursive: true });
  // Rounded/foreground layers need transparency; full-bleed images stay opaque (iOS rejects alpha icons).
  const transparent = j.opts.bg === false || (j.opts.radius ?? 0) > 0;
  await tab.screenshot({ path: j.out, omitBackground: transparent });
}
await browser.close();
console.log(`wrote ${jobs.length} images`);
