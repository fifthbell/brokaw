#!/usr/bin/env node
// Verifies that the built ./broadway entry is browser-safe.
// Fails when any dist/broadway/**/*.js contains a Node built-in import ('node:'),
// a Vite-only raw import ('?raw'), or a top-level await (a line starting with 'await ').
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const broadwayDir = join(root, 'dist', 'broadway');

const checks = [
  { name: "'node:' import", test: (source) => source.includes('node:') },
  { name: "'?raw' import", test: (source) => source.includes('?raw') },
  { name: 'top-level await', test: (source) => /^await\s/m.test(source) },
];

function collectJavaScriptFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      files.push(...collectJavaScriptFiles(path));
    } else if (entry.endsWith('.js')) {
      files.push(path);
    }
  }
  return files;
}

function main() {
  let files;
  try {
    files = collectJavaScriptFiles(broadwayDir);
  } catch (error) {
    console.error(`verify-broadway-browser-safe: cannot read ${relative(root, broadwayDir)} (${error.code ?? error.message}). Run npm run build first.`);
    process.exit(1);
  }

  if (files.length === 0) {
    console.error(`verify-broadway-browser-safe: no .js files under ${relative(root, broadwayDir)}.`);
    process.exit(1);
  }

  const violations = [];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    for (const check of checks) {
      if (check.test(source)) {
        violations.push(`${relative(root, file)}: ${check.name}`);
      }
    }
  }

  if (violations.length > 0) {
    console.error('verify-broadway-browser-safe: browser-unsafe output found:');
    for (const violation of violations) {
      console.error(`  - ${violation}`);
    }
    process.exit(1);
  }

  console.log(`verify-broadway-browser-safe: ${files.length} file(s) under dist/broadway are browser-safe.`);
}

main();
