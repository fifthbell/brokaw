import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ProgramAudioAttachment, ProgramAudioOutputPort } from '../audio-output-port.js';
import { WebrtcGuestSource } from '../webrtc-guest-source.js';
import { eventually, render } from './helpers.js';

const rooms = vi.hoisted(() => [] as Array<{ handlers: Record<string, (...args: unknown[]) => void>; connect: unknown; remoteParticipants: Map<string, unknown> }>);
vi.mock('livekit-client', () => {
  class Room {
    handlers: Record<string, (...args: unknown[]) => void> = {};
    remoteParticipants = new Map();
    connect = vi.fn(() => Promise.resolve());
    disconnect = vi.fn();
    constructor() { rooms.push(this); }
    on(event: string, handler: (...args: unknown[]) => void) { this.handlers[event] = handler; return this; }
  }
  return { Room, ConnectionState: { Connected: 'connected', Disconnected: 'disconnected' }, RoomEvent: {
    ConnectionStateChanged: 'connectionStateChanged', TrackSubscribed: 'trackSubscribed', TrackUnsubscribed: 'trackUnsubscribed',
    ParticipantConnected: 'participantConnected', ParticipantDisconnected: 'participantDisconnected', TrackMuted: 'trackMuted', TrackUnmuted: 'trackUnmuted',
  }, Track: { Kind: { Video: 'video', Audio: 'audio' } } };
});
afterEach(() => { rooms.length = 0; });
const credentials = () => Promise.resolve({ serverUrl: 'wss://rtc.example.test', token: 'token' });
const mediaTrack = { id: 'audio' } as MediaStreamTrack;
const track = { kind: 'audio', mediaStreamTrack: mediaTrack, attach: vi.fn(), detach: vi.fn() };
const guest = { identity: 'guest-a', metadata: '{"slotNumber":1}', trackPublications: new Map() };

function createPort(result: ProgramAudioAttachment | null = { setGain: vi.fn(), setPan: vi.fn(), detach: vi.fn() }) {
  const attachTrack = vi.fn(() => result);
  return { port: { attachTrack } as ProgramAudioOutputPort, attachTrack, attachment: result };
}
async function mount(props: Partial<Parameters<typeof WebrtcGuestSource>[0]>) {
  const view = await render(<WebrtcGuestSource getCredentials={credentials} {...props} />);
  await eventually(() => expect(rooms[0].connect).toHaveBeenCalled());
  await act(async () => rooms[0].handlers.trackSubscribed(track, {}, guest));
  return view;
}

it('attaches only received audio with current mix settings and detaches on track loss and unmount', async () => {
  const { port, attachTrack, attachment } = createPort();
  const view = await mount({ audioOutputPort: port, channelGain: 0.4, pan: -0.3 });
  expect(attachTrack).toHaveBeenCalledWith('program', mediaTrack, { gain: 0.4, pan: -0.3, mono: true });
  expect((view.container.querySelector('audio') as HTMLAudioElement).muted).toBe(true);
  await view.rerender(<WebrtcGuestSource getCredentials={credentials} audioOutputPort={port} channelGain={0.7} pan={0.2} />);
  expect(attachment?.setGain).toHaveBeenCalledWith(0.7);
  expect(attachment?.setPan).toHaveBeenCalledWith(0.2);
  await act(async () => rooms[0].handlers.trackUnsubscribed(track, {}, guest));
  expect(attachment?.detach).toHaveBeenCalled();
  const replacement = { ...track, mediaStreamTrack: { id: 'replacement' } as MediaStreamTrack };
  const nextAttachment = { setGain: vi.fn(), setPan: vi.fn(), detach: vi.fn() };
  attachTrack.mockReturnValueOnce(nextAttachment);
  await act(async () => rooms[0].handlers.trackSubscribed(replacement, {}, guest));
  expect(attachTrack).toHaveBeenLastCalledWith('program', replacement.mediaStreamTrack, { gain: 0.7, pan: 0.2, mono: true });
  await view.unmount();
  expect(nextAttachment.detach).toHaveBeenCalled();
});

it('never attaches suppressed audio', async () => {
  const { port, attachTrack } = createPort();
  const view = await mount({ audioOutputPort: port, suppressAudio: true });
  expect(attachTrack).not.toHaveBeenCalled();
  expect((view.container.querySelector('audio') as HTMLAudioElement).muted).toBe(true);
});

it('detaches and reattaches when the port or suppression setting changes', async () => {
  const first = createPort();
  const second = createPort();
  const view = await mount({ audioOutputPort: first.port });
  expect(first.attachTrack).toHaveBeenCalledTimes(1);
  await view.rerender(<WebrtcGuestSource getCredentials={credentials} audioOutputPort={second.port} />);
  expect(first.attachment?.detach).toHaveBeenCalledTimes(1);
  expect(second.attachTrack).toHaveBeenCalledWith('program', mediaTrack, { gain: 1, pan: 0, mono: true });
  await view.rerender(<WebrtcGuestSource getCredentials={credentials} audioOutputPort={second.port} suppressAudio />);
  expect(second.attachment?.detach).toHaveBeenCalledTimes(1);
  expect((view.container.querySelector('audio') as HTMLAudioElement).muted).toBe(true);
  await view.rerender(<WebrtcGuestSource getCredentials={credentials} audioOutputPort={second.port} />);
  expect(second.attachTrack).toHaveBeenCalledTimes(2);
});

it('does not attach when the received audio track has no MediaStreamTrack', async () => {
  const { port, attachTrack } = createPort();
  await mount({ audioOutputPort: port });
  const trackWithoutMedia = { ...track, mediaStreamTrack: undefined };
  await act(async () => rooms[0].handlers.trackSubscribed(trackWithoutMedia, {}, guest));
  expect(attachTrack).toHaveBeenCalledTimes(1);
});

it('detaches the previous track when a new track is subscribed directly', async () => {
  const { port, attachTrack, attachment } = createPort();
  const view = await mount({ audioOutputPort: port });
  const replacementAttachment = { setGain: vi.fn(), setPan: vi.fn(), detach: vi.fn() };
  attachTrack.mockReturnValueOnce(replacementAttachment);
  const replacement = { ...track, mediaStreamTrack: { id: 'replacement' } as MediaStreamTrack };
  await act(async () => rooms[0].handlers.trackSubscribed(replacement, {}, guest));
  expect(attachment?.detach).toHaveBeenCalledTimes(1);
  expect(attachTrack).toHaveBeenLastCalledWith('program', replacement.mediaStreamTrack, { gain: 1, pan: 0, mono: true });
  await view.unmount();
  expect(replacementAttachment.detach).toHaveBeenCalledTimes(1);
});

it('preserves a replacement attachment when the previous track unsubscribes late', async () => {
  const { port, attachTrack, attachment } = createPort();
  const view = await mount({ audioOutputPort: port });
  const replacementMediaTrack = { id: 'replacement' } as MediaStreamTrack;
  const replacementAttachment = { setGain: vi.fn(), setPan: vi.fn(), detach: vi.fn() };
  const replacement = { ...track, mediaStreamTrack: replacementMediaTrack };
  attachTrack.mockReturnValueOnce(replacementAttachment);

  await act(async () => rooms[0].handlers.trackSubscribed(replacement, {}, guest));
  expect(attachment?.detach).toHaveBeenCalledTimes(1);

  await act(async () => rooms[0].handlers.trackUnsubscribed(track, {}, guest));
  expect(replacementAttachment.detach).not.toHaveBeenCalled();
  expect(attachTrack).toHaveBeenCalledTimes(2);
  expect((view.container.querySelector('audio') as HTMLAudioElement).muted).toBe(true);

  await view.unmount();
  expect(replacementAttachment.detach).toHaveBeenCalledTimes(1);
});

it('preserves the active attachment when participant events refresh the same publication', async () => {
  const { port, attachTrack, attachment } = createPort();
  track.attach.mockClear();
  await mount({ audioOutputPort: port });
  const publication = { track, isMuted: false };
  guest.trackPublications.set('audio', publication);
  rooms[0].remoteParticipants.set(guest.identity, guest);

  await act(async () => rooms[0].handlers.participantConnected(guest));
  await act(async () => rooms[0].handlers.participantDisconnected(guest));

  expect(attachTrack).toHaveBeenCalledTimes(1);
  expect(attachment?.detach).not.toHaveBeenCalled();
  expect(track.attach).toHaveBeenCalledTimes(1);
});

it('falls back to element playback and panning when the port returns null', async () => {
  const { port, attachTrack } = createPort(null);
  const view = await mount({ audioOutputPort: port, pan: 0.4 });
  expect(attachTrack).toHaveBeenCalled();
  expect((view.container.querySelector('audio') as HTMLAudioElement).muted).toBe(false);
});

it('keeps element playback when no output port is provided', async () => {
  const view = await mount({ pan: 0.4 });
  expect((view.container.querySelector('audio') as HTMLAudioElement).muted).toBe(false);
});
