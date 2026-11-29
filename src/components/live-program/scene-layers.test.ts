import { describe, expect, it } from 'vitest';
import { resolveSceneLayers } from './scene-layers.js';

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
    expect(layers.chyron).toEqual({ text: 'Now', useMarquee: true, socialHandles: ['@a'] });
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
