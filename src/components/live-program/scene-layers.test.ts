import { describe, expect, it } from 'vitest';
import { resolveSequenceLine, sequenceAdvances } from './chyron-sequence.js';
import { resolveSceneLayers } from './scene-layers.js';
import { parseStingers } from './stingers.js';

const scene = (componentType: string, metadata: Record<string, unknown> | null = null, chyronText: string | null = null) => ({
  id: 16,
  layout: { componentType },
  chyronText,
  metadata: metadata ? JSON.stringify(metadata) : null,
});

describe('resolveSceneLayers', () => {
  it('keeps the whole program for a scene that names no layer', () => {
    expect(resolveSceneLayers(null)).toMatchObject({ components: [], content: true, clock: true, logo: false, video: null, chyron: null });
    expect(resolveSceneLayers({ id: 1, layout: { componentType: '' } })).toMatchObject({ content: true, clock: true });
  });

  it('draws a camera scene: video and chyron, no program content, its own clock settings', () => {
    const layers = resolveSceneLayers(
      scene('fifthbell-clock, video-stream,toni-chyron', {
        'video-stream': { sourceUrl: 'https://x.example/a.m3u8', posterUrl: 'https://x.example/p.jpg', loop: true, showControls: true, objectFit: 'contain' },
        'toni-chyron': { text: 'Now', useMarquee: true, socialHandles: ['@a', 3] },
        'fifthbell-clock': { showWorldClocks: false },
        'fifthbell-corner': { showWorldClocks: true, worldClockWidthPx: 240 },
      }),
    );
    expect(layers.content).toBe(false);
    expect(layers.clock).toBe(true);
    expect(layers.video).toEqual({ sourceUrl: 'https://x.example/a.m3u8', posterUrl: 'https://x.example/p.jpg', loop: true, autoPlay: true, showControls: true, objectFit: 'contain' });
    expect(layers.chyron).toEqual({ text: 'Now', useMarquee: true, socialHandles: ['@a'], advances: false });
    expect(layers.metadata['fifthbell-corner']).toEqual({ showWorldClocks: false, worldClockWidthPx: 240 });
  });

  it('has no video without an address, and no clock or content for a bare video scene', () => {
    expect(resolveSceneLayers(scene('video-stream'))).toMatchObject({ video: null, content: false, clock: false, chyron: null });
    expect(resolveSceneLayers(scene('video-stream,toni-logo', { 'video-stream': { sourceUrl: 'https://x/v.mp4', autoPlay: false } }))).toMatchObject({
      logo: true,
      video: { autoPlay: false, loop: false, showControls: false, objectFit: 'cover' },
    });
  });

  it('takes the chyron from a selected sequence item, the stored text, then the scene', () => {
    const sequence = { activeItemId: 'b', items: [{ id: 'a', text: 'First' }, { id: 'b', text: 'Second' }] };
    const shown = (metadata: Record<string, unknown> | null, chyronText: string | null, override?: string) =>
      resolveSceneLayers(scene('toni-chyron', metadata, chyronText), override).chyron?.text;
    expect(shown({ 'toni-chyron': { contentMode: 'sequence', sequence, text: 'Stored' } }, 'Scene')).toBe('Second');
    expect(shown({ 'toni-chyron': { contentMode: 'sequence', sequence: {}, text: 'Stored' } }, 'Scene')).toBe('Stored');
    expect(shown({ 'fifthbell-chyron': { contentMode: 'text', sequence, text: 'Stored' } }, 'Scene')).toBe('Stored');
    expect(shown(null, 'Scene')).toBe('Scene');
    expect(shown(null, 'Scene', 'Live')).toBe('Live');
    expect(shown(null, null)).toBe('');
  });
});

describe('autoplaying chyron sequences', () => {
  const sequence = (extra: Record<string, unknown> = {}) => ({
    mode: 'autoplay',
    intervalMs: 1000,
    startedAt: 10_000,
    activeItemId: 'a',
    items: [
      { id: 'a', text: 'One' },
      { id: 'b', text: '  ', label: 'Two', useMarquee: true },
      { id: 'c', kind: 'sequence', sequence: { mode: 'manual', activeItemId: 'n', items: [{ id: 'n', text: 'Nested' }] } },
    ],
    ...extra,
  });
  const at = (now: number, extra: Record<string, unknown> = {}, startedAt = 0) =>
    resolveSceneLayers(scene('toni-chyron', { 'toni-chyron': { sequence: sequence(extra), text: 'Stored' } }), undefined, now, startedAt).chyron!;

  it('steps one item per interval, through nested sequences, and wraps', () => {
    expect(at(10_000)).toMatchObject({ text: 'One', advances: true });
    expect(at(11_000)).toMatchObject({ text: 'Two', useMarquee: true });
    expect(at(12_500).text).toBe('Nested');
    expect(at(13_000).text).toBe('One');
    expect(at(9_000).text).toBe('One');
  });

  it('holds the last item without looping, and uses the page start when the sequence has none', () => {
    expect(at(99_000, { loop: false }).text).toBe('Nested');
    expect(at(5_000, { startedAt: undefined, intervalMs: 10 }, 1_000).text).toBe('Two');
  });

  it('keeps still for a manual sequence, a chyron update and text mode', () => {
    expect(at(11_000, { mode: 'manual' })).toMatchObject({ text: 'One', advances: false });
    const props = { 'toni-chyron': { sequence: sequence(), text: 'Stored', contentMode: 'text' } };
    expect(resolveSceneLayers(scene('toni-chyron', props), undefined, 11_000).chyron).toMatchObject({ text: 'Stored', advances: false });
    expect(resolveSceneLayers(scene('toni-chyron', { 'toni-chyron': { sequence: sequence() } }), 'Live', 11_000).chyron).toMatchObject({ text: 'Live', advances: false });
    expect(resolveSceneLayers(scene('toni-chyron', { 'toni-chyron': { sequence: { items: [{}] }, text: 'Stored' } })).chyron?.text).toBe('Stored');
  });

  it('finds an advancing level inside a manual sequence, within a depth limit', () => {
    let deep: Record<string, unknown> = { mode: 'autoplay', items: [{ id: 'x', text: 'x' }, { id: 'y', text: 'y' }] };
    expect(sequenceAdvances({ mode: 'manual', items: [{ id: 'n', kind: 'sequence', sequence: deep }] })).toBe(true);
    for (let i = 0; i < 12; i += 1) deep = { mode: 'manual', activeItemId: 'n', items: [{ id: 'n', kind: 'sequence', sequence: deep }] };
    expect(sequenceAdvances(deep)).toBe(false);
    expect(resolveSequenceLine(deep, 0, 0)).toBeNull();
  });
});

describe('parseStingers', () => {
  it('keeps the entries with a video, with a default cut point', () => {
    expect(parseStingers([{ videoUrl: 'a.webm', cutPointMs: 400 }, { videoUrl: 'b.webm' }, { cutPointMs: 1 }, null])).toEqual([
      { videoUrl: 'a.webm', cutPointMs: 400 },
      { videoUrl: 'b.webm', cutPointMs: 1000 },
    ]);
    expect(() => parseStingers({})).toThrow('not a list');
  });
});

describe('guest camera layer', () => {
  it('reads the slot and fit, defaulting to slot 1 filled', () => {
    expect(resolveSceneLayers(scene('webrtc-guest', { 'webrtc-guest': { slotNumber: 3, objectFit: 'contain' } })).guest).toEqual({ slotNumber: 3, slotNumbers: [3], objectFit: 'contain' });
    expect(resolveSceneLayers(scene('webrtc-guest', { 'webrtc-guest': { slotNumber: 9 } })).guest).toEqual({ slotNumber: 1, slotNumbers: [1], objectFit: 'cover' });
    expect(resolveSceneLayers(scene('webrtc-guest', { 'webrtc-guest': { slotNumber: 2, slotNumbers: [4, 2, 4, 9, 1] } })).guest).toEqual({ slotNumber: 4, slotNumbers: [4, 2, 1], objectFit: 'cover' });
    expect(resolveSceneLayers(scene('toni-logo')).guest).toBeNull();
  });
});
