/** CDE view 'missions' (stub): missions. */
import './missions.css';
import { h } from '../dom';

/** Render the missions view into `root`. */
export function render(root: HTMLElement, _args: string[]): void {
  root.append(
    h('h2', { text: 'Missions' }),
    h('p', {
      class: 'cde-muted',
      text: 'Missions, objectives and their scripts, with editable lines.',
    }),
  );
}
