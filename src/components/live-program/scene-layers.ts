// What the on-air page draws for a scene, read from the scene's layout and metadata.
import { resolveSequenceLine, sequenceAdvances } from './chyron-sequence.js';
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

export interface GuestLayer {
  /** The first guest shown: the only one unless `slotNumbers` lists several. */
  slotNumber: number;
  /** Every guest the scene shows together, in the order they share the picture (one to six). */
  slotNumbers: number[];
  objectFit: 'cover' | 'contain';
}

export interface ChyronLayer {
  text: string;
  useMarquee: boolean;
  socialHandles?: string[];
  /** The text changes by itself: resolve the layers again as time passes. */
  advances: boolean;
}

export interface SceneLayers {
  /** The component types the layout names; empty when the scene names none. */
  components: string[];
  content: boolean;
  clock: boolean;
  logo: boolean;
  video: VideoLayer | null;
  guest: GuestLayer | null;
  chyron: ChyronLayer | null;
  /** The scene metadata, with a `fifthbell-clock` layout's clock settings applied. */
  metadata: Record<string, unknown>;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * `chyronOverride` is the text of a `chyron_update` received for this scene; it
 * wins over what the scene stored. `now` and `startedAt` place an autoplaying
 * chyron sequence in time.
 */
export function resolveSceneLayers(scene: Scene | null, chyronOverride?: string, now = Date.now(), startedAt = now): SceneLayers {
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

  const guestProps = toRecord(stored['webrtc-guest']);
  const slot = guestProps.slotNumber;
  // Alcántara reads the same props the same way (sceneGuestSlots): the list when it has one, else the single slot.
  const together = Array.isArray(guestProps.slotNumbers)
    ? guestProps.slotNumbers.filter((n, i, all): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 6 && all.indexOf(n) === i)
    : [];
  const guestSlots = together.length ? together : [typeof slot === 'number' && slot >= 1 && slot <= 6 ? slot : 1];
  const guest: GuestLayer | null = components.includes('webrtc-guest')
    ? {
        slotNumber: guestSlots[0],
        slotNumbers: guestSlots,
        objectFit: guestProps.objectFit === 'contain' ? 'contain' : 'cover',
      }
    : null;

  let chyron: ChyronLayer | null = null;
  if (has(CHYRONS)) {
    const props = { ...toRecord(stored['toni-chyron']), ...toRecord(stored['fifthbell-chyron']) };
    // Without a content mode, a scene that has a sequence shows it.
    const sequenced = props.contentMode !== 'text' && chyronOverride === undefined;
    const line = sequenced ? resolveSequenceLine(props.sequence, now, startedAt) : null;
    const shown = chyronOverride ?? (line?.text || text(props.text) || text(scene?.chyronText));
    const handles = Array.isArray(props.socialHandles) ? props.socialHandles.filter((h): h is string => typeof h === 'string') : undefined;
    chyron = {
      text: shown,
      useMarquee: line ? line.useMarquee : props.useMarquee === true,
      advances: sequenced && sequenceAdvances(props.sequence),
      ...(handles ? { socialHandles: handles } : {}),
    };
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
    guest,
    chyron,
    metadata,
  };
}
