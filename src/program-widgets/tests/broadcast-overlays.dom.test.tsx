import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { BroadcastHeader } from '../broadcast-header.js';
import { BroadcastLayout } from '../broadcast-layout.js';
import { Scoreboard } from '../scoreboard.js';
import { render } from './helpers.js';

// gaulatti/alcantara#383: the broadcast header, scoreboard and the 1920x1080 frame.
// The Earone badge is ModoItaliano's and stays out of Brokaw, so its tests do too.

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const texts = (container: HTMLElement, selector: string) => [...container.querySelectorAll(selector)].map((node) => node.textContent);

it('shows the header date alone, or the title before it', async () => {
  const { container, rerender } = await render(<BroadcastHeader date='01/02/2027' />);
  expect(container.querySelector('.brokaw-header-text')!.textContent).toBe('01/02/2027');
  await rerender(<BroadcastHeader title='NEWS' date='01/02/2027' />);
  expect(container.querySelector('.brokaw-header-text')!.textContent).toBe('NEWS | 01/02/2027');
  await rerender(<BroadcastHeader />);
  expect(container.querySelector('.brokaw-header-text')!.textContent).toMatch(/\d{2}\/\d{2}\/\d{4}/);
});

it('shows the scoreboard defaults', async () => {
  const { container } = await render(<Scoreboard />);
  expect(container.querySelector('.brokaw-scoreboard-title')!.textContent).toBe('MATCH');
  expect(texts(container, '.brokaw-scoreboard-team-label')).toEqual(['HOME', 'AWAY']);
  expect(texts(container, '.brokaw-scoreboard-team-score')).toEqual(['0', '0']);
  expect(container.querySelector('.brokaw-scoreboard-period')!.textContent).toBe('1ST');
  expect(container.querySelector('.brokaw-scoreboard-clock')!.textContent).toBe('00:00');
  expect(container.querySelector('.brokaw-scoreboard-status')!.textContent).toBe('LIVE');
});

it('shows the given match and can hide the period and the clock', async () => {
  const { container } = await render(
    <Scoreboard title='Final' homeTeam='Lions' awayTeam='Bears' homeScore={3} awayScore='2' period='2ND' clock='45:10' status='HT' showPeriod={false} showClock={false} />
  );
  expect(texts(container, '.brokaw-scoreboard-team-score')).toEqual(['3', '2']);
  expect(container.querySelector('.brokaw-scoreboard-period')).toBeNull();
  expect(container.querySelector('.brokaw-scoreboard-clock')).toBeNull();
  expect(container.querySelector('.brokaw-scoreboard-status')!.textContent).toBe('HT');
});

it('lays out the frame with the header, the host clock, the QR code, the live indicator, the chyron and the ticker', async () => {
  const { container } = await render(
    <BroadcastLayout headerTitle='NEWS' headerDate='01/02/2027' hashtag='#tag' url='example.test' showChyron chyronText='Breaking' qrCodeContent='https://example.test' clock={<div className='host-clock'>12:00</div>}>
      <p>Content</p>
    </BroadcastLayout>
  );
  expect(container.querySelector('.brokaw-broadcast-layout .brokaw-header-text')!.textContent).toBe('NEWS | 01/02/2027');
  expect(container.querySelector('.host-clock')!.textContent).toBe('12:00');
  expect(container.querySelector('.brokaw-broadcast-content p')!.textContent).toBe('Content');
  expect(container.querySelector('.brokaw-live-indicator')).not.toBeNull();
  expect(container.querySelector('.brokaw-chyron-holder')).not.toBeNull();
  expect(container.querySelector('.qr-code-widget, .brokaw-qr-widget, [class*="qr"]')).not.toBeNull();
  expect(container.textContent).toContain('#tag');
});

it('leaves out the live indicator, the chyron and the QR code when they are off, and takes a QR code by URL', async () => {
  const { container, rerender } = await render(<BroadcastLayout showLiveIndicator={false} />);
  expect(container.querySelector('.brokaw-live-indicator')).toBeNull();
  expect(container.querySelector('.brokaw-chyron-holder')).toBeNull();
  expect(container.querySelector('[class*="qr"]')).toBeNull();
  await rerender(<BroadcastLayout qrCodeUrl='/qr.png' />);
  expect(container.querySelector('[class*="qr"]')).not.toBeNull();
});
