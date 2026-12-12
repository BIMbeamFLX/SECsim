import { SIGNAL } from './soundDemo.data';

/** Optional paper prototype. The portable table remains independent of the workshop. */
export function soundDemo(): HTMLElement {
  const panel = document.createElement('div');
  panel.className = 'stt-signal';
  const line = document.createElement('div');
  line.setAttribute('role', 'status');
  const button = document.createElement('button');
  button.className = 'stt-key';
  button.textContent = 'Sandwich · Run sound demo';
  panel.append(line, button);
  let step = 0;
  button.onclick = () => {
    const [, who, text] = SIGNAL[step];
    line.textContent = who + ' · ' + text;
    panel.classList.toggle('received', step === 5);
    step = (step + 1) % SIGNAL.length;
    button.textContent = SIGNAL[step][0];
  };
  return panel;
}
