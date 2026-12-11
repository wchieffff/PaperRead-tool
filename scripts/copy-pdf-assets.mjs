import { cp, mkdir } from 'node:fs/promises';

const source = new URL('../node_modules/pdfjs-dist/', import.meta.url);
const destination = new URL('../public/pdf-assets/', import.meta.url);

await mkdir(destination, { recursive: true });
await Promise.all(
  ['cmaps', 'standard_fonts', 'wasm', 'iccs'].map((directory) =>
    cp(new URL(directory, source), new URL(directory, destination), { recursive: true }),
  ),
);
