import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import { usePlaylistEngine } from './usePlaylistEngine.js';
import type { Segment } from './types.js';

// Synthetic segments only: every dependency the engine calls (onEnter, onExit, prefetch) is a vi.fn.
// No database, cache, HTTP, queue or service is touched, so this is a unit test.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const UPDATE_INTERVAL_MS = 100;
const ITEM_DURATION_MS = 1000;

type Engine = ReturnType<typeof usePlaylistEngine>;

interface TestSegment extends Segment {
  render: Mock<(itemIndex: number, progress: number) => ReactNode>;
  onEnter: Mock<() => void>;
  onExit: Mock<() => void>;
  prefetch: Mock<() => Promise<void>>;
}

function makeSegment(id: string, itemCount: number, durationMsPerItem = ITEM_DURATION_MS): TestSegment {
  return {
    id,
    label: id,
    itemCount,
    durationMsPerItem,
    render: vi.fn((_itemIndex: number, _progress: number): ReactNode => null),
    onEnter: vi.fn(),
    onExit: vi.fn(),
    prefetch: vi.fn(() => Promise.resolve())
  };
}

interface Harness {
  engine: () => Engine;
  renders: () => number;
  renderedIds: string[];
  rerender: (segments: Segment[]) => void;
  advance: (ms: number, onTick?: () => void) => void;
  advanceUntil: (done: () => boolean, maxMs: number, onTick?: () => void) => void;
  unmount: () => void;
}

let root: Root | null = null;

function mountEngine(initialSegments: Segment[], onPlaylistLoop: () => void): Harness {
  const latest: { current: Engine | null } = { current: null };
  const renderedIds: string[] = [];
  let renderCount = 0;

  function EngineHost(props: { segments: Segment[] }) {
    renderCount += 1;
    const result = usePlaylistEngine({
      segments: props.segments,
      defaultDurationMs: ITEM_DURATION_MS,
      updateIntervalMs: UPDATE_INTERVAL_MS,
      onPlaylistLoop
    });
    latest.current = result;
    renderedIds.push(result.currentSegment?.id ?? 'none');
    return null;
  }

  const container = document.createElement('div');
  root = createRoot(container);
  act(() => {
    root?.render(<EngineHost segments={initialSegments} />);
  });

  return {
    engine: () => {
      if (!latest.current) throw new Error('engine not mounted');
      return latest.current;
    },
    renders: () => renderCount,
    renderedIds,
    rerender: (segments) => {
      act(() => {
        root?.render(<EngineHost segments={segments} />);
      });
    },
    advance: (ms, onTick) => {
      for (let elapsed = 0; elapsed < ms; elapsed += UPDATE_INTERVAL_MS) {
        act(() => {
          vi.advanceTimersByTime(UPDATE_INTERVAL_MS);
        });
        onTick?.();
      }
    },
    advanceUntil: (done, maxMs, onTick) => {
      for (let elapsed = 0; elapsed < maxMs && !done(); elapsed += UPDATE_INTERVAL_MS) {
        act(() => {
          vi.advanceTimersByTime(UPDATE_INTERVAL_MS);
        });
        onTick?.();
      }
    },
    unmount: () => {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
  };
}

function currentId(harness: Harness): string {
  return harness.engine().currentSegment?.id ?? 'none';
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = null;
  vi.useRealTimers();
});

describe('usePlaylistEngine skips segments with no items', () => {
  it('first render shows articles, never the live-event slate, and wraps back to articles', () => {
    const live = makeSegment('live', 0, 15000);
    const articles = makeSegment('articles', 3);
    const weather = makeSegment('weather', 1);
    const onPlaylistLoop = vi.fn();
    const harness = mountEngine([live, articles, weather], onPlaylistLoop);

    expect(harness.renderedIds[0]).toBe('articles');

    const visited: string[] = [];
    const record = () => {
      const id = currentId(harness);
      if (visited[visited.length - 1] !== id) visited.push(id);
    };
    record();
    harness.advance(60000, record);

    expect(harness.renderedIds).not.toContain('live');
    expect(visited).not.toContain('live');
    expect(visited).toContain('articles');
    expect(visited).toContain('weather');
    // After weather, the loop returns to articles, not to the empty live-event segment.
    const weatherIndex = visited.indexOf('weather');
    expect(visited[weatherIndex + 1]).toBe('articles');
    expect(live.onEnter).not.toHaveBeenCalled();
    expect(live.onExit).not.toHaveBeenCalled();

    harness.unmount();
  });

  it('an event that arrives during articles airs on the wrap; one that leaves while on screen is skipped within one tick', () => {
    const live = makeSegment('live', 0, 15000);
    const articles = makeSegment('articles', 3);
    const weather = makeSegment('weather', 1);
    const onPlaylistLoop = vi.fn();
    const harness = mountEngine([live, articles, weather], onPlaylistLoop);

    // Run until articles is on screen, then the event arrives.
    harness.advance(500);
    expect(currentId(harness)).toBe('articles');

    live.itemCount = 1;
    harness.rerender([live, articles, weather]);

    const visited: string[] = [];
    const record = () => {
      const id = currentId(harness);
      if (visited[visited.length - 1] !== id) visited.push(id);
    };
    record();
    harness.advanceUntil(() => currentId(harness) === 'live', 30000, record);

    const liveIndex = visited.indexOf('live');
    expect(liveIndex).toBeGreaterThan(0);
    expect(visited[liveIndex - 1]).toBe('weather');
    expect(visited.slice(0, liveIndex)).not.toContain('live');

    // The event ends while it is on screen: the engine moves on within one tick.
    expect(currentId(harness)).toBe('live');
    live.itemCount = 0;
    harness.rerender([live, articles, weather]);
    harness.advance(UPDATE_INTERVAL_MS);
    expect(currentId(harness)).toBe('articles');
    expect(live.onExit).toHaveBeenCalledTimes(1);

    harness.unmount();
  });

  it('all segments at 0: stays on index 0 and makes no state updates in 60 s', () => {
    const live = makeSegment('live', 0);
    const articles = makeSegment('articles', 0);
    const weather = makeSegment('weather', 0);
    const harness = mountEngine([live, articles, weather], vi.fn());

    const rendersAfterMount = harness.renders();
    expect(rendersAfterMount).toBeLessThanOrEqual(3);
    expect(harness.engine().state.currentSegmentIndex).toBe(0);

    harness.advance(60000);

    expect(harness.renders()).toBe(rendersAfterMount);
    expect(harness.engine().state.currentSegmentIndex).toBe(0);
    // Index 0 is the segment on screen, so it is entered once at mount; nothing is passed over.
    expect(live.onEnter).toHaveBeenCalledTimes(1);
    expect(live.prefetch).not.toHaveBeenCalled();

    harness.unmount();
  });

  it('all segments at 0 airs again once a segment gets items', () => {
    const live = makeSegment('live', 0);
    const articles = makeSegment('articles', 0);
    const harness = mountEngine([live, articles], vi.fn());

    harness.advance(3000);
    expect(currentId(harness)).toBe('live');

    articles.itemCount = 1;
    harness.rerender([live, articles]);
    harness.advance(UPDATE_INTERVAL_MS);
    expect(currentId(harness)).toBe('articles');

    harness.unmount();
  });

  it.each([
    ['index 0 empty', 0],
    ['index 0 playable', 1]
  ])('onPlaylistLoop fires once per wrap when %s', (_label, liveItems) => {
    const live = makeSegment('live', liveItems);
    const articles = makeSegment('articles', 3);
    const weather = makeSegment('weather', 1);
    const onPlaylistLoop = vi.fn();
    const harness = mountEngine([live, articles, weather], onPlaylistLoop);

    let wraps = 0;
    let lastId = currentId(harness);
    const countWraps = () => {
      const id = currentId(harness);
      if (id !== lastId) {
        if (lastId === 'weather') wraps += 1;
        lastId = id;
      }
    };
    harness.advance(60000, countWraps);

    expect(wraps).toBeGreaterThanOrEqual(3);
    expect(onPlaylistLoop).toHaveBeenCalledTimes(wraps);

    harness.unmount();
  });

  it('the skipped live-event segment prefetches once per loop', () => {
    const live = makeSegment('live', 0);
    const articles = makeSegment('articles', 3);
    const weather = makeSegment('weather', 1);
    const onPlaylistLoop = vi.fn();
    const harness = mountEngine([live, articles, weather], onPlaylistLoop);

    let wraps = 0;
    let lastId = currentId(harness);
    const countWraps = () => {
      const id = currentId(harness);
      if (id !== lastId) {
        if (lastId === 'weather') wraps += 1;
        lastId = id;
      }
    };
    harness.advance(60000, countWraps);

    // One pass at mount that skips index 0, then one per wrap.
    expect(wraps).toBeGreaterThanOrEqual(3);
    expect(live.prefetch).toHaveBeenCalledTimes(wraps + 1);
    expect(articles.prefetch).toHaveBeenCalled();
    expect(weather.prefetch).toHaveBeenCalled();

    harness.unmount();
  });
});
