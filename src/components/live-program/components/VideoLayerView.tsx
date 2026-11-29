import { useEffect, useRef } from 'react';
import Hls from 'hls.js';
import type { VideoLayer } from '../scene-layers.js';

const isHls = (url: string) => /\.m3u8(\?|$)/i.test(url);

/** A scene's video stream, full frame. `gain` is the program output: 0 is silent. */
export function VideoLayerView({ layer, gain }: { layer: VideoLayer; gain: number }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current!;
    let hls: Hls | null = null;
    const start = () => {
      if (!layer.autoPlay) return;
      void Promise.resolve(video.play()).catch(() => {
        // A browser without a user gesture only plays muted; the picture still goes out.
        console.warn('[live-program] video plays muted: the browser blocked sound');
        video.muted = true;
        void Promise.resolve(video.play()).catch((error) => console.warn('[live-program] video did not start', error));
      });
    };

    if (isHls(layer.sourceUrl) && Hls.isSupported()) {
      const player = new Hls();
      hls = player;
      player.on(Hls.Events.MANIFEST_PARSED, start);
      player.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        console.warn('[live-program] video stream failed, retrying', data.details);
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) player.recoverMediaError();
        else window.setTimeout(() => hls === player && player.loadSource(layer.sourceUrl), 3000);
      });
      player.loadSource(layer.sourceUrl);
      player.attachMedia(video);
    } else {
      video.src = layer.sourceUrl;
      start();
    }

    return () => {
      hls?.destroy();
      hls = null;
      video.removeAttribute('src');
    };
  }, [layer.sourceUrl, layer.autoPlay]);

  useEffect(() => {
    const video = videoRef.current!;
    video.volume = Math.max(0, Math.min(1, gain));
    // Never unmutes a video the browser forced to start muted until the output changes.
    video.muted = gain <= 0.0001;
  }, [gain]);

  return (
    <video
      ref={videoRef}
      data-layer='video-stream'
      className='absolute inset-0 h-full w-full bg-black'
      style={{ objectFit: layer.objectFit }}
      poster={layer.posterUrl}
      loop={layer.loop}
      controls={layer.showControls}
      playsInline
    />
  );
}
