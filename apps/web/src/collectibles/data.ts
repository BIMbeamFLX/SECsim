/**
 * The tech stack the player collects. Each item links to the official page of the real,
 * preferably open project, so players can find and build it themselves. No affiliate links,
 * no shops, no paid placement.
 */
import type { IconName } from '../ui/icons';

/** One collectible. */
export interface CollectibleDef {
  id: string;
  name: string;
  /** Pictogram on the shelf and the card. */
  icon: IconName;
  /** One everyday sentence on what it does; principle, not protocol. */
  blurb: string;
  /** Official project page, https, no tracking or affiliate parameters. */
  url: string;
  /** How the link reads. */
  linkLabel: string;
  /** Where it was found, shown on the card. */
  foundAt: string;
}

/** The card's "found" line for a reward a cheat or a skip handed out (quests/log.ts). */
export const FOUND_GIVEN = 'Handed over by the crew. Earning it was optional.';

/** All collectibles, in the order they appear on the shelf. */
export const COLLECTIBLES: readonly CollectibleDef[] = [
  {
    id: 'meshtastic',
    name: 'Meshtastic radio',
    icon: 'tech-meshtastic',
    blurb:
      'Like passing a note along a row of friends: each little radio hands your message to ' +
      'the next, so it crosses hills without internet or a SIM card, and the higher it ' +
      'sits, the more friends it reaches.',
    url: 'https://meshtastic.org',
    linkLabel: 'meshtastic.org, the official open source project',
    // needs Pablo's release
    foundAt: 'Won at table tennis against Pablo. The ball saw everything. It keeps the receipt.',
  },
  {
    id: 'bitcoin-node',
    name: 'Bitcoin node',
    icon: 'tech-node',
    blurb:
      'Like a friend who keeps their own copy of the shared book and checks every new page ' +
      'against the rules themselves, so nobody has to trust a bank.',
    // [F] docs/DEMO-DAY.md §4.6: Felix checks the link first.
    url: 'https://bitcoincore.org',
    linkLabel: 'bitcoincore.org, the open source reference node',
    foundAt: 'Brewed the first Proof of Coffee in the lock-in.',
  },
];

/** A collectible by id, or null. */
export function collectible(id: string): CollectibleDef | null {
  return COLLECTIBLES.find((item) => item.id === id) ?? null;
}
