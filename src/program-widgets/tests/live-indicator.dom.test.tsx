import { expect, it } from 'vitest';
import { LiveIndicator } from '../live-indicator.js';
import { render } from './helpers.js';

it('shows the live badge, animated by default', async () => {
  const { container } = await render(<LiveIndicator />);
  expect(container.querySelector('.brokaw-live-indicator .brokaw-live-badge')!.classList.contains('brokaw-animate')).toBe(true);
});

it('stops the pulse when animation is off', async () => {
  const { container } = await render(<LiveIndicator animate={false} />);
  expect(container.querySelector('.brokaw-live-badge')!.classList.contains('brokaw-animate')).toBe(false);
});
