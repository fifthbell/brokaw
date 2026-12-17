/** Marker for the optional host-provided program audio output contract. */
export const PROGRAM_AUDIO_OUTPUT_PORT = 1 as const;

export interface ProgramAudioAttachment {
  setGain(gain: number): void;
  setPan(pan: number): void;
  detach(): void;
}

export interface ProgramAudioOutputPort {
  attachTrack(
    channel: string,
    track: MediaStreamTrack,
    options?: { gain?: number; pan?: number; mono?: boolean },
  ): ProgramAudioAttachment | null;
}
