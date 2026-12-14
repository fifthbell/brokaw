import { describe, expect, it } from 'vitest';
import { BROADWAY_TEMPLATE_CONTRACT, broadwayTemplates } from './index.js';

describe('./broadway entry', () => {
  it('exports contract broadway-template/1 and the instagram_image template only', () => {
    expect(BROADWAY_TEMPLATE_CONTRACT).toBe('broadway-template/1');
    expect(broadwayTemplates.map((template) => template.id)).toEqual(['instagram_image']);
  });

  it('describes the instagram_image template as an html template at 1080x1350', () => {
    const [template] = broadwayTemplates;

    expect(template.kind).toBe('html');
    expect(template.width).toBe(1080);
    expect(template.height).toBe(1350);
  });

  it('lists font urls that end in .woff2', () => {
    const [template] = broadwayTemplates;

    expect(template.fonts.length).toBeGreaterThan(0);
    for (const font of template.fonts) {
      expect(new URL(font.url).pathname.endsWith('.woff2')).toBe(true);
    }
  });
});
