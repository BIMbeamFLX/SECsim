/**
 * Consent facts of named characters, only as CLAUDE.md records them. Add a row only with a
 * source in CLAUDE.md; everyone else shows UNKNOWN_CONSENT.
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
  secrab: { name: 'SECrab', consent: ROSTER },
  gigi: { name: 'Gigi', consent: ROSTER },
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
};
