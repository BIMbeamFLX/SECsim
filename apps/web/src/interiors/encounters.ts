import { hasHomePlanter } from './models';
import { readStored, writeStored } from '../collectibles/store';
import { NOTICES, checkNotice, createCourier } from './courier';
import { paintNoticeCard, paintRudiNote, stampRudiNote } from './papers';

const courier = createCourier();
const rudi = 'They took a slice. Not a fee. A habit. Hold what you hold.';

/** Put the playable paper and phone interactions beside their physical counterparts. */
export function inspectEncounter(host: HTMLElement, id: string, station: number, refresh: () => void) {
  host.replaceChildren();
  const message = document.createElement('p');
  message.setAttribute('aria-live', 'polite');
  const say = (s: string) => { message.textContent = s; };
  function paper(label: string, words: string) {
    const item = document.createElement('article'), heading = document.createElement('strong');
    heading.textContent = label;
    item.append(heading, document.createElement('br'), words);
    host.append(item);
    return item;
  }
  function action(label: string, click: () => void, parent: HTMLElement = host) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'ui-button'; btn.textContent = label; btn.onclick = click;
    parent.append(btn);
  }
  if (hasHomePlanter(id) && station === 0) {
    const seed = readStored('secsim.farmer.seed');
    if (seed === 'carried') action('Plant Farmer’s seed on the windowsill', () => {
      if (writeStored('secsim.farmer.seed', 'planted')) {
        refresh(); inspectEncounter(host, id, station, refresh);
      } else say('The seed stays with you. Your browser could not save the planting.');
    });
    if (seed === 'planted') paper('Windowsill planter', 'Two small leaves in the terracotta pot.');
  } else if (id === 'dawn-courtyard' && station === 1) {
    NOTICES.forEach((note, i) => {
      const card = paper(['Monday · Gigi', 'New notice · Gigi', 'Replacement · Gigi'][i], note.text);
      action('Compare name and picture', () => say('Both match Gigi. At 06:00 the cat is your only opponent.'), card);
      action('Check Gigi’s seal', () => say(checkNotice(note)), card);
      paintNoticeCard(card, note.signer);
    });
  } else if (id === 'friday-bedroom' && station === 1) {
    [false, true].forEach((authentic, i) => {
      const card = paper('Rudi · message ' + (i + 1), rudi);
      action('Inspect seal', () => {
        card.dataset.seal = authentic ? 'valid' : 'invalid';
        stampRudiNote(card, authentic);
        say(authentic ? 'Orange seal. Signed by Rudi.' : 'Grey seal. The key differs from Rudi’s.');
      }, card);
      paintRudiNote(card);
    });
  } else if (id === 'courier-hatch' && station === 0) {
    const offer = paper('Fresh account? Free.', 'Same name. Same picture. Zero followers.');
    action('Try the fresh account', () => say('“Who’s this?” Neither BrainOrb nor Shadrach follows the new key.'), offer);
    action('Keep my key', () => say('Both still follow you. Take your signed invitation to the harbour by hand.'), offer);
  } else if (id === 'courier-hatch' && station === 1) {
    action('Pack the barbecue invitation', () => say(courier.collect('invitation')));
    action('Pack “BBQ cancelled”', () => say(courier.collect('cancellation')));
  } else if (id === 'harbour-drop') {
    if (station === 0) {
      const state = courier.state();
      paper('Delivery tray', { empty: 'No capsule. Pickup at the Lido courier hatch.',
        cancellation: 'BBQ cancelled. Signed, you. Probably.', invitation: 'Friday barbecue invitation.',
        delivered: 'Friday barbecue invitation, received by Shadrach.' }[state]);
    } else action('Check the capsule seal', () => say(courier.receive()));
  }
  if (host.childElementCount) host.append(message);
}
