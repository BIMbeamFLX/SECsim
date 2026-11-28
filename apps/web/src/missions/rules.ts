export const MISSIONS = [
  { title: 'Water for coffee', place: 'Cowork · levada workshop', brief: 'Open a sluice to send one measure downhill. Leave one on each terrace.', result: 'All three terraces have water. Coffee is on.' },
  { title: 'The Lido ban', place: 'Lido noticeboards', brief: 'Pin the same barbecue invitation where BrainOrb and Shadrach still read. Keep your name.', result: 'Two guests got the same invitation. The Lido ban is still in force.' },
  { title: 'The bank run', place: 'FIAT LUX · Harbour branch', brief: 'Get your own money back. Plan with the crew, take the chair and collect the payout. Each counter keeps your place.', result: 'You leave with your cash. The bank keeps the haircut receipt.' },
  { title: 'Bank shot', place: 'Harbour billiards', brief: 'Aim off both cushions. Send the ball through the lit gate on the right to reach the ridge.', result: 'The cook has the headcount. Your new phone waits for you to open it.' },
  { title: 'Unplug', place: 'Berth 7', brief: 'Aim the deck hose at a live buoy and fire. Land three messages as routes go dark.', result: 'Three messages delivered. The old router is cold. The cat has found the solar node.' },
  { title: 'Check the box', place: 'Crew workbench', brief: 'Keep your wallet words private. Use the parcel key, then match the file to Shadrach’s independent checksum.', result: 'The crew has verified the parcel together. The helm is yours, Captain.' },
] as const;

/** Trace cushion reflections on a 300 by 120 table; the end gate is on the right. */
export function bankShot(rise: number) {
  const startX = 12, endX = 288, top = 8, bottom = 112;
  let x = startX, y = 70, slope = -rise / 100;
  const points = [[x, y]];
  while (slope !== 0) {
    const wall = slope < 0 ? top : bottom;
    const hit = x + (wall - y) / slope;
    if (hit >= endX) break;
    points.push([hit, wall]);
    x = hit;
    y = wall;
    slope = -slope;
  }
  const endY = y + (endX - x) * slope;
  points.push([endX, endY]);
  return { points, won: points.length === 4 && Math.abs(endY - 56) <= 9 };
}

export const BUOYS = ['Pier', 'Roof', 'Solar'] as const;
/** The first link goes dark after the first delivery, the second after the next. */
export function liveBuoy(deliveries: number, index: number): boolean {
  return Number.isInteger(index) && index >= deliveries && index < BUOYS.length;
}

export const CARD_HAND = [1, 1, 2, 2, 3, 3] as const;
export const PRINT_PRICES = [3, 6] as const;

function bytes(hex: string) {
  return Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
}

/** An offline puzzle fixture. The only key in the parcel opens this fictional file. */
export async function openParcel() {
  const key = await crypto.subtle.importKey('raw', bytes('81e1ce96494806d01bbb6e3b53504531'),
    { name: 'AES-GCM' }, false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes('43b899c29d86d14e38afb94e') },
    key, bytes('7e4e4e3e9dcd95121a8b5555dd6010fd1d87dc333a2fda7654fa8491416803bc1a96c4cb6ed9234dac7571e98dc8e21e6f'));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', plain));
  return Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
}

export const CREW_HASH = '4307bfb68fec529d2fed044e6147cd466e04225087fe6f5eb2414ae14b47e6ac';
