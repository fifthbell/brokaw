// What the on-air page draws for a scene, read from the scene's layout and metadata.
import { parseSceneMetadata, toRecord } from './live-program-config.js';
import type { Scene } from './program-contract.js';

const CONTENT = ['fifthbell', 'fifthbell-content', 'fifthbell-marquee'];
const CLOCKS = ['fifthbell', 'toni-clock', 'fifthbell-clock', 'fifthbell-corner'];
const CHYRONS = ['toni-chyron', 'fifthbell-chyron'];

export interface VideoLayer {
  sourceUrl: string;
  posterUrl?: string;
  loop: boolean;
  autoPlay: boolean;
  showControls: boolean;
  objectFit: 'cover' | 'contain';
}

export interface ChyronLayer {
  text: string;
  useMarquee: boolean;
  socialHandles?: string[];
}

export interface SceneLayers {
  /** The component types the layout names; empty when the scene names none. */
  components: string[];
  content: boolean;
  clock: boolean;
  logo: boolean;
  video: VideoLayer | null;
  chyron: ChyronLayer | null;
  /** The scene metadata, with a `fifthbell-clock` layout's clock settings applied. */
  metadata: Record<string, unknown>;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** The text of the item a manual chyron sequence has selected. */
function sequenceText(sequence: unknown): string {
  const { items, activeItemId } = toRecord(sequence);
  if (!Array.isArray(items)) return '';
  const active = items.map(toRecord).find((item) => item.id === activeItemId);
  return text(active?.text);
}

/**
 * `chyronOverride` is the text of a `chyron_update` received for this scene; it
 * wins over what the scene stored.
 */
export function resolveSceneLayers(scene: Scene | null, chyronOverride?: string): SceneLayers {
  const components = text(scene?.layout?.componentType)
    .split(',')
    .map((component) => component.trim())
    .filter(Boolean);
  const stored = parseSceneMetadata(scene);
  const has = (types: string[]) => types.some((type) => components.includes(type));
  // A scene that names no layer keeps the whole Fifth Bell program.
  const unnamed = components.length === 0;

  const videoProps = toRecord(stored['video-stream']);
  const sourceUrl = text(videoProps.sourceUrl);
  const video: VideoLayer | null =
    components.includes('video-stream') && sourceUrl
      ? {
          sourceUrl,
          ...(text(videoProps.posterUrl) ? { posterUrl: text(videoProps.posterUrl) } : {}),
          loop: videoProps.loop === true,
          autoPlay: videoProps.autoPlay !== false,
          showControls: videoProps.showControls === true,
          objectFit: videoProps.objectFit === 'contain' ? 'contain' : 'cover',
        }
      : null;

  let chyron: ChyronLayer | null = null;
  if (has(CHYRONS)) {
    const props = { ...toRecord(stored['toni-chyron']), ...toRecord(stored['fifthbell-chyron']) };
    const shown =
      chyronOverride ??
      ((props.contentMode === 'sequence' ? sequenceText(props.sequence) : '') || text(props.text) || text(scene?.chyronText));
    const handles = Array.isArray(props.socialHandles) ? props.socialHandles.filter((h): h is string => typeof h === 'string') : undefined;
    chyron = { text: shown, useMarquee: props.useMarquee === true, ...(handles ? { socialHandles: handles } : {}) };
  }

  const metadata =
    components.includes('fifthbell-clock') && !components.includes('toni-clock')
      ? { ...stored, 'fifthbell-corner': { ...toRecord(stored['fifthbell-corner']), ...toRecord(stored['fifthbell-clock']) } }
      : stored;

  return {
    components,
    content: unnamed || has(CONTENT),
    clock: unnamed || has(CLOCKS) || has(['fifthbell-content']),
    logo: components.includes('toni-logo'),
    video,
    chyron,
    metadata,
  };
}
