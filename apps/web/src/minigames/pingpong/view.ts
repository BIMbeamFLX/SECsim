/**
 * DOM and canvas of the table tennis match: a stylised view over the table from behind the
 * player, the scoreboard, subtitles, the lobby and the result card. Draws what logic.ts
 * says; owns no rules.
 */
import '../minigames.css';
import { icon } from '../../ui/icons';
import type { Line } from './commentary';
import { ballHeight, type Difficulty, DIFFICULTIES, type MatchState, RULES, TABLE } from './logic';
import { createTableProjection, type TableProjection } from './projection';

/** Labels of the difficulties. */
export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  chill: 'Chill',
  cohort: 'Cohort',
  demoday: 'Demo Day',
};

/** What the lobby and result cards offer. */
export interface ViewHandlers {
  onPick(difficulty: Difficulty): void;
  onLeave(): void;
  onRematch(): void;
  onToggleSound(): void;
  /** Pointer over the canvas: screen x, or null when it left. */
  onPointer(screenX: number | null): void;
  onServe(): void;
}

/** Content of the result card. */
export interface ResultInfo {
  won: boolean;
  score: string;
  longestRally: number;
  /** Name of the item won, if the win gave a new one. */
  reward: string | null;
  /** One line under the score, e.g. the welcome match's next step. */
  note?: string;
}

/** The view of one session at the table. */
export interface PingPongView {
  readonly root: HTMLElement;
  showLobby(selected: Difficulty, record: { wins: number; losses: number }): void;
  showResult(result: ResultInfo): void;
  hideCards(): void;
  setSubtitle(line: Line | null): void;
  setSoundLabel(muted: boolean): void;
  /** Draw a frame; flash > 0 for a moment after a hit. */
  draw(state: Readonly<MatchState>, flash: number): void;
  /** Table x on the player's paddle line under a screen x. */
  paddleX(screenX: number): number;
  dispose(): void;
}

const COLORS = {
  // Same green and lines as the table in the world (props/models.ts).
  top: '#1f5f3a',
  topFar: '#1b5433',
  line: '#e8e8e2',
  edge: '#123a24',
  leg: '#22272e',
  net: 'rgba(20, 26, 34, 0.75)',
  netTop: '#f2f4f7',
  paddle: '#d23a3a',
  paddleBack: '#1b1b1b',
  handle: '#b0824f',
  ball: '#f7931a',
  shadow: 'rgba(0, 0, 0, 0.35)',
  floor: 'rgba(255, 214, 160, 0.16)',
  // Pablo is a placeholder host without likeness: sand jacket, dark hood, pale blue eyes,
  // as his stand-in figure in the world.
  pabloBody: '#8a6a48',
  pabloHead: '#26231f',
  pabloEyes: '#9fe6ff',
} as const;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent: HTMLElement,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

function button(parent: HTMLElement, text: string, onClick: () => void): HTMLButtonElement {
  const node = element('button', 'pp-button', parent);
  node.type = 'button';
  node.textContent = text;
  node.addEventListener('click', (event) => {
    event.stopPropagation();
    onClick();
  });
  return node;
}

/** Create the view inside container (the HUD). */
export function createPingPongView(container: HTMLElement, handlers: ViewHandlers): PingPongView {
  const root = element('div', 'pp-root', container);
  // Hides the other HUD panels while the table is open (minigames.css).
  container.classList.add('pp-open');
  root.setAttribute('role', 'application');
  root.setAttribute('aria-label', 'Table tennis against Pablo');
  const canvas = element('canvas', 'pp-canvas', root);
  const board = element('div', 'pp-board', root);
  const subtitle = element('div', 'pp-subtitle', root);
  subtitle.setAttribute('role', 'status');
  subtitle.setAttribute('aria-live', 'polite');
  subtitle.hidden = true;
  const hint = element('div', 'pp-hint', root);
  hint.textContent = 'A / D or mouse: move · Space or click: serve · Esc: leave';
  const sound = button(root, '', handlers.onToggleSound);
  sound.classList.add('pp-sound');
  const card = element('div', 'pp-card', root);
  card.hidden = true;
  const ctx = canvas.getContext('2d');
  let projection: TableProjection = createTableProjection(1, 1);
  let shownScore = '';

  /** True for pointer events over the play area, not over a card or a button. */
  const onField = (event: PointerEvent): boolean =>
    !(event.target instanceof Element && event.target.closest('.pp-card, .pp-button'));
  const onMove = (event: PointerEvent): void => {
    if (onField(event)) handlers.onPointer(event.clientX);
  };
  const onLeave = (): void => handlers.onPointer(null);
  const onDown = (event: PointerEvent): void => {
    if (onField(event)) handlers.onServe();
  };
  root.addEventListener('pointermove', onMove);
  root.addEventListener('pointerleave', onLeave);
  root.addEventListener('pointerdown', onDown);

  function fit(): void {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(Math.round(canvas.clientWidth * ratio), 1);
    const height = Math.max(Math.round(canvas.clientHeight * ratio), 1);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (projection.width !== width || projection.height !== height) {
      projection = createTableProjection(width, height);
    }
  }

  function quad(points: readonly [number, number, number][], fill: string): void {
    if (!ctx) return;
    ctx.beginPath();
    points.forEach(([x, y, h], i) => {
      const p = projection.toScreen(x, y, h);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function segment(a: [number, number, number], b: [number, number, number], width: number): void {
    if (!ctx) return;
    const p = projection.toScreen(...a);
    const q = projection.toScreen(...b);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.lineWidth = Math.max(width * ((p.scale + q.scale) / 2), 1);
    ctx.stroke();
  }

  /** Warm pool of light on the floor around the table. */
  function drawFloor(): void {
    if (!ctx) return;
    const centre = projection.toScreen(0, 0.3, -0.76);
    const rx = 2.6 * centre.scale;
    const ry = 1.1 * centre.scale;
    const pool = ctx.createRadialGradient(centre.x, centre.y, 0, centre.x, centre.y, rx);
    pool.addColorStop(0, COLORS.floor);
    pool.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(centre.x, centre.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawTable(): void {
    if (!ctx) return;
    const hl = TABLE.lengthM / 2;
    const hw = TABLE.widthM / 2;
    const legH = -0.76;
    ctx.strokeStyle = COLORS.leg;
    for (const [lx, ly] of [
      [-hw + 0.15, hl - 0.3],
      [hw - 0.15, hl - 0.3],
      [-hw + 0.15, -hl + 0.3],
      [hw - 0.15, -hl + 0.3],
    ]) {
      segment([lx, ly, -0.03], [lx, ly, legH], 0.05);
    }
    quad(
      [
        [-hw, -hl, 0],
        [hw, -hl, 0],
        [hw, -hl, -0.03],
        [-hw, -hl, -0.03],
      ],
      COLORS.edge,
    );
    quad(
      [
        [-hw, -hl, 0],
        [hw, -hl, 0],
        [hw, 0, 0],
        [-hw, 0, 0],
      ],
      COLORS.top,
    );
    quad(
      [
        [-hw, 0, 0],
        [hw, 0, 0],
        [hw, hl, 0],
        [-hw, hl, 0],
      ],
      COLORS.topFar,
    );
    ctx.strokeStyle = COLORS.line;
    const lw = 0.02;
    segment([-hw, -hl, 0], [hw, -hl, 0], lw);
    segment([-hw, hl, 0], [hw, hl, 0], lw);
    segment([-hw, -hl, 0], [-hw, hl, 0], lw);
    segment([hw, -hl, 0], [hw, hl, 0], lw);
    segment([0, -hl, 0], [0, hl, 0], 0.003);
  }

  function drawNet(): void {
    if (!ctx) return;
    const w = TABLE.widthM / 2 + 0.15;
    quad(
      [
        [-w, 0, 0],
        [w, 0, 0],
        [w, 0, TABLE.netM],
        [-w, 0, TABLE.netM],
      ],
      COLORS.net,
    );
    ctx.strokeStyle = COLORS.netTop;
    segment([-w, 0, TABLE.netM], [w, 0, TABLE.netM], 0.012);
  }

  function drawPablo(state: Readonly<MatchState>): void {
    if (!ctx) return;
    const y = RULES.paddleLineM + 0.35;
    const x = state.pablo.x * 0.85;
    const hip = projection.toScreen(x, y, -0.2);
    const shoulder = projection.toScreen(x, y, 0.55);
    const s = shoulder.scale;
    ctx.fillStyle = COLORS.pabloBody;
    ctx.beginPath();
    ctx.moveTo(hip.x - 0.17 * s, hip.y);
    ctx.lineTo(shoulder.x - 0.22 * s, shoulder.y);
    ctx.quadraticCurveTo(shoulder.x, shoulder.y - 0.08 * s, shoulder.x + 0.22 * s, shoulder.y);
    ctx.lineTo(hip.x + 0.17 * s, hip.y);
    ctx.closePath();
    ctx.fill();
    const head = projection.toScreen(x, y, 0.72);
    ctx.fillStyle = COLORS.pabloHead;
    ctx.strokeStyle = COLORS.pabloBody;
    ctx.lineWidth = Math.max(0.012 * s, 1);
    ctx.beginPath();
    ctx.arc(head.x, head.y, 0.11 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLORS.pabloEyes;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(head.x + side * 0.04 * s, head.y - 0.01 * s, 0.016 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // Arm towards his paddle.
    const paddle = projection.toScreen(state.pablo.x, RULES.paddleLineM, 0.18);
    ctx.strokeStyle = COLORS.pabloBody;
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.06 * s;
    ctx.beginPath();
    ctx.moveTo(shoulder.x + 0.16 * s, shoulder.y + 0.04 * s);
    ctx.lineTo(paddle.x, paddle.y);
    ctx.stroke();
  }

  function drawPaddle(x: number, y: number, flash: number, near: boolean): void {
    if (!ctx) return;
    const p = projection.toScreen(x, y, 0.18);
    const r = RULES.paddleHalfM * p.scale * (near ? 0.72 : 0.62);
    ctx.globalAlpha = near ? 0.82 : 1;
    ctx.strokeStyle = COLORS.handle;
    ctx.lineCap = 'round';
    ctx.lineWidth = r * 0.32;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + r * 0.9);
    ctx.lineTo(p.x + (near ? r * 0.35 : 0), p.y + r * 1.7);
    ctx.stroke();
    ctx.fillStyle = near ? COLORS.paddle : COLORS.paddleBack;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 1.35, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = near ? COLORS.paddleBack : COLORS.paddle;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 1.2, r * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (flash > 0) {
      ctx.strokeStyle = `rgba(247, 147, 26, ${flash})`;
      ctx.lineWidth = Math.max(r * 0.15, 1);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * (1.6 + (1 - flash)), r * (1.25 + (1 - flash)), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const trail: { x: number; y: number; h: number }[] = [];
  function drawBall(state: Readonly<MatchState>): void {
    if (!ctx) return;
    const { ball } = state;
    const h = state.phase === 'serve' ? 0.3 : ballHeight(ball);
    const overTable =
      Math.abs(ball.x) <= TABLE.widthM / 2 && Math.abs(ball.y) <= TABLE.lengthM / 2;
    const ground = projection.toScreen(ball.x, ball.y, overTable ? 0 : -0.76);
    ctx.fillStyle = COLORS.shadow;
    ctx.beginPath();
    const sr = RULES.ballRadiusM * ground.scale * 1.6;
    ctx.ellipse(ground.x, ground.y, sr * 1.4, sr * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    trail.push({ x: ball.x, y: ball.y, h });
    if (trail.length > 6) trail.shift();
    trail.forEach((point, i) => {
      const p = projection.toScreen(point.x, point.y, point.h);
      ctx.fillStyle = `rgba(247, 147, 26, ${(i / trail.length) * 0.25})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, RULES.ballRadiusM * p.scale * 1.4, 0, Math.PI * 2);
      ctx.fill();
    });
    const p = projection.toScreen(ball.x, ball.y, h);
    const r = Math.max(RULES.ballRadiusM * p.scale * 1.6, 2);
    const glow = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.1, p.x, p.y, r);
    glow.addColorStop(0, '#ffd9a6');
    glow.addColorStop(1, COLORS.ball);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function setBoard(state: Readonly<MatchState>): void {
    const serve = (side: 'player' | 'pablo'): string =>
      state.server === side && state.phase !== 'over' ? ' •' : '';
    const text =
      `You${serve('player')}  ${state.score.player} : ${state.score.pablo}  ` +
      `Pablo${serve('pablo')}|${DIFFICULTY_LABEL[state.difficulty]} · first to ` +
      `${state.pointsToWin}, win by ${RULES.winBy}`;
    if (text === shownScore) return;
    shownScore = text;
    const [main, sub] = text.split('|');
    board.replaceChildren();
    element('div', 'pp-score', board).textContent = main;
    element('div', 'pp-rules', board).textContent = sub;
    root.dataset.score = `${state.score.player}-${state.score.pablo}`;
  }

  return {
    root,
    showLobby(selected, record): void {
      card.replaceChildren();
      element('h2', 'pp-title', card).textContent = 'Mandatory Fun: table tennis vs Pablo';
      element('p', 'pp-text', card).textContent =
        `First to ${RULES.pointsToWin}, win by ${RULES.winBy}. Win once and Pablo hands over ` +
        'something for your tech stack.';
      const row = element('div', 'pp-row', card);
      DIFFICULTIES.forEach((difficulty, i) => {
        const node = button(row, `${i + 1} · ${DIFFICULTY_LABEL[difficulty]}`, () =>
          handlers.onPick(difficulty),
        );
        if (difficulty === selected) node.classList.add('pp-selected');
      });
      const total = record.wins + record.losses;
      element('p', 'pp-small', card).textContent =
        total > 0
          ? `Your record against Pablo: ${record.wins} won, ${record.losses} lost.`
          : 'Space: start · Esc: back to the island';
      card.hidden = false;
      root.dataset.phase = 'lobby';
    },
    showResult(result): void {
      card.replaceChildren();
      element('h2', 'pp-title', card).textContent = result.won ? 'You win!' : 'Pablo wins';
      element('p', 'pp-text', card).textContent =
        `${result.score} · longest rally ${result.longestRally}`;
      if (result.reward) {
        element('p', 'pp-reward', card).textContent =
          `New in your tech stack: ${result.reward}. Find it bottom left.`;
      }
      if (result.note) element('p', 'pp-small', card).textContent = result.note;
      const row = element('div', 'pp-row', card);
      button(row, 'Space · Rematch', handlers.onRematch);
      button(row, 'E · Back to the island', handlers.onLeave);
      card.hidden = false;
      root.dataset.phase = 'over';
    },
    hideCards(): void {
      card.hidden = true;
      root.dataset.phase = 'match';
    },
    setSubtitle(line): void {
      subtitle.hidden = line === null;
      subtitle.replaceChildren();
      if (!line) return;
      if (line.speaker) element('span', 'pp-speaker', subtitle).textContent = line.speaker;
      subtitle.append(line.text);
    },
    setSoundLabel(muted): void {
      sound.replaceChildren(
        icon(muted ? 'sound-off' : 'sound-on', { size: 's', lead: true }),
        muted ? 'M · Sound off' : 'M · Sound on',
      );
    },
    draw(state, flash): void {
      fit();
      setBoard(state);
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawFloor();
      drawPablo(state);
      drawTable();
      const playerFlash = state.ball.vy > 0 ? flash : 0;
      const pabloFlash = state.ball.vy < 0 ? flash : 0;
      drawPaddle(state.pablo.x, RULES.paddleLineM, pabloFlash, false);
      if (state.ball.y > 0) drawBall(state);
      drawNet();
      if (state.ball.y <= 0) drawBall(state);
      drawPaddle(state.player.x, -RULES.paddleLineM, playerFlash, true);
    },
    paddleX(screenX: number): number {
      const ratio = canvas.width / Math.max(canvas.clientWidth, 1);
      const rect = canvas.getBoundingClientRect();
      return projection.tableX((screenX - rect.left) * ratio, -RULES.paddleLineM);
    },
    dispose(): void {
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('pointerdown', onDown);
      root.remove();
      container.classList.remove('pp-open');
    },
  };
}
