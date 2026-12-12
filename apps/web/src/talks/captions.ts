/** Captions of a talk's recording: which words the player hears at a moment. No DOM, no clock. */
import type { AudioCaption } from './types';

/** The caption heard timeS seconds into the recording; null before, between and after them. */
export function captionAt(captions: readonly AudioCaption[], timeS: number): AudioCaption | null {
  return captions.find((caption) => timeS >= caption.fromS && timeS < caption.toS) ?? null;
}
