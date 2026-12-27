import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LiveProgram from './LiveProgram.js';
import { RadioStream, RADIO_RETRY_MAX_MS, RADIO_STALL_MS, type RadioStreamProps } from './components/RadioStream.js';
import { extractConfigFromMetadata } from './live-program-config.js';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const URL_A = 'https://radio.example/live';
let container: HTMLDivElement;
let root: Root;
let play: ReturnType<typeof vi.spyOn>;
let pause: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-26T12:30:00Z') });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  for (const method of ['warn', 'error', 'log'] as const) vi.spyOn(console, method).mockImplementation(() => {});
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const radio = () => container.querySelector<HTMLAudioElement>('[data-layer="radio-stream"]');
const card = () => container.querySelector<HTMLElement>('[data-layer="radio-card"]');
const fire = (type: string, target: Element = radio()!) => act(async () => void target.dispatchEvent(new Event(type)));
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

describe('RadioStream', () => {
  const props: RadioStreamProps = { url: URL_A, gain: 1, name: 'Station', origin: 'Place', language: 'en', showCard: true, cardBottomPx: 18 };
  const render = (overrides: Partial<RadioStreamProps> = {}) => act(async () => root.render(<RadioStream {...props} {...overrides} />));

  it('credits the station only while the stream is really playing', async () => {
    await render();
    expect(radio()!.getAttribute('src')).toBe(URL_A);
    expect(card()).toBeNull();
    await fire('timeupdate');
    expect(card()!.textContent).toBe('Live audioStationPlace');
    expect(card()!.style.bottom).toBe('18px');
    await render({ language: 'es', origin: '' });
    expect(card()!.textContent).toBe('Audio en vivoStation');
    await render({ showCard: false });
    expect(card()).toBeNull();
    await render({ name: '' });
    expect(card()).toBeNull();
  });

  it('follows the gain without opening the stream again', async () => {
    await render({ gain: 0.4 });
    expect(radio()!.volume).toBeCloseTo(0.4);
    await render({ gain: 0 });
    expect(radio()!.muted).toBe(true);
    await render({ gain: 1 });
    expect(radio()!.muted).toBe(false);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it.each(['error', 'ended'])('opens the stream again after %s, waiting longer each time', async (event) => {
    await render();
    await fire('timeupdate');
    await fire(event);
    await fire(event);
    expect(card()).toBeNull();
    expect(radio()!.hasAttribute('src')).toBe(false);
    await fire('timeupdate');
    expect(card()).toBeNull();
    await wait(2999);
    expect(play).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(play).toHaveBeenCalledTimes(2);
    expect(radio()!.getAttribute('src')).toBe(URL_A);
    await fire(event);
    await wait(5999);
    expect(play).toHaveBeenCalledTimes(2);
    await wait(1);
    expect(play).toHaveBeenCalledTimes(3);
    for (let i = 0; i < 4; i += 1) {
      await fire(event);
      await wait(RADIO_RETRY_MAX_MS);
    }
    expect(play).toHaveBeenCalledTimes(7);
    // Playing again resets the wait.
    await fire('timeupdate');
    await fire(event);
    await wait(3000);
    expect(play).toHaveBeenCalledTimes(8);
  });

  it('treats a stream that stops advancing as dead', async () => {
    await render();
    await fire('timeupdate');
    await wait(RADIO_STALL_MS);
    expect(card()).toBeNull();
    await wait(3000);
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('keeps trying when playback is refused, but not when it was only interrupted', async () => {
    play.mockRejectedValueOnce(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }));
    play.mockRejectedValueOnce(new Error('unsupported'));
    play.mockRejectedValueOnce(Object.assign(new Error('interrupted'), { name: 'AbortError' }));
    await render();
    expect(console.warn).toHaveBeenLastCalledWith(expect.stringContaining('blocked by the autoplay policy'));
    await wait(3000);
    expect(console.warn).toHaveBeenLastCalledWith(expect.stringContaining('did not start'));
    await wait(6000);
    expect(play).toHaveBeenCalledTimes(3);
    expect(console.warn).toHaveBeenCalledTimes(2);
  });

  it('releases the stream on a change of address and on unmount', async () => {
    await render();
    await render({ url: 'https://radio.example/other' });
    expect(radio()!.getAttribute('src')).toBe('https://radio.example/other');
    const element = radio()!;
    await fire('error');
    pause.mockClear();
    await act(async () => root.unmount());
    expect(pause).toHaveBeenCalled();
    expect(element.hasAttribute('src')).toBe(false);
    await wait(60000);
    expect(play).toHaveBeenCalledTimes(2);
    root = createRoot(container);
  });
});

describe('radio settings', () => {
  it('is off by default and accepts only https addresses', () => {
    expect(extractConfigFromMetadata({})).toMatchObject({ radioStreamUrl: '', radioStreamVolume: 1, radioStreamName: '', radioStreamOrigin: '' });
    for (const radioStreamUrl of ['http://radio.example/live', 'javascript:alert(1)', '/live', 7]) {
      expect(extractConfigFromMetadata({ fifthbell: { radioStreamUrl } }).radioStreamUrl).toBe('');
    }
    expect(
      extractConfigFromMetadata({ fifthbell: { radioStreamUrl: ` ${URL_A} `, radioStreamVolume: 4, radioStreamName: ' Station ', radioStreamOrigin: ' Place ' } }),
    ).toMatchObject({ radioStreamUrl: URL_A, radioStreamVolume: 1, radioStreamName: 'Station', radioStreamOrigin: 'Place' });
  });
});

describe('LiveProgram with a radio stream', () => {
  let stream: ReadableStreamDefaultController<Uint8Array>;
  let version = 1;
  const settings = { radioStreamUrl: URL_A, radioStreamVolume: 0.5, radioStreamName: 'Station', showCallsignTake: false, languageRotation: ['en'] };
  const scene = (id: number, componentType: string, metadata: Record<string, unknown>) => ({ id, layout: { componentType }, chyronText: null, metadata: JSON.stringify(metadata) });
  const send = (event: Record<string, unknown>) =>
    act(async () => {
      stream.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ programId: 'fifthbell', ...event })}\n\n`));
      await vi.advanceTimersByTimeAsync(20);
    });
  const take = (next: ReturnType<typeof scene>) => {
    version += 1;
    return send({ type: 'scene_change', version, state: { programId: 'fifthbell', version, activeSceneId: next.id, activeScene: next, fadeToBlack: false } });
  };
  const start = async (first: ReturnType<typeof scene>) => {
    version = 1;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.endsWith('/state')) return Response.json({ programId: 'fifthbell', version, activeSceneId: first.id, activeScene: first, fadeToBlack: false });
        if (url.endsWith('/program/fifthbell/events')) {
          return new Response(new ReadableStream<Uint8Array>({ start: (controller) => void (stream = controller) }), { headers: { 'Content-Type': 'text/event-stream' } });
        }
        return new Response(null, { status: 503 });
      }),
    );
    await act(async () => root.render(<LiveProgram programId='fifthbell' apiBaseUrl='https://api.example' />));
    await wait(50);
  };

  it('plays under the scene, follows the mixer, ducks for the pipes and fades to black', async () => {
    await start(scene(1, 'fifthbell-content,fifthbell-marquee,toni-clock', { fifthbell: settings }));
    expect(radio()!.volume).toBeCloseTo(0.5);
    await fire('timeupdate');
    expect(card()!.style.bottom).toBe('18px');
    await send({ type: 'audio_bus_update', settings: { mixerSettings: { streamMasterVolume: 0.5 } } });
    expect(radio()!.volume).toBeCloseTo(0.25);
    const pipes = container.querySelector('audio[preload="auto"]')!;
    await fire('playing', pipes);
    expect(radio()!.volume).toBeCloseTo(0.05);
    await fire('ended', pipes);
    expect(radio()!.volume).toBeCloseTo(0.25);
    await fire('playing', pipes);
    await fire('pause', pipes);
    await send({ type: 'audio_bus_update', settings: { mixerSettings: { streamMuted: true } } });
    expect(radio()!.muted).toBe(true);
    await send({ type: 'audio_bus_update', settings: {} });
    expect(radio()!.volume).toBeCloseTo(0.5);
    await send({ type: 'fade_to_black', active: true });
    expect(radio()!.muted).toBe(true);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('keeps one connection across scenes with the same stream, and stops without one', async () => {
    await start(scene(1, 'fifthbell-content', { fifthbell: settings }));
    await fire('timeupdate');
    const element = radio();
    await take(scene(2, 'fifthbell-content,fifthbell-marquee', { fifthbell: { ...settings, showMarquee: true } }));
    expect(radio()).toBe(element);
    expect(play).toHaveBeenCalledTimes(1);
    expect(card()!.style.bottom).toBe('112px');
    await take(scene(3, 'fifthbell-content,toni-chyron', { fifthbell: settings }));
    expect(radio()).toBe(element);
    expect(card()).toBeNull();
    // A video scene that still carries the settings has its own sound.
    await take(scene(4, 'video-stream', { fifthbell: settings }));
    expect(radio()).toBeNull();
    await take(scene(5, 'fifthbell-content', { fifthbell: { ...settings, radioStreamUrl: '' } }));
    expect(radio()).toBeNull();
  });

  it('plays in a host that passes the scene metadata, at the host gain', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })));
    await act(async () => root.render(<LiveProgram embedded sceneMetadata={{ fifthbell: settings }} activeComponents={['fifthbell-content']} masterGain={0.5} />));
    await wait(50);
    expect(radio()!.volume).toBeCloseTo(0.25);
  });
});
