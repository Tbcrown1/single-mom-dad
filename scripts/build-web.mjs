// Build the static app and bundle Capacitor plugins for the Android WebView.
import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const output = new URL('../www/', import.meta.url);
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

for (const entry of ['index.html', 'src', 'public']) {
  await cp(new URL(`../${entry}`, import.meta.url), new URL(`../www/${entry}`, import.meta.url), {
    recursive: true,
    force: true,
  });
}

await build({
  entryPoints: [fileURLToPath(new URL('../src/js/app.js', import.meta.url))],
  bundle: true,
  splitting: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  outdir: fileURLToPath(new URL('../www/assets/', import.meta.url)),
  entryNames: 'app',
  chunkNames: 'chunks/[name]-[hash]',
  logLevel: 'info',
});

console.log('Web assets and Capacitor plugin bundles prepared in www/.');
