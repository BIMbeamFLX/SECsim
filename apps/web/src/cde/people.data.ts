/**
 * Named characters of the CDE: consent only as CLAUDE.md records it (else UNKNOWN_CONSENT),
 * display names from CLAUDE.md or from the game text named in the row's comment. Every row is a
 * character entry in the CDE, with or without a model (sources.ts people).
 */

/** One known character: display name (when CLAUDE.md gives one) and consent state. */
export interface PersonFact {
  name?: string;
  consent: string;
}

const ROSTER = 'Street of SEC roster, opt-in by registration';
const INVENTED = 'invented character';

/** Consent of a character not listed below. */
export const UNKNOWN_CONSENT = 'not recorded in CLAUDE.md';

/** Known characters by id (roster ids equal the file names in assets/models/roster/). */
export const PEOPLE: Readonly<Record<string, PersonFact>> = {
  sandwich: { name: 'Sandwich · The Napfather', consent: 'SEC member. Name and his own script lines approved. Original sandwich mask.' },
  secrab: { name: 'SECrab', consent: ROSTER },
  gigi: { name: 'Gigi', consent: 'Original Riga excerpts only. No cloned voice or new lines.' },
  flx600: { name: 'FLX600', consent: ROSTER },
  franchovy: { name: 'Franchovy', consent: ROSTER },
  brainorb: { name: 'BrainOrb', consent: ROSTER },
  honeybadger: { name: 'Honeybadger', consent: ROSTER },
  shadrach: { name: 'Shadrach', consent: ROSTER },
  saltmonster: { name: 'Salt Monster', consent: ROSTER },
  farmer: { name: 'Farmer', consent: ROSTER },
  handpacker: { name: 'handpacker', consent: ROSTER },
  bitblitboi: { name: 'BitBlitBoi', consent: ROSTER },
  jin: { name: 'Jin', consent: ROSTER },
  megatron: { name: 'Megatron', consent: ROSTER },
  pablo: { name: 'Pablo', consent: 'opt-in open, placeholder without likeness' },
  mapsky: { name: 'Mapsky', consent: INVENTED },
  rudi: { name: 'Rudi Ransom', consent: INVENTED },
  bowline: { name: 'Qiao Lan', consent: INVENTED },
  'senhor-to': { name: 'Senhor Tó', consent: INVENTED },
  graca: { name: 'Dona Graça', consent: INVENTED },
  // CLAUDE.md 2026-11-27: the barbecue chef is a new local; barbecue.data.ts speaks as 'ze' and
  // Pablo calls him 'Zé' there. 'Zé Espetada' is only a proposal in that file.
  ze: { name: 'Zé', consent: INVENTED },
  // CLAUDE.md flatmates 2026-11-22: BrainOrb's over-eager AI agent.
  lgtm: { name: 'LGTM', consent: INVENTED },
  // Story figures (npc/storyFigures.ts) CLAUDE.md does not name; names from the game text.
  // Lines name 'Avó Lurdes' (mesh/lines.data.ts host, npc/flx.data.ts reactions).
  avo: { name: 'Avó Lurdes', consent: UNKNOWN_CONSENT },
  // interiors/rooms.ts: 'Maxi pats his pockets for his seed slip.'
  maxi: { name: 'Maxi', consent: UNKNOWN_CONSENT },
  // bench/lines.data.ts: 'Racoodni sits on the window ledge ...'
  racoodni: { name: 'Racoodni', consent: UNKNOWN_CONSENT },
  // missions/games.ts, week 3: 'Sicher has opened the second counter.'
  sicher: { name: 'Sicher', consent: UNKNOWN_CONSENT },
};

/**
 * Speaker names in the game data that do not slug to a person id, by speaker slug
 * (story.ts speakerSlug). The value is the person id. Speakers not listed match by slug of a
 * person's id or name.
 */
export const SPEAKER_ALIASES: Readonly<Record<string, string>> = {
  // Lines name 'Avó Lurdes'; her figure is avo.glb (interiors/cast.ts: 'avo-balcony').
  'avo-lurdes': 'avo',
  vendor: 'coffee-vendor',
};

/**
 * Speakers that are a role, not a character, by speaker slug: what they stand for. Their lines
 * have a speaker but no person, and no view lists them as a missing character.
 */
export const SPEAKER_ROLES: Readonly<Record<string, string>> = {
  // 'YOU' in beats, taxi and navigation, 'PLAYER' in the intro, 'you' on the Walk.
  you: 'the player',
  player: 'the player',
  // npc/flx.data.ts reactions: "'near' is said by whoever stands closest".
  near: 'whoever stands nearest',
  // wallet/lines.data.ts SWAP_LINES.phone: the swap screen of the player's phone.
  phone: "the player's phone",
};
