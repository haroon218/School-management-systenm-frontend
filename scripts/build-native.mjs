#!/usr/bin/env node
/**
 * Builds the parents' app for the native shells and copies it into android/ and ios/.
 *
 *   MOBILE_API_URL=https://api.school.example/api/v1 npm run build:native
 *
 * MOBILE_API_URL is required and must be https (the WebViews block plain http to other hosts).
 * MOBILE_DEMO=1 turns on "Explore the demo" (store-review builds only).
 */
import { execFileSync } from 'node:child_process';

const api = (process.env.MOBILE_API_URL ?? '').trim().replace(/\/+$/, '');
const demo = process.env.MOBILE_DEMO === '1';

function fail(msg) {
  console.error(`build:native: ${msg}`);
  process.exit(1);
}

let url;
try {
  url = new URL(api);
} catch {
  fail('set MOBILE_API_URL to the school API, e.g. https://api.school.example/api/v1');
}
if (url.protocol !== 'https:' && process.env.MOBILE_ALLOW_HTTP !== '1')
  fail(`MOBILE_API_URL must be https (got ${url.protocol}); MOBILE_ALLOW_HTTP=1 for a local test`);

const run = (cmd, args, cwd) => execFileSync(cmd, args, { stdio: 'inherit', cwd });
run('npx', [
  'ng',
  'build',
  'mobile',
  '--configuration',
  'production,native',
  '--define',
  `MOBILE_API_URL=${JSON.stringify(api)}`,
  '--define',
  `MOBILE_DEMO=${demo}`,
]);
run('npx', ['cap', 'sync']);
console.log(
  `\nNative build ready for ${api}${demo ? ' (demo on)' : ''}. Open with npm run cap:android / cap:ios.`,
);
