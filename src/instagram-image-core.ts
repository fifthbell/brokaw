import Handlebars from 'handlebars';
import qrcode from 'qrcode-generator';

export type InstagramImageTemplateParams = {
  imageUrl: string;
  title: string;
  category?: string;
  slug?: string;
  url?: string;
};

export type InstagramImageRenderOptions = {
  /** When true, the remote fonts stylesheet link is left out of the document. */
  omitFontStylesheet?: boolean;
};

export type InstagramImageRenderer = {
  render(params: InstagramImageTemplateParams, options?: InstagramImageRenderOptions): string;
};

export function buildQrCodeHtml(url: string): string {
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const qrSvg = qr.createSvgTag(5, 0);
  return `<div class="qr-container"><div class="qr-code" aria-label="QR Code">${qrSvg}</div></div>`;
}

export function resolveCategoryName(params: InstagramImageTemplateParams): string {
  if (params.category) {
    return params.category.toUpperCase();
  }
  if (params.slug) {
    return params.slug.replace(/-/g, ' ').toUpperCase();
  }
  return 'LATEST STORY';
}

/**
 * Compiles the Instagram image Handlebars source once and returns a renderer.
 * Pure: no filesystem access and no top-level await, so it runs in browsers.
 */
export function createInstagramImageRenderer(source: string): InstagramImageRenderer {
  const template = Handlebars.compile(source);

  return {
    render(params, options = {}) {
      const qrCodeHtml = params.url ? buildQrCodeHtml(params.url) : '';

      return template({
        imageUrl: params.imageUrl,
        title: params.title,
        categoryName: resolveCategoryName(params),
        qrCodeHtml,
        omitFontStylesheet: options.omitFontStylesheet === true,
      }).trim();
    },
  };
}
