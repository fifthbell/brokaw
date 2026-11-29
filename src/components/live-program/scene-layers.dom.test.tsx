import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LiveProgram from './LiveProgram.js';
import { VideoLayerView } from './components/VideoLayerView.js';
import type { VideoLayer } from './scene-layers.js';

const hls = vi.hoisted(() => {
  const players: Array<{
    handlers: Record<string, (...args: unknown[]) => void>;
    loadSource: ReturnType<typeof vi.fn>;
    attachMedia: ReturnType<typeof vi.fn>;
    recoverMediaError: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  }> = [];
  return { players, supported: true };
});
vi.mock('hls.js', () => ({
  default: class {
    static isSupported = () => hls.supported;
    static Events = { MANIFEST_PARSED: 'parsed', ERROR: 'error' };
    static ErrorTypes = { MEDIA_ERROR: 'media' };
    handlers: Record<string, (...args: unknown[]) => void> = {};
    loadSource = vi.fn();
    attachMedia = vi.fn();
    recoverMediaError = vi.fn();
    destroy = vi.fn();
    constructor() {
      hls.players.push(this);
    }
    on(event: string, handler: (...args: unknown[]) => void) {
      this.handlers[event] = handler;
    }
  },
}));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let play: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  hls.players.length = 0;
  hls.supported = true;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const layer = (overrides: Partial<VideoLayer> = {}): VideoLayer => ({
  sourceUrl: 'https://x.example/live.m3u8',
  loop: false,
  autoPlay: true,
  showControls: false,
  objectFit: 'cover',
  ...overrides,
});
const render = (element: React.ReactElement) => act(async () => root.render(element));
const video = () => container.querySelector('video')!;

describe('VideoLayerView', () => {
  it('plays HLS through hls.js, muted at zero gain, and releases it', async () => {
    await render(<VideoLayerView layer={layer()} gain={1} />);
    const player = hls.players[0];
    expect(player.loadSource).toHaveBeenCalledWith('https://x.example/live.m3u8');
    await act(async () => player.handlers.parsed());
    expect(play).toHaveBeenCalledTimes(1);
    await render(<VideoLayerView layer={layer()} gain={0} />);
    expect(video().muted).toBe(true);
    await render(<VideoLayerView layer={layer({ sourceUrl: 'https://x.example/clip.mp4' })} gain={1} />);
    expect(player.destroy).toHaveBeenCalled();
    expect(video().getAttribute('src')).toBe('https://x.example/clip.mp4');
  });

  it('recovers a media error and reloads after any other fatal one', async () => {
    vi.useFakeTimers();
    await render(<VideoLayerView layer={layer()} gain={1} />);
    const player = hls.players[0];
    player.handlers.error('error', { fatal: false });
    player.handlers.error('error', { fatal: true, type: 'media', details: 'buffer' });
    expect(player.recoverMediaError).toHaveBeenCalledTimes(1);
    player.handlers.error('error', { fatal: true, type: 'network', details: 'manifest' });
    vi.advanceTimersByTime(3000);
    expect(player.loadSource).toHaveBeenCalledTimes(2);
  });

  it('falls back to muted playback when sound is blocked, and says when it cannot start', async () => {
    hls.supported = false;
    play.mockRejectedValue(new Error('NotAllowedError'));
    await render(<VideoLayerView layer={layer()} gain={1} />);
    await act(async () => {});
    expect(play).toHaveBeenCalledTimes(2);
    expect(console.warn).toHaveBeenCalledWith('[live-program] video did not start', expect.any(Error));
  });

  it('does not start a video that is not set to autoplay', async () => {
    await render(<VideoLayerView layer={layer({ sourceUrl: 'https://x.example/clip.mp4', autoPlay: false })} gain={1} />);
    expect(play).not.toHaveBeenCalled();
  });
});

const cameraScene = {
  id: 16,
  layout: { componentType: 'fifthbell-clock,video-stream,toni-chyron,toni-logo' },
  chyronText: 'From the scene',
  metadata: JSON.stringify({
    'video-stream': { sourceUrl: 'https://x.example/live.m3u8' },
    'toni-chyron': { text: 'Stored text' },
    'fifthbell-clock': { showWorldClocks: false },
  }),
};

describe('LiveProgram on its own page', () => {
  it('draws the scene on air, follows chyron updates and fades to black', async () => {
    let send!: (message: unknown) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.endsWith('/state'))
          return Response.json({ activeSceneId: 16, version: 1, fadeToBlack: false, stingers: [], activeScene: cameraScene, stagedScene: null });
        if (url.endsWith('/events')) {
          const body = new ReadableStream<Uint8Array>({
            start(controller) {
              send = (message) => controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(message)}\n\n`));
            },
          });
          return new Response(body);
        }
        return new Response('down', { status: 500 });
      }),
    );
    const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)));
    await render(<LiveProgram programId='fifthbell' apiBaseUrl='https://api.example' />);
    for (let i = 0; i < 20 && !(video() && send); i += 1) await settle();
    expect(video()).toBeTruthy();
    expect(container.textContent).toContain('Stored text');
    expect(container.querySelector('.toni-logo-image')?.getAttribute('src')).toBe('./fifthbell/images/fifthbell.png');
    const fade = () => container.querySelector('[data-layer="fade-to-black"]')!;
    expect(fade().getAttribute('data-active')).toBe('false');

    await act(async () => send({ type: 'chyron_update', sceneId: 16, chyronText: 'Updated live' }));
    // The chyron crossfades for 300 ms before it shows the new text.
    await act(async () => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(container.textContent).toContain('Updated live');

    await act(async () => send({ type: 'instant_play', instant: { audioUrl: 'https://x.example/i.mp3', name: 'hit' } }));
    await act(async () => send({ type: 'fade_to_black', active: true, version: 2 }));
    await settle();
    expect(fade().getAttribute('data-active')).toBe('true');
    // Above every layer, the chyron's 1000 included.
    expect(Number((fade() as HTMLElement).style.zIndex)).toBeGreaterThan(1000);
    expect(video().muted).toBe(true);

    await act(async () => send({ type: 'chyron_update', scene: { id: 16 } }));
    await act(async () => send({ type: 'fade_to_black', active: false }));
    await settle();
    expect(fade().getAttribute('data-active')).toBe('false');
    expect(video().muted).toBe(false);
  });

  it('plays the program stinger over a take and advances an autoplay chyron', async () => {
    let send: ((message: unknown) => void) | undefined;
    let stingerStatus = 200;
    const scene = (id: number) => ({
      id,
      layout: { componentType: 'toni-chyron' },
      chyronText: '',
      metadata: JSON.stringify({
        'toni-chyron': { sequence: { mode: 'autoplay', intervalMs: 1500, items: [{ id: 'a', text: `First ${id}` }, { id: 'b', text: `Second ${id}` }] } },
      }),
    });
    const state = (id: number, version: number) => ({ activeSceneId: id, version, fadeToBlack: false, stingers: [], activeScene: scene(id), stagedScene: null });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.endsWith('/state')) return Response.json(state(1, 1));
        if (url.endsWith('/stingers'))
          return stingerStatus === 200 ? Response.json([{ videoUrl: 'https://x.example/s.webm', cutPointMs: 200 }]) : new Response(null, { status: stingerStatus });
        if (url.endsWith('/events'))
          return new Response(
            new ReadableStream<Uint8Array>({
              start(controller) {
                send = (message) => controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(message)}\n\n`));
              },
            }),
          );
        return new Response('down', { status: 500 });
      }),
    );
    // In short steps, so renders and the effects they start are flushed as time passes.
    const wait = async (ms: number) => {
      for (let passed = 0; passed < ms; passed += 100) await act(async () => new Promise((resolve) => setTimeout(resolve, 100)));
    };
    await render(<LiveProgram programId='fifthbell' apiBaseUrl='https://api.example' />);
    for (let i = 0; i < 40 && !(send && container.textContent?.includes('First 1')); i += 1) await wait(30);
    expect(container.textContent).toContain('First 1');
    await wait(1900);
    expect(container.textContent).toContain('Second 1');

    stingerStatus = 503;
    await act(async () => send!({ type: 'program_stingers_changed', version: 2, state: state(1, 2) }));
    await wait(30);
    expect(console.warn).toHaveBeenCalledWith('[live-program] stingers unavailable', expect.any(Error));

    const stingerVideo = () => container.querySelector('[data-layer="stinger"]');
    await act(async () => send!({ type: 'scene_change', version: 3, transitionId: 'webm-stinger', state: state(2, 3) }));
    await wait(30);
    expect(stingerVideo()?.getAttribute('src')).toBe('https://x.example/s.webm');
    expect(container.textContent).not.toMatch(/(First|Second) 2/);
    await wait(700);
    expect(container.textContent).toMatch(/(First|Second) 2/);
    await wait(1800);
    expect(stingerVideo()).toBeNull();

    await act(async () => send!({ type: 'scene_change', version: 4, transitionId: 'cut', state: state(1, 4) }));
    await wait(400);
    expect(stingerVideo()).toBeNull();
  }, 20_000);

  it('asks the public output for a guest camera scene and stays black without one', async () => {
    const asked: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.endsWith('/state'))
          return Response.json({
            activeSceneId: 5,
            version: 1,
            activeScene: { id: 5, layout: { componentType: 'webrtc-guest' }, chyronText: '', metadata: '{}' },
            stagedScene: null,
          });
        if (url.endsWith('/events')) return new Response(new ReadableStream<Uint8Array>({}));
        if (url.endsWith('/public-output-token')) {
          asked.push(url);
          return new Response(null, { status: 404 });
        }
        return new Response('down', { status: 500 });
      }),
    );
    await render(<LiveProgram programId='fifthbell' apiBaseUrl='https://api.example/program/fifthbell' />);
    const guest = () => container.querySelector('[data-layer="webrtc-guest"]');
    for (let i = 0; i < 40 && !(guest() && asked.length); i += 1) await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(asked).toContain('https://api.example/webrtc/public-output-token');
    expect((guest() as HTMLElement).style.display).toBe('none');
  });
});
