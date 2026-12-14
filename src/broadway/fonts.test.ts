import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { broadwayTemplates } from './index.js';

const fontsDir = fileURLToPath(new URL('./fonts/', import.meta.url));

describe('broadway font package', () => {
  it('ships every font url the template lists as a file in src/broadway/fonts', () => {
    for (const template of broadwayTemplates) {
      for (const font of template.fonts) {
        expect(font.url.endsWith('.woff2')).toBe(true);
        const fileName = font.url.slice(font.url.lastIndexOf('/') + 1);
        expect(existsSync(`${fontsDir}${fileName}`)).toBe(true);
      }
    }
  });

  it('ships the OFL license next to the fonts', () => {
    expect(existsSync(`${fontsDir}OFL.txt`)).toBe(true);
  });
});
