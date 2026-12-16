import { expect, it } from 'vitest';
import { eventually } from './helpers.js';

it('gives up with the last failure once the time is out', async () => {
  await expect(eventually(() => { throw new Error('never true'); }, 30)).rejects.toThrow('never true');
});
