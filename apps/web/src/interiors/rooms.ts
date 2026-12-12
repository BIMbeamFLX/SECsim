/** Authored room dressing from ARRIVAL-V3 and DREHBUCH-DETAIL. Coordinates are local metres. */
export type Prop =
  | 'dinner' | 'bed' | 'capsules' | 'notice' | 'guest' | 'reader' | 'pingpong'
  | 'bulb' | 'cards' | 'till' | 'pool' | 'phone' | 'ridge' | 'radio' | 'basket'
  | 'kitchen' | 'candle' | 'registry' | 'tickets' | 'router' | 'envelopes'
  | 'wallet' | 'laptop' | 'fungi' | 'sensor' | 'rack' | 'drain' | 'bottle' | 'machines'
  | 'bare-floor' | 'bay-window' | 'relay-board' | 'failed-radio' | 'parcel'
  | 'signed-board' | 'messages' | 'account' | 'satchel' | 'checker';

export interface Station {
  prop: Prop;
  label: string;
  detail: string;
}
export interface Interior {
  id: string;
  week: number;
  /** A room of week 1 opens once the story has reached this step, its day (spec 2.6). */
  step?: string;
  name: string;
  finish: 'tile' | 'timber' | 'basalt' | 'office';
  trim: number;
  stations: [Station, Station];
}

const station = (prop: Prop, label: string, detail: string): Station => ({ prop, label, detail });
export const INTERIORS: readonly Interior[] = [
  { id: 'old-town-flat', week: 1, name: 'Old Town flat', finish: 'tile', trim: 0x697d72,
    stations: [station('dinner', 'Dinner table', 'Three places. Franchovy has left the pot on the table.'),
      station('bed', 'Bedside table', 'A lamp, the phone and a view across the roofs.')] },
  { id: 'window-sensors', week: 1, name: 'BitBlitBoi’s window', finish: 'timber', trim: 0x627f77,
    stations: [station('fungi', 'Two mushrooms', 'Both grew beside the window after a coolant leak.'),
      station('sensor', 'Sensor dial', 'A wire from the window terminates here. Turn the dial and compare the two readings.')] },
  { id: 'dawn-courtyard', week: 1, name: 'Cowork courtyard · 06:00', finish: 'tile', trim: 0x808f92,
    step: 'notices-0600',
    stations: [station('pingpong', '06:00 table', 'One paddle. One ball. The cat has the whole table.'),
      station('signed-board', 'Captain’s notices',
        'Pinned up overnight. Same captain’s name, same picture. Same seal?')] },
  // Thursday's number (spec 3.6); the ticket and its wait are in encounters.ts.
  { id: 'fiat-bank', week: 1, name: 'FIAT LUX · Customer Patience Centre', finish: 'office',
    trim: 0x5f6b63, step: 'bank-ticket',
    stations: [station('tickets', 'Take a number',
      'A red button and a display that has said 0001 all morning.'),
      station('till', 'Counter', 'Closed for lunch. Since 1987.')] },
  // The two messages name nobody: week 6 stays a secret (spec 0.6).
  { id: 'friday-bedroom', week: 1, name: 'Friday night · bedside messages', finish: 'tile', trim: 0x697d72,
    step: 'bedside-notes',
    stations: [station('bed', 'Bedside lamp', 'Outside the dark window, only the surf.'),
      station('messages', 'Read the messages', 'Two identical messages. One seal fits.')] },
  { id: 'tube-post', week: 2, name: 'The pneumatic post', finish: 'timber', trim: 0x717953,
    stations: [station('capsules', 'Capsule rack', 'Four tubes connect the house boards. The same invitation fits each capsule.'),
      station('notice', 'Reading lists', 'BrainOrb and Shadrach read different boards. Both check who signed.')] },
  { id: 'courier-hatch', week: 2, name: 'Lido · courier hatch', finish: 'tile', trim: 0x617e86,
    stations: [station('account', 'Account offer', 'The Lido board has dropped your invitation. A fresh account is free.'),
      station('satchel', 'Courier satchel', 'Two copies for the harbour. The forger slipped a cancellation between them.')] },
  { id: 'harbour-drop', week: 2, name: 'Harbour flat · courier handoff', finish: 'timber', trim: 0x687976,
    stations: [station('envelopes', 'Delivery tray', 'The hand-carried capsule belongs in this tray.'),
      station('checker', 'Receiver’s checker', 'The receiver checks the invitation with your existing key.')] },
  { id: 'guest-rooms', week: 3, name: 'The guest rooms', finish: 'office', trim: 0x687a80,
    stations: [station('guest', 'Guest boxes', 'Glass divides the two hosts. Each box has a letter slot.'),
      station('reader', 'Label press', 'Two sticks carry the same name. Their printed labels differ.')] },
  { id: 'cowork-cellar', week: 3, name: 'Cowork cellar', finish: 'basalt', trim: 0x717066,
    stations: [station('pingpong', 'Table tennis table', 'A single ball rests beside the net.'),
      station('bulb', 'Hanging bulb', 'The crew has gathered under one warm bulb downstairs.')] },
  { id: 'cowork-server-room', week: 3, name: 'Cowork server room', finish: 'basalt', trim: 0x6e8083,
    stations: [station('rack', 'Server rack', 'The alarm is armed. The rack is still running.'),
      station('drain', 'Condensation line', 'A wet print leads from the pipe to the inside of the sealed door.')] },
  { id: 'harbour-card-table', week: 3, name: 'Harbour bar · card table', finish: 'timber', trim: 0x776552,
    stations: [station('cards', 'Playing cards', 'Two coffees, a hand of cards and a second deck in its sleeve.'),
      station('till', 'Coffee counter', 'Two espresso cups wait on the counter.')] },
  { id: 'bare-flat', week: 3, name: 'Old Town flat · Monday morning', finish: 'tile', trim: 0x697d72,
    stations: [station('dinner', 'Dinner table', 'The pot and three plates are exactly where you left them.'),
      station('bare-floor', 'Missing rug', 'A clean rectangle of tile. Someone took the rug.')] },
  { id: 'harbour-billiards', week: 4, name: 'Harbour bar · billiards', finish: 'timber', trim: 0x776552,
    stations: [station('pool', 'Cushions', 'A cue ball and two cushions between you and the pocket.'),
      station('phone', 'SicherPhone', 'The rematch reaches its last shot. The phone needs an 80 GB update.')] },
  { id: 'signal-gallery', week: 4, name: 'Let the signal out', finish: 'basalt', trim: 0x7b786c,
    stations: [station('ridge', 'Old Town diorama', 'The rooftops, ridge and harbour sit within a single line of sight.'),
      station('radio', 'Gallery radio', 'The crew is waiting for a fresh headcount from the cook.')] },
  { id: 'harbour-engine-room', week: 4, name: 'Harbour flat · engine room', finish: 'basalt', trim: 0x61645c,
    stations: [station('machines', 'Three machines', 'All three cases are open on the floor.'),
      station('bottle', 'Rum label', 'Someone wrote the order on the back of the label. It is 04:00.')] },
  { id: 'avo-balcony', week: 4, name: 'Avó’s balcony', finish: 'tile', trim: 0x57798b,
    stations: [station('basket', 'Message basket', 'Avó runs the folded note across the lane on a washing line.'),
      station('kitchen', 'Lunch pots', 'Covered pots stand ready by the balcony door.')] },
  { id: 'avo-kitchen', week: 5, name: 'Avó’s kitchen', finish: 'tile', trim: 0x57798b,
    stations: [station('kitchen', 'Stove', 'The kitchen is dark. The little screen on the shelf stays black.'),
      station('candle', 'Light the candle', 'Avó strikes a match. Maxi pats his pockets for his seed slip. Their eyes meet.')] },
  { id: 'window-blackout', week: 5, name: 'BitBlitBoi’s window', finish: 'timber', trim: 0x627f77,
    stations: [station('fungi', 'Two mushrooms', 'Same windowsill. The two mushrooms are still here.'),
      station('sensor', 'Sensor dial', 'The sensor beside the mushrooms responds just before the district goes dark.')] },
  { id: 'registry', week: 5, name: 'Civil registry', finish: 'office', trim: 0x85918a,
    stations: [station('tickets', 'Queue ticket', 'You have a number. The display has not moved.'),
      station('registry', 'Registry counter', 'Three to five business days.')] },
  { id: 'unplug', week: 5, name: 'Unplug the internet', finish: 'office', trim: 0x727781,
    stations: [station('router', 'Old router', 'The cable is out. The old router is cold.'),
      station('envelopes', 'Nested envelopes', 'The outer envelope carries the next address. The inner one stays sealed.')] },
  { id: 'parcel-bench', week: 5, name: 'Cowork · the parcel', finish: 'timber', trim: 0x647776,
    stations: [station('failed-radio', 'Radio test bench', 'The original 2.4 GHz test is still unproven.'),
      station('parcel', 'Open the parcel', 'An unmarked device, one sticker and a manual. Shadrach keeps a firmware copy.')] },
  { id: 'firmware-workbench', week: 6, name: 'Shadrach’s workbench', finish: 'timber', trim: 0x62675e,
    stations: [station('wallet', 'Hardware wallet', 'The device sits beside the unopened parcel key sleeve.'),
      station('laptop', 'Checksum sheet', 'Shadrach has brought the checksum on a separate slip.')] },
  { id: 'relay-window', week: 6, name: 'Night bay · relay desk', finish: 'timber', trim: 0x404a58,
    stations: [station('bay-window', 'Look over the bay', 'Small lights mark the shore below the window.'),
      station('relay-board', 'Connect the simulated relay', 'Simulated relay online. One steady violet light for the next arrival.')] },
];

/** Clear walking aisle in front of both stations. The rear benches are 0.45 m beyond it. */
export function aislePosition(x: number, z: number) {
  return { x: Math.max(-2.7, Math.min(2.7, x)), z: Math.max(-0.18, Math.min(1.55, z)) };
}
export const STATION_X = [-1.55, 1.55] as const;
