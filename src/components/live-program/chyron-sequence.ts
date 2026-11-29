// The text a chyron sequence shows at a given moment, as Alcántara's program page resolves it.
import { toRecord } from './live-program-config.js';

const MAX_DEPTH = 8;
const DEFAULT_INTERVAL_MS = 4000;
const MIN_INTERVAL_MS = 500;

export interface ChyronLine {
  text: string;
  useMarquee: boolean;
}

const finite = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** Whether any level of the sequence moves on by itself. */
export function sequenceAdvances(sequence: unknown, depth = 0): boolean {
  const { mode, items } = toRecord(sequence);
  if (depth > MAX_DEPTH || !Array.isArray(items)) return false;
  if (mode === 'autoplay' && items.length > 1) return true;
  return items.some((item) => sequenceAdvances(toRecord(item).sequence, depth + 1));
}

/**
 * The line a sequence shows at `now`: the selected item in manual mode; in
 * autoplay one step per interval from the selected item, counted from
 * `startedAt` (or `fallbackStart` when the sequence has none).
 */
export function resolveSequenceLine(sequence: unknown, now: number, fallbackStart: number, depth = 0): ChyronLine | null {
  const record = toRecord(sequence);
  const items = Array.isArray(record.items) ? record.items.map(toRecord).filter((item) => Object.keys(item).length > 0) : [];
  if (depth > MAX_DEPTH || items.length === 0) return null;
  let index = Math.max(0, items.findIndex((item) => item.id === record.activeItemId));
  if (record.mode === 'autoplay') {
    const interval = finite(record.intervalMs);
    const step = interval !== null && interval >= MIN_INTERVAL_MS ? Math.floor(interval) : DEFAULT_INTERVAL_MS;
    index += Math.max(0, Math.floor((now - (finite(record.startedAt) ?? fallbackStart)) / step));
    index = record.loop === false ? Math.min(index, items.length - 1) : index % items.length;
  }
  const item = items[index];
  if (item.kind === 'sequence') return resolveSequenceLine(item.sequence, now, fallbackStart, depth + 1);
  const label = typeof item.label === 'string' ? item.label : '';
  const text = typeof item.text === 'string' && item.text.trim() ? item.text : label;
  return { text, useMarquee: Boolean(item.useMarquee) };
}
