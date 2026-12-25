import { describe, it, expect, vi, afterEach } from 'vitest';
import { createMarketsSegment, type MarketData } from './MarketsSegment.js';

const stock: MarketData = { symbol: 'AAPL', name: 'Apple Inc.', price: 230.5, change: 2.5, changePercent: 1.1 };

describe('createMarketsSegment itemCount (fifthbell/brokaw#55)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('counts zero items when the markets feed is empty, so the playlist skips it', () => {
    expect(createMarketsSegment([]).itemCount).toBe(0);
  });

  it('counts one item when the markets feed has entries', () => {
    expect(createMarketsSegment([stock]).itemCount).toBe(1);
  });

  it('keeps prefetch working with an empty feed, so data that appears later is fetched', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify([stock]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const onDataUpdate = vi.fn();

    const segment = createMarketsSegment([], onDataUpdate, 'en');
    await segment.prefetch?.();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onDataUpdate).toHaveBeenCalledWith([stock]);
  });
});
