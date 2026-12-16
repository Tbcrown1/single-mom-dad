// Build the existing static app into Capacitor's isolated web asset directory.
import { cp, mkdir, rm } from 'node:fs/promises';

const output = new URL('../www/', import.meta.url);
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

for (const entry of ['index.html', 'src', 'public']) {
  await cp(new URL(`../${entry}`, import.meta.url), new URL(`../www/${entry}`, import.meta.url), {
    recursive: true,
    force: true,
  });
}

console.log('Web assets prepared in www/.');
