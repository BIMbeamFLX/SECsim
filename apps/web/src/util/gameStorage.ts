/** A logbook replay runs in its own window inside the paused phone. The parent supplies
 * a private save and takes the player back as soon as the selected mission ends. */
export interface ReplaySession {
  step: string;
  storage: Storage;
  onStep(id: string): void;
  dispose?: () => void;
}

export type ReplayFrame = HTMLIFrameElement & { missionReplay?: ReplaySession };

// Capture once. A callback finishing after the frame is detached must never see the live save.
const frame = typeof window === 'undefined' ? null : window.frameElement as ReplayFrame | null;
export const replaySession = frame?.missionReplay;

/** Shared default for every gameplay store, including callers that need removeItem. */
export function gameStorage(): Storage | null {
  if (replaySession) return replaySession.storage;
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
