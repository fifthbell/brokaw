import type { ComponentType } from 'react';

/** Version tag for the browser-safe ./broadway entry. Bump when the shape changes. */
export const BROADWAY_TEMPLATE_CONTRACT = 'broadway-template/1' as const;

export type BroadwayTemplateContract = typeof BROADWAY_TEMPLATE_CONTRACT;

export type BroadwayFont = {
  family: string;
  weight: number;
  style: 'normal';
  /** Absolute URL to a .woff2 file shipped under dist/broadway/fonts. */
  url: string;
};

type BroadwayTemplateBase = {
  id: string;
  width: number;
  height: number;
  fonts: readonly BroadwayFont[];
};

export type BroadwayHtmlTemplate<P = unknown> = BroadwayTemplateBase & {
  kind: 'html';
  renderHtml: (params: P) => string;
};

/** React is a peer dependency, so the component type is imported for types only. */
export type BroadwayReactTemplate<P = unknown> = BroadwayTemplateBase & {
  kind: 'react';
  Component: ComponentType<P>;
};

export type BroadwayTemplateDefinition<P = unknown> =
  | BroadwayHtmlTemplate<P>
  | BroadwayReactTemplate<P>;
