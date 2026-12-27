import { useEffect, useRef, useState } from 'react';
import { Radio } from 'lucide-react';
import { t, type SupportedLanguage } from '../i18n.js';

export const RADIO_RETRY_MIN_MS = 3000;
export const RADIO_RETRY_MAX_MS = 30000;
/** No playback progress for this long means the stream is dead, whatever the element reports. */
export const RADIO_STALL_MS = 15000;

export interface RadioStreamProps {
  url: string;
  /** The output level, 0...1; at silence the element is muted and keeps playing. */
  gain: number;
  /** The station shown on the card; without a name there is no card. */
  name?: string;
  /** Where the station is, e.g. a country. */
  origin?: string;
  language: SupportedLanguage;
  showCard: boolean;
  /** Distance of the card from the bottom of the 1080-line stage. */
  cardBottomPx: number;
}

/**
 * A live radio stream under the program, with a small on-air credit while it is
 * really playing. A stream that fails, ends or stops advancing is opened again
 * at its live edge; the picture never waits for it.
 */
export function RadioStream({ url, gain, name, origin, language, showCard, cardBottomPx }: RadioStreamProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const audio = audioRef.current!;
    let retryTimer: number | undefined;
    let watchdog: number | undefined;
    let attempt = 0;
    let closed = false;

    const release = () => {
      window.clearTimeout(watchdog);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    };
    const retry = (reason: string) => {
      if (closed || retryTimer !== undefined) return;
      const delay = Math.min(RADIO_RETRY_MAX_MS, RADIO_RETRY_MIN_MS * 2 ** attempt);
      attempt += 1;
      console.warn(`[live-program] radio stream ${reason}, retrying in ${delay} ms`);
      setPlaying(false);
      retryTimer = window.setTimeout(connect, delay);
      release();
    };
    const watch = () => {
      window.clearTimeout(watchdog);
      watchdog = window.setTimeout(() => retry('stalled'), RADIO_STALL_MS);
    };
    function connect() {
      retryTimer = undefined;
      watch();
      // Setting the source again opens a new connection, so playback resumes live.
      audio.src = url;
      void audio.play().catch((error: unknown) => {
        // A newer load or the cleanup interrupted this play; it is not a failure.
        if ((error as { name?: string } | null)?.name === 'AbortError') return;
        retry((error as { name?: string } | null)?.name === 'NotAllowedError' ? 'blocked by the autoplay policy' : 'did not start');
      });
    }
    const onProgress = () => {
      if (retryTimer !== undefined) return;
      attempt = 0;
      setPlaying(true);
      watch();
    };
    const onError = () => retry('failed');
    const onEnded = () => retry('ended');

    audio.addEventListener('timeupdate', onProgress);
    audio.addEventListener('error', onError);
    audio.addEventListener('ended', onEnded);
    connect();

    return () => {
      closed = true;
      window.clearTimeout(retryTimer);
      audio.removeEventListener('timeupdate', onProgress);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('ended', onEnded);
      release();
      setPlaying(false);
    };
  }, [url]);

  useEffect(() => {
    const audio = audioRef.current!;
    audio.volume = Math.max(0, Math.min(1, gain));
    audio.muted = gain <= 0.0001;
  }, [gain]);

  return (
    <>
      <audio ref={audioRef} data-layer='radio-stream' preload='none' />
      {showCard && playing && name ? (
        <div data-layer='radio-card' className='absolute right-24 z-50' style={{ bottom: `${cardBottomPx}px` }}>
          <div className='animate-slide-up flex h-[60px] items-stretch whitespace-nowrap font-encode text-white shadow-2xl'>
            <div className='flex w-[60px] items-center justify-center bg-[#b21100]'>
              <Radio size={32} strokeWidth={2.2} />
            </div>
            <div className='flex items-center gap-4 bg-black/70 pl-5 pr-6'>
              <span className='text-[22px] font-medium opacity-75'>{t('radio.live', language)}</span>
              <span className='max-w-[640px] truncate text-[28px] font-bold'>{name}</span>
              {origin ? <span className='max-w-[320px] truncate text-[22px] font-medium opacity-75'>{origin}</span> : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
