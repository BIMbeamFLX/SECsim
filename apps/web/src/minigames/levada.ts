import { ART2D, type Art2dKey, withArt2d } from '../art2d';

/** The painted terraces (batch 2): the backplate of the Games tab and the phone game. */
export const TERRACES_ART: Art2dKey = 'minigames-levada-terraces';

/**
 * The basin floors of the terraces picture, in its 720x236 pixels, downhill: spring, garden,
 * coffee. Each is back left, back right, front right, front left. The water is code over them.
 */
export const BASINS: readonly (readonly (readonly [number, number])[])[] = [
  [[64, 90], [198, 92], [186, 124], [40, 124]],
  [[272, 120], [455, 120], [450, 159], [256, 159]],
  [[535, 158], [690, 158], [684, 195], [525, 195]],
];

/** The water of a terrace: grown from the basin's front edge, full at three measures. */
export function waterScale(amount: number): string {
  return `scaleY(${Math.max(0, Math.min(3, amount)) / 3})`;
}

/** The painted plate: the picture with one water shape per basin ([data-water], downhill). */
export function terracesSvg(url: string): string {
  const { width, height } = ART2D[TERRACES_ART];
  const href = url.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const water = BASINS.map(
    (basin) => `<polygon data-water="" points="${basin.map(([x, y]) => `${x},${y}`).join(' ')}"/>`,
  ).join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" ` +
    'aria-label="Levada terraces. Two sluice gates connect the spring, garden and coffee basins.">' +
    `<image href="${href}" width="${width}" height="${height}"/>` +
    `<g class="levada-water">${water}</g></svg>`
  );
}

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

/**
 * Replayable W1 phone exercise, hosted in the Games tab while the island is paused. `plate` is
 * the phone game's code plate; the painted terraces replace its content once loaded. Without a
 * plate (Games tab) the picture comes in above the beds, which stay the fallback.
 */
export function createLevada(
  showGuide: (replay: boolean) => void,
  onComplete?: () => void,
  plate?: HTMLElement,
): HTMLDetailsElement {
  const game = document.createElement('details');
  game.className = 'games-item levada';
  // Named by the game, like the other Games rows: the phone itself changes in week 4.
  const title = document.createElement('summary');
  const name = document.createElement('span');
  name.className = 'games-name';
  name.textContent = 'The levada';
  title.append(name);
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
  function showWater(): void {
    const water = game.querySelectorAll<SVGElement>('[data-water]');
    water.forEach((shape, i) => { shape.style.transform = waterScale(levels[i] ?? 0); });
  }
  function draw(message: string): void {
    const done = levels.every((amount) => amount === 1);
    levels.forEach((amount, i) => {
      meters[i].textContent = String(amount);
      meters[i].style.setProperty('--fill', `${amount / 3 * 100}%`);
    });
    showWater();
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
  if (plate) {
    plate.classList.add('levada-plate');
    beds.before(plate);
  }
  draw('The spring is full.');
  void withArt2d(TERRACES_ART, (url) => {
    const frame = plate ?? document.createElement('div');
    frame.classList.add('levada-plate');
    frame.innerHTML = terracesSvg(url);
    if (!plate) beds.before(frame);
    game.classList.add('has-plate');
    showWater();
  });
  return game;
}
