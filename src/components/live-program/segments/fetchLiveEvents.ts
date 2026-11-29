import type { SupportedLanguage } from '../i18n.js';
import { createLastGood } from '../source-retention.js';

export interface LiveEventUpdate {
  timestamp?: string;
  time?: string;
  text?: string;
  html?: string;
}

export interface LiveEventData {
  category: string;
  title: string;
  excerpt?: string;
  image: string;
  alt?: string;
  url: string;
  liveUrl?: string;
  sofascore_id?: number;
  updatedAt: string;
  updates: LiveEventUpdate[];
}

interface BreakingNewsMain {
  category?: string;
  title?: string;
  excerpt?: string;
  image?: string;
  alt?: string;
  url?: string;
  liveUrl?: string;
  sofascore_id?: number;
}

interface BreakingNewsBlock {
  main?: BreakingNewsMain;
  updates?: LiveEventUpdate[];
}

interface HomepageFeed {
  breakingNews?: BreakingNewsBlock;
  updatedAt?: string;
}

/** What a live-event source said: its event (or none), or nothing because it failed. */
type LiveEventAnswer = { answered: true; event: LiveEventData | null } | { answered: false };

async function fetchLiveEventAnswer(language: SupportedLanguage): Promise<LiveEventAnswer> {
  try {
    const response = await fetch(
      `https://cdn.fifthbell.com/content/homepage-current-${language}.json?_=${Date.now()}`,
      { cache: 'no-store' }
    );

    if (!response.ok) {
      return { answered: false };
    }

    const data: HomepageFeed = await response.json();
    const main = data.breakingNews?.main;
    if (!main || !main.title) {
      return { answered: true, event: null };
    }

    return { answered: true, event: {
      category: main.category || 'LIVE',
      title: main.title,
      excerpt: main.excerpt,
      image: main.image || '',
      alt: main.alt || main.title,
      url: main.url || '/',
      liveUrl: main.liveUrl,
      sofascore_id: main.sofascore_id,
      updatedAt: data.updatedAt || new Date().toISOString(),
      updates: data.breakingNews?.updates || [],
    } };
  } catch (error) {
    console.error('Error fetching live event:', error);
    return { answered: false };
  }
}

const lastGoodLiveEvents = createLastGood<LiveEventData | null>();

/**
 * The live event from the homepage feed. An answer of "no live event" is shown
 * at once; when the feed fails, the last answer for the language stays for up
 * to 30 minutes (fifthbell/brokaw#35), then the live event drops.
 */
export async function fetchLiveEvent(language: SupportedLanguage = 'en'): Promise<LiveEventData | null> {
  const answer = await fetchLiveEventAnswer(language);
  if (answer.answered) return lastGoodLiveEvents.keep(language, answer.event);
  console.warn('[live-program] live event unavailable');
  return lastGoodLiveEvents.recall(language) ?? null;
}
