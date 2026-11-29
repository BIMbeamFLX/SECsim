/** CDE view 'assets' (stub): assets. */
import './assets.css';
import { h } from '../dom';

/** Render the assets view into `root`. */
export function render(root: HTMLElement, _args: string[]): void {
  root.append(
    h('h2', { text: 'Assets' }),
    h('p', { class: 'cde-muted', text: 'Models, textures, audio and fonts below the asset base.' }),
  );
}
