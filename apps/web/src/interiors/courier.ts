import { readStored, safeStorage, writeStored, type StorageLike } from '../collectibles/store';
import { KEYS, NOTES } from '../lockin/rooms/w1';

const early = 'Mandatory table tennis at 06:00. Attendance will be checked.';
const original = NOTES.m.text;
export const NOTICES = [
  { text: original, signedText: original, signer: KEYS.captain.print },
  { text: early, signedText: early, signer: KEYS.brainorb.print },
  { text: early, signedText: original, signer: KEYS.captain.print },
] as const;

/** Read the two parts represented by the game's paper seal. */
export function checkNotice(note: typeof NOTICES[number]) {
  if (note.signer !== KEYS.captain.print) return 'Different key. BrainOrb signed this notice.';
  if (note.text !== note.signedText) return 'Copied seal. The signed text says 18:00.';
  return 'Gigi’s seal matches these words. Table tennis at 18:00.';
}

const KEY = 'secsim.harbour-courier.v1';
type Packet = 'invitation' | 'cancellation';
type State = Packet | 'empty' | 'delivered';

/** Retain a single physical payload between the pickup and receiver, including private windows. */
export function createCourier(storage: StorageLike | null = safeStorage()) {
  const saved = readStored(KEY, storage);
  let state: State = saved === 'invitation' || saved === 'cancellation' || saved === 'delivered'
    ? saved : 'empty';
  function set(next: State) { state = next; writeStored(KEY, next, storage); }
  return {
    state: () => state,
    collect(packet: Packet) {
      if (state === 'delivered') return 'Shadrach already has your invitation.';
      set(packet);
      return 'Capsule packed. Carry the satchel to the harbour flat.';
    },
    receive() {
      if (state === 'empty') return 'The tray is empty. Pick up a capsule at the Lido courier hatch.';
      if (state === 'delivered') return 'Shadrach already has your invitation.';
      if (state === 'cancellation') {
        set('empty');
        return 'Wrong seal. Shadrach sets it aside. The signed invitation is still at the Lido.';
      }
      set('delivered');
      return 'Your seal matches. Shadrach puts the barbecue invitation on the harbour board.';
    },
  };
}
