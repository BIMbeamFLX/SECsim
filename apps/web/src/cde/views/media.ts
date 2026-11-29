/** CDE view 'media' (stub): voice-over and mission videos. */
import './media.css';
import { h } from '../dom';

/** Render the media view into `root`. */
export function render(root: HTMLElement, _args: string[]): void {
  root.append(
    h('h2', { text: 'Media' }),
    h('p', {
      class: 'cde-muted',
      text: 'Voice-over coverage per speaker and lore file, '
        + 'and the videos that belong to missions.',
    }),
  );
}
