// Production build for the hosted site: the staff web app at `/` and the parents' app (projects/mobile) at `/parent/`,
// in one output folder so both share the host and its `/api` proxy. Used by Vercel (`npm run build:web`).
import { execSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';

const run = (cmd) => execSync(cmd, { stdio: 'inherit' });
run('ng build school-management-saas');
rmSync('dist/parent-build', { recursive: true, force: true });
run('ng build mobile --base-href /parent/ --output-path dist/parent-build');
cpSync('dist/parent-build/browser', 'dist/school-management-saas/browser/parent', {
  recursive: true,
});
console.log('Parents app copied to dist/school-management-saas/browser/parent');
