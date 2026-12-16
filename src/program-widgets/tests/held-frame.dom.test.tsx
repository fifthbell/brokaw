import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { SNAPSHOT_INTERVAL_MS, useHeldFrame } from '../utils/held-frame.js';
import { fakeFrames } from './held-frame-fakes.js';
import { render } from './helpers.js';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

let frame: ReturnType<typeof useHeldFrame>;
function Holder() {
  const video = { current: document.createElement('video') };
  frame = useHeldFrame(video);
  return <canvas ref={frame.canvasRef} data-held={frame.held || undefined} />;
}

it('keeps copying into a canvas already of the picture size, and holds only once', async () => {
  vi.useFakeTimers();
  const { drawImage } = fakeFrames();
  const { container } = await render(<Holder />);
  await act(async () => vi.advanceTimersByTime(SNAPSHOT_INTERVAL_MS * 2));
  const canvas = container.querySelector('canvas') as HTMLCanvasElement;
  expect([canvas.width, canvas.height]).toEqual([1280, 720]);
  const copies = drawImage.mock.calls.length;
  expect(copies).toBeGreaterThanOrEqual(2);

  await act(async () => frame.hold());
  await act(async () => frame.hold());
  expect(drawImage.mock.calls.length).toBe(copies + 1);
  expect(canvas.dataset.held).toBe('true');
});

it('holds nothing where the canvas cannot be drawn on', async () => {
  fakeFrames();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const { container } = await render(<Holder />);
  await act(async () => frame.hold());
  expect(container.querySelector('canvas')!.dataset.held).toBeUndefined();
});

it('forgets the source even when no canvas was ever drawn', async () => {
  let bare!: ReturnType<typeof useHeldFrame>;
  function NoCanvas() {
    bare = useHeldFrame({ current: document.createElement('video') });
    return <div data-held={bare.held || undefined} />;
  }
  const { container } = await render(<NoCanvas />);
  await act(async () => bare.forget());
  expect((container.firstElementChild as HTMLElement).dataset.held).toBeUndefined();
});

it('stops copying while it holds, so the held picture is never replaced', async () => {
  vi.useFakeTimers();
  const { drawImage } = fakeFrames();
  await render(<Holder />);
  await act(async () => frame.hold());
  const copies = drawImage.mock.calls.length;
  await act(async () => vi.advanceTimersByTime(SNAPSHOT_INTERVAL_MS * 3));
  expect(drawImage.mock.calls.length).toBe(copies);
});
