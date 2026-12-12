import type { TapeSlot } from '../minigames/pingpong/tape';
import type { W1Flag, W1Flags } from '../week1/flags';

export const TABLE_PROMPT = 'E · Steal the Table';
export const SLOTS = ['left', 'centre', 'right'] as const;
const FLAG: Record<TapeSlot, W1Flag> = {
  left: 'table-left',
  centre: 'table-centre',
  right: 'table-right',
};

export function tableSlot(flags: Pick<W1Flags, 'has'>): TapeSlot | undefined {
  return SLOTS.find((slot) => flags.has(FLAG[slot]));
}

/** Only the accepted prototype travels to the court, stage and receipt. */
export function keepTable(flags: W1Flags, slot: TapeSlot): void {
  if (!tableSlot(flags)) flags.set(FLAG[slot]);
}

export function tableLink(base: string, slot: TapeSlot): string {
  const url = new URL('./table/' + slot + '.html?theme=local', base);
  url.username = '';
  url.password = '';
  return url.href;
}
