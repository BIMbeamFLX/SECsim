import { SLOTS } from './model';
import { mountTable } from './portable';

const slot = SLOTS.find((position) => position === document.documentElement.dataset.tape);
if (!slot) throw new Error('Missing tape position');
mountTable(document.querySelector('main')!, slot, {
  muted: new URLSearchParams(location.search).get('audio') === '0',
});
