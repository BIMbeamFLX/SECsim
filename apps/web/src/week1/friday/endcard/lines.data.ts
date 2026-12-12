/**
 * The words of week 1's end card (docs/W1-DEMO-SPEC.md section 4). Every row is PROPOSAL
 * wording for Felix and at most 100 characters; {name} slots are filled by index.ts. Fetched
 * items go by name, stand-ins as "borrowed". Nobody real speaks here: the card is a receipt.
 */
export const END_CARD = {
  title: 'End of week 1',
  money: "Paid in sats: {sats} · Paid by card: {cards} · The bank's cut: {cut}",
  haul: 'For the demo: {coffee}, {adapters}, {ticket}',
  items: {
    coffee: {
      box: 'market coffee',
      nephew: 'market coffee via the nephew',
      missing: 'borrowed coffee',
    },
    adapters: { fetched: 'crate adapters', missing: 'borrowed adapters' },
    ticket: { fetched: 'ticket 9999', missing: 'borrowed ticket' },
  },
  seals: 'Seals checked: {seals}.',
  sealParts: {
    notice: "BrainOrb's notice",
    noticeLgtm: "BrainOrb's notice (LGTM did it)",
    messages: 'two messages',
  },
  /** No seal checked at all: the week's lesson, as a receipt line. */
  noSeals: 'Seals checked: none. LGTM approved them all anyway.',
  photo: 'Photographed by the bank: once.',
  /** With the bank's own copy (flag ticket-photo) on Thursday. */
  photoFiled: 'Photographed by the bank: once. On file since Monday.',
  table: 'Demo: Steal the Table. Orange tape, {slot}. One office on a coffee break.',
  demo: 'Demo: Proof of Coffee. Shown, tasted, verified.',
  footer: 'That was week 1 of the demo. Week 2 is rougher.',
  /** A beta build ends here (VITE_DEMO_END=w1): no Continue. */
  beta: 'Week 2 sails after the beta. Friday night is yours until then.',
  continue: 'Continue to week 2',
  stay: 'Stay on Friday',
  /** At the flat door while the card is closed. */
  door: "E · The week's receipt",
  /** After Continue, at 09:00. */
  toast: { title: 'Week 2 begins.', note: 'Same crew. Rougher seas.' },
} as const;
