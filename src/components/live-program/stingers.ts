// The program's stinger videos, and the one a scene change plays.
export interface Stinger {
  videoUrl: string;
  cutPointMs: number;
}

export const STINGER_TRANSITION = 'webm-stinger';
const DEFAULT_CUT_POINT_MS = 1000;
/** How long the stinger stays over the new scene after the cut. */
export const STINGER_TAIL_MS = 2000;

/** The entries of `GET /program/:programId/stingers` that name a video. */
export function parseStingers(payload: unknown): Stinger[] {
  if (!Array.isArray(payload)) throw new Error('Program stingers are not a list');
  return payload.flatMap((entry) => {
    const videoUrl = typeof entry?.videoUrl === 'string' ? entry.videoUrl : '';
    if (!videoUrl) return [];
    const cut = entry.cutPointMs;
    return [{ videoUrl, cutPointMs: typeof cut === 'number' && cut >= 0 ? cut : DEFAULT_CUT_POINT_MS }];
  });
}

export async function fetchStingers(programEndpoint: string): Promise<Stinger[]> {
  const response = await fetch(`${programEndpoint}/stingers`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Program stingers failed: ${response.status}`);
  return parseStingers(await response.json());
}
