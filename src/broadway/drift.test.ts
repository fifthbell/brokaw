import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { instagramImageSource } from './instagram-image.source.js';

describe('instagram-image.source.ts drift', () => {
  it('equals the instagram-image.hbs template byte for byte', () => {
    const hbs = readFileSync(
      new URL('../templates/templates/instagram-image.hbs', import.meta.url),
      'utf8',
    );

    expect(instagramImageSource).toBe(hbs);
  });
});
