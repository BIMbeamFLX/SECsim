/** CDE view 'map' (stub): world map. */
import './map.css';
import { h } from '../dom';

/** Render the map view into `root`. */
export function render(root: HTMLElement, _args: string[]): void {
  root.append(
    h('h2', { text: 'World map' }),
    h('p', {
      class: 'cde-muted',
      text: 'The world and the 21 mission places, with their board items.',
    }),
  );
}
