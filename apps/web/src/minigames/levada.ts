/** One gate opening carries one measure of water down to the next terrace. */
export type Terraces = readonly [number, number, number];
export const SPRING: Terraces = [3, 0, 0];

export function pour(levels: Terraces, gate: 0 | 1): Terraces {
  if (levels[gate] === 0) return levels;
  const next: [number, number, number] = [...levels];
  next[gate]--;
  next[gate + 1]++;
  return next;
}

/** Replayable W1 phone exercise, hosted in the Games tab while the island is paused. */
export function createLevada(showGuide: (replay: boolean) => void, onComplete?: () => void): HTMLDetailsElement {
  const game = document.createElement('details');
  game.className = 'games-item levada';
  const title = document.createElement('summary');
  title.textContent = 'SicherPhone · The levada';
  const body = document.createElement('div');
  body.className = 'levada-body';
  const goal = document.createElement('p');
  goal.textContent = 'Leave one measure of water on each terrace before the coffee dries up.';
  const beds = document.createElement('div');
  beds.className = 'levada-beds';
  const labels = ['Spring', 'Garden', 'Coffee'];
  const meters = labels.map((label) => {
    const bed = document.createElement('div');
    const level = document.createElement('strong');
    bed.append(label, level);
    beds.append(bed);
    return level;
  });
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  let levels = SPRING;
  const gates = (['Open upper sluice', 'Open lower sluice'] as const).map((label, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ui-button';
    button.textContent = label;
    button.onclick = () => {
      const next = pour(levels, index === 0 ? 0 : 1);
      const dry = next === levels;
      levels = next;
      draw(dry ? 'The gate opens. Three pebbles enjoy the breeze.' :
        levels[2] > 1 ? 'Double espresso. The garden would like a word. Refill to try again.' :
        'One measure flows downhill.');
    };
    return button;
  });
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'ui-button';
  reset.textContent = 'Refill spring';
  reset.onclick = () => { levels = SPRING; draw('Spring refilled.'); };
  function draw(message: string): void {
    const done = levels.every((amount) => amount === 1);
    levels.forEach((amount, i) => {
      meters[i].textContent = String(amount);
      meters[i].style.setProperty('--fill', `${amount / 3 * 100}%`);
    });
    gates.forEach((button) => { button.disabled = done; });
    if (done) onComplete?.();
    status.textContent = done ? 'Coffee watered. The bank is still on hold.' : message;
  }
  const help = document.createElement('button');
  help.type = 'button';
  help.className = 'ui-button';
  help.textContent = 'How to play';
  help.onclick = () => showGuide(true);
  game.addEventListener('toggle', () => { if (game.open) showGuide(false); });
  body.append(goal, beds, ...gates, reset, status, help);
  game.append(title, body);
  draw('The spring is full.');
  return game;
}
