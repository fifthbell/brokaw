import { createInstagramImageRenderer, type InstagramImageTemplateParams } from './instagram-image-core.js';

export type { InstagramImageTemplateParams } from './instagram-image-core.js';

function isNodeRuntime(): boolean {
  return typeof process !== 'undefined' && typeof process.versions?.node === 'string';
}

async function loadTemplateSource(): Promise<string> {
  if (isNodeRuntime()) {
    const [{ readFileSync }, pathModule, { fileURLToPath }] = await Promise.all([
      import('node:fs'),
      import('node:path'),
      import('node:url'),
    ]);

    const currentFile = fileURLToPath(import.meta.url);
    const currentDir = pathModule.dirname(currentFile);
    const projectRoot = pathModule.resolve(currentDir, '..');
    const filePath = pathModule.join(
      projectRoot,
      'src',
      'templates',
      'templates',
      'instagram-image.hbs',
    );

    return readFileSync(filePath, 'utf8');
  }

  const module = await import('./templates/templates/instagram-image.hbs?raw');
  return module.default as string;
}

const renderer = createInstagramImageRenderer(await loadTemplateSource());

export function buildInstagramImageHtml(params: InstagramImageTemplateParams): string {
  return renderer.render(params);
}
