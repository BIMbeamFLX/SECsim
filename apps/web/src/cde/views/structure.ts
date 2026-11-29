/** CDE view 'structure' (stub): structure. */
import './structure.css';
import { h } from '../dom';

/** Render the structure view into `root`. */
export function render(root: HTMLElement, _args: string[]): void {
  root.append(
    h('h2', { text: 'Structure' }),
    h('p', { class: 'cde-muted', text: 'Modules, tests and docs of the repo.' }),
  );
}
