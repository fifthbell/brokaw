import { describe, expect, it } from 'vitest';
import { buildInstagramImageHtml, type InstagramImageTemplateParams } from '../instagram-image-template.js';
import { broadwayTemplates } from './index.js';

// The fonts stylesheet line, exactly as it appears in the production output.
const FONTS_LINK_LINE =
  '  <link href="https://cdn.fifthbell.com/content/fonts/fonts.css" rel="stylesheet">\n';

const inputs: Array<[string, InstagramImageTemplateParams]> = [
  [
    'with url',
    {
      imageUrl: 'https://cdn.fifthbell.com/image.jpg',
      title: 'Breaking Story',
      category: 'World',
      url: 'https://fifthbell.com/world/breaking-story',
    },
  ],
  [
    'with slug only',
    {
      imageUrl: 'https://cdn.fifthbell.com/latest.jpg',
      title: 'Slug only story',
      slug: 'latest-news',
    },
  ],
  [
    'with HTML in title',
    {
      imageUrl: 'https://cdn.fifthbell.com/<img>.jpg',
      title: 'A <script>alert("x")</script>',
      slug: 'latest-news',
      url: 'https://fifthbell.com/x',
    },
  ],
];

function renderBroadway(params: InstagramImageTemplateParams): string {
  const [template] = broadwayTemplates;
  return template.renderHtml(params);
}

describe('broadway renderHtml parity with buildInstagramImageHtml', () => {
  it.each(inputs)('equals production output minus the fonts link line (%s)', (_label, params) => {
    const production = buildInstagramImageHtml(params);

    expect(production.split(FONTS_LINK_LINE)).toHaveLength(2);
    expect(renderBroadway(params)).toBe(production.replace(FONTS_LINK_LINE, ''));
  });

  it.each(inputs)('omits the CDN fonts stylesheet (%s)', (_label, params) => {
    expect(renderBroadway(params)).not.toContain('cdn.fifthbell.com/content/fonts');
  });
});
