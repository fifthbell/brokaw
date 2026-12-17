import { expect, it } from 'vitest';
import { PROGRAM_AUDIO_OUTPUT_PORT, type ProgramAudioAttachment, type ProgramAudioOutputPort } from '../index.js';

it('exports the pinned program audio output contract from the public entry', () => {
  const attachment: ProgramAudioAttachment = { setGain() {}, setPan() {}, detach() {} };
  const port: ProgramAudioOutputPort = { attachTrack: () => attachment };
  expect(PROGRAM_AUDIO_OUTPUT_PORT).toBe(1);
  expect(port.attachTrack('program', {} as MediaStreamTrack)).toBe(attachment);
});
