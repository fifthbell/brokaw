import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach } from 'vitest';

// Test helpers for the program widgets, ported from @gaulatti/bleecker's tests/unit/helpers.tsx (the ones these
// tests use). Bleecker ran them in Chromium; Brokaw runs them in jsdom.

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mounted: Array<{ root: Root; container: HTMLElement }> = [];

export async function render(ui: React.ReactElement) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(ui));
  return {
    container,
    rerender: (next: React.ReactElement) => act(async () => root.render(next)),
    unmount: () => act(async () => root.unmount())
  };
}

afterEach(async () => {
  while (mounted.length) {
    const { root, container } = mounted.pop()!;
    await act(async () => root.unmount());
    container.remove();
  }
  document.body.innerHTML = '';
});

/** Polls until the assertion passes (real timers), so tests do not depend on a fixed sleep. */
export async function eventually(assertion: () => void, timeout = 5000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    try {
      assertion();
      return;
    } catch (error) {
      if (Date.now() >= deadline) throw error;
    }
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 10));
    });
  }
}
