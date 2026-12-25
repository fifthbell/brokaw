import { useEffect, useRef, useState } from 'react';
import type { RemoteTrack, RemoteTrackPublication, Room } from 'livekit-client';
import type { GuestLayer } from '../scene-layers.js';

const RETRY_MS = 5000;

interface PublicOutput {
  serverUrl: string;
  token: string;
}

/**
 * Alcántara's view-only way into a program's public output, which holds only the
 * guests on air (gaulatti/alcantara#905). Null where the program has none.
 */
async function publicOutput(apiOrigin: string, programId: string): Promise<PublicOutput | null> {
  const response = await fetch(`${apiOrigin}/webrtc/public-output-token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ programId }),
  });
  if (!response.ok) return null;
  const body = await response.json();
  return typeof body?.serverUrl === 'string' && typeof body?.token === 'string' ? body : null;
}

/** One guest slot of the program's public output. Draws nothing until that guest's picture arrives. */
export function GuestCameraLayer({
  apiOrigin,
  programId,
  layer,
  gain,
}: {
  apiOrigin: string;
  programId: string;
  layer: Pick<GuestLayer, 'slotNumber' | 'objectFit'>;
  gain: number;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [hasPicture, setHasPicture] = useState(false);

  useEffect(() => {
    let disposed = false;
    let room: Room | null = null;
    let retry: number | undefined;
    const trackName = `guest-slot-${layer.slotNumber}`;
    const again = () => {
      if (!disposed) retry = window.setTimeout(() => void connect(), RETRY_MS);
    };
    const connect = async () => {
      try {
        const output = await publicOutput(apiOrigin, programId);
        // No public output here: the layer stays empty, and is asked for again when the scene is next taken.
        if (!output || disposed) return;
        const livekit = await import('livekit-client');
        const joined = new livekit.Room({ adaptiveStream: false, dynacast: false });
        room = joined;
        joined.on(livekit.RoomEvent.TrackSubscribed, (track: RemoteTrack, publication: RemoteTrackPublication) => {
          if (publication.trackName !== trackName) return;
          if (track.kind === 'video') {
            track.attach(videoRef.current!);
            setHasPicture(true);
          } else track.attach(audioRef.current!);
        });
        joined.on(livekit.RoomEvent.TrackUnsubscribed, (track: RemoteTrack, publication: RemoteTrackPublication) => {
          if (publication.trackName !== trackName) return;
          track.detach();
          if (track.kind === 'video') setHasPicture(false);
        });
        joined.on(livekit.RoomEvent.Disconnected, () => {
          setHasPicture(false);
          again();
        });
        await joined.connect(output.serverUrl, output.token, { autoSubscribe: true });
        if (disposed) void joined.disconnect();
      } catch (error) {
        console.warn('[live-program] guest camera unavailable', error);
        again();
      }
    };
    void connect();
    return () => {
      disposed = true;
      window.clearTimeout(retry);
      void room?.disconnect();
      setHasPicture(false);
    };
  }, [apiOrigin, programId, layer.slotNumber]);

  useEffect(() => {
    const audio = audioRef.current!;
    audio.volume = Math.max(0, Math.min(1, gain));
    audio.muted = gain <= 0.0001;
  }, [gain]);

  return (
    <>
      <video
        ref={videoRef}
        data-layer='webrtc-guest'
        className='absolute inset-0 h-full w-full'
        style={{ objectFit: layer.objectFit, display: hasPicture ? 'block' : 'none' }}
        autoPlay
        muted
        playsInline
      />
      <audio ref={audioRef} autoPlay />
    </>
  );
}
