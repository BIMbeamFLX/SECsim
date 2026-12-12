/**
 * The events of week 1 (docs/W1-DEMO-SPEC.md 6.2), one emitter for the module, so a room
 * (interiors/encounters.ts) can tell a part what happened without new parameters on its way
 * through the HUD and the menu. A listener that throws does not stop the others.
 */

/** Every event of week 1; only "seal-checked" carries data: { i, valid } of message i. */
export const W1_EVENTS = [
  'notice-checked',
  'shipping-read',
  'ticket-taken',
  'bank-left',
  'seal-checked',
  'notes-done',
] as const;

export type W1Event = (typeof W1_EVENTS)[number];

type Listener = (data?: unknown) => void;

const listeners = new Map<string, Set<Listener>>();

/** Tell every listener of the event, in the order they joined. */
export function emitW1(event: string, data?: unknown): void {
  for (const listener of [...(listeners.get(event) ?? [])]) {
    try {
      listener(data);
    } catch (error) {
      console.warn(`week 1 event "${event}":`, error);
    }
  }
}

/** Listen to one event; returns the unsubscribe. */
export function onW1(event: string, fn: Listener): () => void {
  let set = listeners.get(event);
  if (!set) listeners.set(event, (set = new Set()));
  set.add(fn);
  return () => {
    set.delete(fn);
  };
}

/** The emitter as the parts see it (Week1Context.events). */
export const w1Events = { emit: emitW1, on: onW1 } as const;
