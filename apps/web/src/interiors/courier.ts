import { readStored, safeStorage, writeStored, type StorageLike } from '../collectibles/store';
import { KEYS, NOTES } from '../lockin/rooms/w1';

// The forged notices' words, shown under his name.
// needs Gigi's release
const early = 'Mandatory table tennis at 06:00. Attendance will be checked.';
const original = NOTES.m.text;
/**
 * The three dawn notices on the courtyard board, each under Gigi's name and picture
 * (encounters.ts) and posted as an order of the week 1 captain: his Monday note (lock-in
 * NOTES.m, tagged there) and two forgeries in his name. Invented orders in his name, so each
 * one is marked for his release.
 */
export const NOTICES = [
  // needs Gigi's release
  { text: original, signedText: original, signer: KEYS.captain.print },
  // needs Gigi's release
  { text: early, signedText: early, signer: KEYS.brainorb.print },
  // needs Gigi's release
  { text: early, signedText: original, signer: KEYS.captain.print },
] as const;

/** Read the two parts represented by the game's paper seal. */
export function checkNotice(note: typeof NOTICES[number]) {
  if (note.signer !== KEYS.captain.print) return 'Different key. BrainOrb signed this notice.';
  if (note.text !== note.signedText) return 'Copied seal. The signed text says 18:00.';
  // What his seal holds: his Monday note.
  // needs Gigi's release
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
