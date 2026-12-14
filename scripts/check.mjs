// Zero-dependency quality + security gate. Run: npm run check  (also runs in CI).
//  1. every JS file must parse
//  2. no dangerous APIs (innerHTML, eval, document.write, inline handlers, localStorage tokens)
//  3. production guard: MODE must be 'live' when CHECK_PRODUCTION=1
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(join(root, 'src')).filter((f) => f.endsWith('.js'));
let failed = 0;
const fail = (m) => { console.error('FAIL', m); failed++; };

const BANNED = [
  [/\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML/, 'HTML injection API'],
  [/\beval\s*\(|new Function\s*\(/, 'eval / Function constructor'],
  [/document\.write\s*\(/, 'document.write'],
  [/localStorage\.setItem\(\s*['"`][^'"`]*(token|password|secret)/i, 'secret stored in localStorage'],
];
for (const f of files) {
  const rel = relative(root, f);
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { fail(`${rel}: syntax error\n${e.stderr}`); }
  const src = readFileSync(f, 'utf8');
  for (const [re, why] of BANNED) if (re.test(src)) fail(`${rel}: ${why}`);
}
const html = readFileSync(join(root, 'index.html'), 'utf8');
if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html)) fail('index.html: inline <script> is not allowed by the CSP');
if (/\son[a-z]+\s*=/i.test(html)) fail('index.html: inline event handler');

if (process.env.CHECK_PRODUCTION === '1') {
  const cfg = readFileSync(join(root, 'src/js/config.js'), 'utf8');
  if (/MODE:\s*'mock'/.test(cfg)) fail("config.js: MODE is 'mock' - the demo backend must never be deployed");
  if (/your-domain\.ng/.test(cfg)) fail('config.js: placeholder API / support domain still present');
}
console.log(failed ? `\n${failed} problem(s) found` : `OK: ${files.length} files checked`);
process.exit(failed ? 1 : 0);
