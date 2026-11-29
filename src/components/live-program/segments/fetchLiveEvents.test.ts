import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchLiveEvent } from './fetchLiveEvents.js';

describe('fetchLiveEvents', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('successfully fetches and normalizes live event data from CDN', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      updatedAt: '2026-11-15T01:00:00Z',
      breakingNews: {
        main: {
          category: 'FOOTBALL',
          title: 'Cup Final Live',
          excerpt: 'Live coverage from the stadium',
          image: 'https://cdn.example.com/cup.jpg',
          alt: 'Cup trophy',
          url: '/football/cup-final',
          liveUrl: 'https://live.example.com/cup',
          sofascore_id: 12345,
        },
        updates: [{ timestamp: '12:00', text: 'Kickoff!' }],
      },
    }), { status: 200 }));

    const data = await fetchLiveEvent('en');
    expect(data).toEqual({
      category: 'FOOTBALL',
      title: 'Cup Final Live',
      excerpt: 'Live coverage from the stadium',
      image: 'https://cdn.example.com/cup.jpg',
      alt: 'Cup trophy',
      url: '/football/cup-final',
      liveUrl: 'https://live.example.com/cup',
      sofascore_id: 12345,
      updatedAt: '2026-11-15T01:00:00Z',
      updates: [{ timestamp: '12:00', text: 'Kickoff!' }],
    });
  });

  it('uses fallbacks when CDN breaking news contains partial fields', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      breakingNews: {
        main: {
          title: 'Minimal Event',
        },
      },
    }), { status: 200 }));

    const data = await fetchLiveEvent('es');
    expect(data).toMatchObject({
      category: 'LIVE',
      title: 'Minimal Event',
      image: '',
      alt: 'Minimal Event',
      url: '/',
      updates: [],
    });
    expect(Number.isNaN(Date.parse(data!.updatedAt))).toBe(false);
  });

  it('answers no live event, from the homepage feed alone, when it names none', async () => {
    for (const body of [{}, { breakingNews: { main: {} } }]) {
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status: 200 }));
      expect(await fetchLiveEvent('en')).toBeNull();
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [url] of fetchMock.mock.calls) {
      expect(String(url)).toMatch(/^https:\/\/cdn\.fifthbell\.com\/content\/homepage-current-en\.json/);
    }
  });

  it('answers no live event when the feed fails and nothing was kept', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 31 * 60 * 1000);
    fetchMock.mockResolvedValueOnce(new Response('Not found', { status: 404 }));
    expect(await fetchLiveEvent('it')).toBeNull();
    fetchMock.mockRejectedValueOnce(new Error('CDN offline'));
    expect(await fetchLiveEvent('it')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
