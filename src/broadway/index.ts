import {
  createInstagramImageRenderer,
  type InstagramImageTemplateParams,
} from '../instagram-image-core.js';
import type { BroadwayTemplateDefinition } from './contract.js';
import { instagramImageSource } from './instagram-image.source.js';

export { BROADWAY_TEMPLATE_CONTRACT } from './contract.js';
export type {
  BroadwayFont,
  BroadwayHtmlTemplate,
  BroadwayReactTemplate,
  BroadwayTemplateContract,
  BroadwayTemplateDefinition,
} from './contract.js';
export type { InstagramImageTemplateParams } from '../instagram-image-core.js';

const instagramImageRenderer = createInstagramImageRenderer(instagramImageSource);

/**
 * Browser-safe Broadway templates. Nothing here reads the filesystem or uses
 * bundler raw-text imports; the template text is inlined in instagram-image.source.ts.
 */
export const broadwayTemplates = [
  {
    id: 'instagram_image',
    kind: 'html',
    width: 1080,
    height: 1350,
    fonts: [
      {
        family: 'Encode Sans',
        weight: 600,
        style: 'normal',
        url: new URL('./fonts/encode-sans-latin-600-normal.woff2', import.meta.url).href,
      },
      {
        family: 'Encode Sans',
        weight: 700,
        style: 'normal',
        url: new URL('./fonts/encode-sans-latin-700-normal.woff2', import.meta.url).href,
      },
    ],
    // The fonts stylesheet is omitted because the fonts ship as local files in fonts.
    renderHtml: (params: InstagramImageTemplateParams): string =>
      instagramImageRenderer.render(params, { omitFontStylesheet: true }),
  },
] as const satisfies readonly BroadwayTemplateDefinition<InstagramImageTemplateParams>[];
