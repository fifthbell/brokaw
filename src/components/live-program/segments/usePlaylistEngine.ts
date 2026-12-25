import { useState, useEffect, useCallback, useRef } from 'react';
import type { PlaylistConfig, PlaylistState, Segment } from './types.js';

const DEFAULT_DURATION_MS = 10000;
const DEFAULT_UPDATE_INTERVAL_MS = 100;

/**
 * First index after `from`, wrapping, whose segment has items; `from` when none does.
 */
export function nextPlayableIndex(segments: Segment[], from: number): number {
  const count = segments.length;
  for (let step = 1; step <= count; step++) {
    const index = (from + step) % count;
    if (segments[index].itemCount > 0) return index;
  }
  return from;
}

/**
 * First index whose segment has items; 0 when none does.
 */
function firstPlayableIndex(segments: Segment[]): number {
  const index = segments.findIndex((segment) => segment.itemCount > 0);
  return index === -1 ? 0 : index;
}

function prefetchSegment(segment: Segment) {
  segment.prefetch?.()?.catch((error: any) => {
    console.error(`[Playlist] Failed to prefetch ${segment.label}:`, error);
  });
}

export function usePlaylistEngine(config: PlaylistConfig) {
  const {
    segments,
    defaultDurationMs = DEFAULT_DURATION_MS,
    updateIntervalMs = DEFAULT_UPDATE_INTERVAL_MS,
    onPlaylistLoop
  } = config;

  const [state, setState] = useState<PlaylistState>(() => ({
    currentSegmentIndex: firstPlayableIndex(segments),
    currentItemIndex: 0,
    progress: 0,
    isPaused: false
  }));
  // null until the first committed segment, so the mount is treated as entering it.
  const prevSegmentIndexRef = useRef<number | null>(null);

  const getCurrentSegment = useCallback((): Segment | null => {
    if (segments.length === 0) return null;
    return segments[state.currentSegmentIndex] || null;
  }, [segments, state.currentSegmentIndex]);

  const pause = useCallback(() => {
    setState((prev: any) => ({ ...prev, isPaused: true }));
  }, []);

  const resume = useCallback(() => {
    setState((prev: any) => ({ ...prev, isPaused: false }));
  }, []);

  const reset = useCallback(() => {
    setState({
      currentSegmentIndex: firstPlayableIndex(segments),
      currentItemIndex: 0,
      progress: 0,
      isPaused: false
    });
  }, [segments]);

  const calculateNextState = useCallback(
    (prevState: PlaylistState): PlaylistState => {
      const currentSegment = segments[prevState.currentSegmentIndex];
      if (!currentSegment) {
        return prevState;
      }

      const nextItemIndex = prevState.currentItemIndex + 1;
      if (nextItemIndex >= currentSegment.itemCount) {
        return {
          ...prevState,
          currentSegmentIndex: nextPlayableIndex(segments, prevState.currentSegmentIndex),
          currentItemIndex: 0,
          progress: 0
        };
      }

      return {
        ...prevState,
        currentItemIndex: nextItemIndex,
        progress: 0
      };
    },
    [segments]
  );

  const advanceToNext = useCallback(() => {
    setState((prevState: any) => calculateNextState(prevState));
  }, [calculateNextState]);

  // Segments are entered, exited and prefetched only as the engine moves between them.
  useEffect(() => {
    const count = segments.length;
    if (count === 0) return;

    const currentSegmentIndex = state.currentSegmentIndex;
    const previousSegmentIndex = prevSegmentIndexRef.current;

    if (currentSegmentIndex === previousSegmentIndex) return;

    // Indices the engine moved past without showing; empty ones are prefetched once per pass,
    // so a live event that arrives later is picked up on the next loop.
    const passedOver: number[] = [];
    if (previousSegmentIndex === null) {
      for (let index = 0; index < currentSegmentIndex && index < count; index++) {
        passedOver.push(index);
      }
    } else {
      for (let step = 1; step < count; step++) {
        const index = (previousSegmentIndex + step) % count;
        if (index === currentSegmentIndex) break;
        passedOver.push(index);
      }
    }
    for (const index of passedOver) {
      const segment = segments[index];
      if (segment && segment.itemCount === 0) {
        prefetchSegment(segment);
      }
    }

    if (previousSegmentIndex !== null) {
      segments[previousSegmentIndex]?.onExit?.();
    }

    segments[currentSegmentIndex]?.onEnter?.();

    if (previousSegmentIndex !== null) {
      // The next segment that will air; empty ones in between are prefetched as they are passed over.
      const candidate = segments[nextPlayableIndex(segments, currentSegmentIndex)];
      if (candidate && candidate.itemCount > 0) {
        prefetchSegment(candidate);
      }

      // The playlist moved backwards, which means it wrapped past the end of the list.
      if (currentSegmentIndex < previousSegmentIndex) {
        onPlaylistLoop?.();
      }
    }

    prevSegmentIndexRef.current = currentSegmentIndex;
  }, [state.currentSegmentIndex, segments, onPlaylistLoop]);

  // Move off a segment that has run empty (for example, a live event that ended while on screen).
  useEffect(() => {
    if (segments.length === 0) return;

    setState((prevState: any) => {
      const currentSegment = segments[prevState.currentSegmentIndex];
      if (currentSegment && currentSegment.itemCount > 0) return prevState;

      const target = currentSegment
        ? nextPlayableIndex(segments, prevState.currentSegmentIndex)
        : firstPlayableIndex(segments);
      if (target === prevState.currentSegmentIndex) return prevState;

      return {
        ...prevState,
        currentSegmentIndex: target,
        currentItemIndex: 0,
        progress: 0
      };
    });
  }, [segments]);

  useEffect(() => {
    if (state.isPaused || segments.length === 0) {
      return;
    }

    const currentSegment = segments[state.currentSegmentIndex];
    // Nothing to show: hold here until a segment has items, rather than spinning on an empty one.
    if (!currentSegment || currentSegment.itemCount === 0) {
      return;
    }

    const duration = currentSegment.durationMsPerItem || defaultDurationMs;
    const progressIncrement = (updateIntervalMs / duration) * 100;

    const timer = setInterval(() => {
      setState((prevState: any) => {
        if (prevState.progress >= 100) {
          return calculateNextState(prevState);
        }

        return {
          ...prevState,
          progress: prevState.progress + progressIncrement
        };
      });
    }, updateIntervalMs);

    return () => clearInterval(timer);
  }, [state.isPaused, state.currentSegmentIndex, segments, defaultDurationMs, updateIntervalMs, calculateNextState]);

  return {
    state,
    currentSegment: getCurrentSegment(),
    pause,
    resume,
    reset,
    advanceToNext
  };
}
