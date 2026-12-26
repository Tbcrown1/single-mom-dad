// Build the static app into www/ for web hosting and the Android WebView.
//
// The defaults come from src/js/config.js (demo mode). A release build can override
// them without editing source:
//   SMD_MODE=live SMD_API_URL=https://api.example.ng/v1 npm run build:web
import { cp, mkdir, readFile, rm, writeFile, unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const output = new URL('../www/', import.meta.url);
const env = process.env;

const overrides = {};
if (env.SMD_MODE) {
  if (!['mock', 'live'].includes(env.SMD_MODE)) throw new Error('SMD_MODE must be mock or live');
  overrides.MODE = env.SMD_MODE;
}
if (env.SMD_API_URL) {
  overrides.API_BASE_URL = env.SMD_API_URL.replace(/\/$/, '');
  overrides.WS_URL = `${overrides.API_BASE_URL.replace(/^http/, 'ws')}/realtime`;
}
if (env.SMD_SUPPORT_EMAIL) overrides.SUPPORT_EMAIL = env.SMD_SUPPORT_EMAIL;
if (env.SMD_PUBLIC_URL) overrides.PUBLIC_URL = env.SMD_PUBLIC_URL;
if (env.SMD_PUSH) overrides.PUSH_ENABLED = env.SMD_PUSH === '1';
if (env.SMD_CAPTCHA_SITE_KEY) overrides.CAPTCHA_SITE_KEY = env.SMD_CAPTCHA_SITE_KEY;

const configPlugin = {
  name: 'config-overrides',
  setup(b) {
    b.onLoad({ filter: /[\\/]src[\\/]js[\\/]config\.js$/ }, async ({ path }) => {
      let code = await readFile(path, 'utf8');
      for (const [key, value] of Object.entries(overrides)) {
        const re = new RegExp(`^(\\s*${key}:\\s*)('[^']*'|true|false)`, 'm');
        if (!re.test(code)) throw new Error(`config.js has no ${key}`);
        code = code.replace(re, (_, head) => head + (typeof value === 'boolean' ? value : JSON.stringify(value)));
      }
      return { contents: code, loader: 'js' };
    });
  },
};

// The Content-Security-Policy must allow the API (and media) origin in a live build.
const apiOrigin = overrides.API_BASE_URL ? new URL(overrides.API_BASE_URL).origin : '';
const extra = apiOrigin ? [apiOrigin, apiOrigin.replace(/^http/, 'ws'), ...(env.SMD_UPLOAD_ORIGIN ? [env.SMD_UPLOAD_ORIGIN] : [])].join(' ') : '';
const csp = (text) => {
  if (!extra) return text;
  let out = text.replace(/connect-src 'self'[^;"]*/g, `connect-src 'self' ${extra}`);
  // A local test server is plain http; allow its images too.
  if (apiOrigin.startsWith('http:')) out = out.replace(/(img-src|media-src) 'self'/g, `$1 'self' ${apiOrigin}`).replace('; upgrade-insecure-requests', '');
  return out;
};

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const entry of ['index.html', 'src', 'public']) {
  await cp(new URL(entry, root), new URL(entry, output), { recursive: true, force: true });
}
for (const file of ['index.html', '_headers']) {
  const text = await readFile(new URL(file, root), 'utf8');
  await writeFile(new URL(file, output), csp(text));
}

const result = await build({
  entryPoints: [fileURLToPath(new URL('src/js/app.js', root))],
  bundle: true,
  splitting: true,
  minify: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  outdir: fileURLToPath(new URL('assets/', output)),
  entryNames: 'app',
  chunkNames: 'chunks/[name]-[hash]',
  plugins: [configPlugin],
  metafile: true,
  logLevel: 'warning',
});

// The service worker lives at the site root so it can control the whole app.
const id = createHash('sha256');
for (const file of Object.keys(result.metafile.outputs).sort()) id.update(await readFile(file));
id.update(await readFile(new URL('src/css/styles.css', root))).update(await readFile(new URL('index.html', output)));
const sw = await readFile(new URL('public/sw.js', root), 'utf8');
await writeFile(new URL('sw.js', output), sw.replace('__BUILD_ID__', id.digest('hex').slice(0, 12)));
await unlink(new URL('public/sw.js', output));

console.log(`Built www/ (${overrides.MODE || 'mock'} mode).`);
