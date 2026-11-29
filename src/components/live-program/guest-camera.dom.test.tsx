import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GuestCameraLayer } from './components/GuestCameraLayer.js';

const livekit = vi.hoisted(() => {
  const rooms: Array<{
    handlers: Record<string, (...args: unknown[]) => void>;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];
  return { rooms, connect: async () => {} };
});
vi.mock('livekit-client', () => ({
  RoomEvent: { TrackSubscribed: 'on', TrackUnsubscribed: 'off', Disconnected: 'gone' },
  Room: class {
    handlers: Record<string, (...args: unknown[]) => void> = {};
    connect = vi.fn(() => livekit.connect());
    disconnect = vi.fn(async () => {});
    constructor() {
      livekit.rooms.push(this);
    }
    on(event: string, handler: (...args: unknown[]) => void) {
      this.handlers[event] = handler;
    }
  },
}));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let respond: () => Response;
const requests: Array<{ url: string; body: string }> = [];

beforeEach(() => {
  livekit.rooms.length = 0;
  livekit.connect = async () => {};
  requests.length = 0;
  respond = () => Response.json({ serverUrl: 'wss://x.example', token: 't' });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      requests.push({ url: String(input), body: String(init?.body) });
      return respond();
    }),
  );
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const render = async (gain = 1) => {
  await act(async () =>
    root.render(<GuestCameraLayer apiOrigin='https://api.example' programId='fifthbell' layer={{ slotNumber: 2, objectFit: 'cover' }} gain={gain} />),
  );
  for (let i = 0; i < 5; i += 1) await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
};
const video = () => container.querySelector('video')!;
const track = (kind: string) => ({ kind, attach: vi.fn(), detach: vi.fn() });

describe('GuestCameraLayer', () => {
  it('joins the public output and draws only its own slot', async () => {
    await render();
    expect(requests).toEqual([{ url: 'https://api.example/webrtc/public-output-token', body: '{"programId":"fifthbell"}' }]);
    const room = livekit.rooms[0];
    expect(room.connect).toHaveBeenCalledWith('wss://x.example', 't', { autoSubscribe: true });
    expect(video().style.display).toBe('none');

    const other = track('video');
    act(() => room.handlers.on(other, { trackName: 'guest-slot-1' }));
    act(() => room.handlers.off(other, { trackName: 'guest-slot-1' }));
    expect(other.attach).not.toHaveBeenCalled();
    const picture = track('video');
    const sound = track('audio');
    act(() => room.handlers.on(picture, { trackName: 'guest-slot-2' }));
    act(() => room.handlers.on(sound, { trackName: 'guest-slot-2' }));
    expect(video().style.display).toBe('block');
    expect(sound.attach).toHaveBeenCalled();
    act(() => room.handlers.off(sound, { trackName: 'guest-slot-2' }));
    expect(video().style.display).toBe('block');
    act(() => room.handlers.off(picture, { trackName: 'guest-slot-2' }));
    expect(video().style.display).toBe('none');

    await render(0);
    expect(container.querySelector('audio')!.muted).toBe(true);
    act(() => root.unmount());
    expect(room.disconnect).toHaveBeenCalled();
    root = createRoot(container);
  });

  it.each([
    ['the endpoint is missing', () => new Response(null, { status: 404 })],
    ['the answer carries no token', () => Response.json({ serverUrl: 'wss://x.example' })],
  ])('stays empty when %s', async (_name, answer) => {
    respond = answer;
    await render();
    expect(livekit.rooms).toHaveLength(0);
    expect(video().style.display).toBe('none');
  });

  it('tries again after a failed join and after being disconnected', async () => {
    vi.useFakeTimers();
    livekit.connect = async () => {
      throw new Error('unreachable');
    };
    await act(async () => root.render(<GuestCameraLayer apiOrigin='https://api.example' programId='fifthbell' layer={{ slotNumber: 2, objectFit: 'cover' }} gain={1} />));
    await act(async () => vi.advanceTimersByTimeAsync(0));
    expect(console.warn).toHaveBeenCalledWith('[live-program] guest camera unavailable', expect.any(Error));
    livekit.connect = async () => {};
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(livekit.rooms).toHaveLength(2);
    act(() => livekit.rooms[1].handlers.gone());
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(livekit.rooms).toHaveLength(3);
  });

  it('leaves a room it finished joining after the scene changed', async () => {
    let finish!: () => void;
    livekit.connect = () => new Promise<void>((resolve) => (finish = resolve));
    await render();
    const room = livekit.rooms[0];
    act(() => root.unmount());
    room.disconnect.mockClear();
    await act(async () => finish());
    expect(room.disconnect).toHaveBeenCalled();
    // A disconnect after the layer is gone schedules nothing.
    act(() => room.handlers.gone());
    root = createRoot(container);
  });
});
