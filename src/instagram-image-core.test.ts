import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildInstagramImageHtml, type InstagramImageTemplateParams } from './instagram-image-template.js';
import {
  buildQrCodeHtml,
  createInstagramImageRenderer,
  resolveCategoryName,
} from './instagram-image-core.js';

const snapshotDir = new URL('./__snapshots__/', import.meta.url);

const snapshotInputs: Array<[string, InstagramImageTemplateParams]> = [
  [
    'instagram-image-with-url.html',
    {
      imageUrl: 'https://cdn.fifthbell.com/image.jpg',
      title: 'Breaking Story',
      category: 'World',
      url: 'https://fifthbell.com/world/breaking-story',
    },
  ],
  [
    'instagram-image-slug-only.html',
    {
      imageUrl: 'https://cdn.fifthbell.com/latest.jpg',
      title: 'Slug only story',
      slug: 'latest-news',
    },
  ],
  [
    'instagram-image-html-title.html',
    {
      imageUrl: 'https://cdn.fifthbell.com/<img>.jpg',
      title: 'A <script>alert("x")</script>',
      slug: 'latest-news',
      url: 'https://fifthbell.com/x',
    },
  ],
];

describe('buildInstagramImageHtml production snapshot', () => {
  it.each(snapshotInputs)('is byte-identical to the base output (%s)', (fileName, params) => {
    const expected = readFileSync(new URL(fileName, snapshotDir), 'utf8');

    expect(buildInstagramImageHtml(params)).toBe(expected);
  });
});

describe('resolveCategoryName', () => {
  it('uses the category in upper case when present', () => {
    expect(resolveCategoryName({ imageUrl: 'x', title: 't', category: 'World', slug: 'ignored' })).toBe('WORLD');
  });

  it('falls back to the slug with hyphens replaced', () => {
    expect(resolveCategoryName({ imageUrl: 'x', title: 't', slug: 'latest-news' })).toBe('LATEST NEWS');
  });

  it('falls back to the default label', () => {
    expect(resolveCategoryName({ imageUrl: 'x', title: 't' })).toBe('LATEST STORY');
  });
});

describe('buildQrCodeHtml', () => {
  it('wraps an svg qr code with an accessible label', () => {
    const html = buildQrCodeHtml('https://fifthbell.com/x');

    expect(html).toContain('aria-label="QR Code"');
    expect(html).toContain('<svg');
  });
});

describe('createInstagramImageRenderer', () => {
  const source = '<p>{{categoryName}}</p>{{#unless omitFontStylesheet}}<link>{{/unless}}{{{qrCodeHtml}}}';

  it('renders with the fonts stylesheet by default', () => {
    const renderer = createInstagramImageRenderer(source);

    expect(renderer.render({ imageUrl: 'x', title: 't', slug: 'a-b' })).toBe('<p>A B</p><link>');
  });

  it('omits the fonts stylesheet when asked', () => {
    const renderer = createInstagramImageRenderer(source);

    expect(
      renderer.render({ imageUrl: 'x', title: 't', slug: 'a-b' }, { omitFontStylesheet: true }),
    ).toBe('<p>A B</p>');
  });
});
