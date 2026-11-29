/** CDE view 'npcs' (stub): npcs. */
import './npcs.css';
import { h } from '../dom';

/** Render the npcs view into `root`. */
export function render(root: HTMLElement, _args: string[]): void {
  root.append(
    h('h2', { text: 'NPCs' }),
    h('p', { class: 'cde-muted', text: 'Named characters with rigged models, lines and consent.' }),
  );
}
