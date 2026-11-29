/** CDE view 'lore' (stub): lore. */
import './lore.css';
import { h } from '../dom';

/** Render the lore view into `root`. */
export function render(root: HTMLElement, _args: string[]): void {
  root.append(
    h('h2', { text: 'Lore' }),
    h('p', { class: 'cde-muted', text: 'Every lore file and its strings, editable in place.' }),
  );
}
