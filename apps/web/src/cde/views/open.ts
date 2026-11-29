/** CDE view 'open' (stub): open points. */
import './open.css';
import { h } from '../dom';

/** Render the open view into `root`. */
export function render(root: HTMLElement, _args: string[]): void {
  root.append(
    h('h2', { text: 'Open points' }),
    h('p', {
      class: 'cde-muted',
      text: 'Board, open points in CLAUDE.md, code TODOs, git, PRs and issues.',
    }),
  );
}
