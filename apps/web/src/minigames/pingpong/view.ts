/**
 * DOM and canvas of the table tennis match: a stylised view over the table from behind the
 * player, the scoreboard, subtitles, the lobby and the result card. Draws what logic.ts
 * says; owns no rules.
 */
import '../minigames.css';
import pabloFigure from './pablo-forehand.webp?url';
import { type Art2dKey, cssUrl, withArt2d } from '../../art2d';
import { icon } from '../../ui/icons';
import type { Line } from './commentary';
import { ballHeight, type Difficulty, DIFFICULTIES, type MatchState, RULES, TABLE } from './logic';
import { createTableProjection, type TableProjection } from './projection';
import { TAPE_EXIT_X, TAPE_HALF_DEPTH, TAPE_HALF_WIDTH, TAPE_X, TAPE_Y } from './tape';
import { lobbyRule } from './welcome';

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
  /** The handheld's saved sync time, only for a W1 win. */
  consoleSync: string | null;
  /** One line under the score, e.g. the welcome match's next step. */
  note?: string;
}

/** The view of one session at the table. */
export interface PingPongView {
  readonly root: HTMLElement;
  /** welcome: the story's welcome match is pending, so the card states its rule and no levels. */
  showLobby(
    selected: Difficulty,
    record: { wins: number; losses: number },
    welcome?: boolean,
  ): void;
  showResult(result: ResultInfo): void;
  hideCards(): void;
  /** on: a welcome match runs, so the board's rule line states its rule and promise. */
  setWelcome(on: boolean): void;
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

/** Backdrop of the match: the covered cowork courtyard at dusk, below the asset base. */
export const COURTYARD_ART = 'minigames-pingpong-courtyard' satisfies Art2dKey;

/** Painted paddles: the player's near one seen from behind (red), Pablo's far one (black). */
export const PADDLE_ART = {
  near: 'minigames-paddles-near',
  far: 'minigames-paddles-far',
} as const satisfies Record<string, Art2dKey>;

/** The head of both 256 px paddle pictures: its centre and its width, picture pixels. */
export const PADDLE_HEAD = { x: 127.5, y: 90, width: 144, size: 256 } as const;

/**
 * Where a paddle picture goes so its head is centred on (x, y) and headWidth wide, the width
 * of the code paddle's head; it scales evenly, so the picture never stretches.
 */
export function paddleSpriteBox(
  x: number,
  y: number,
  headWidth: number,
): { x: number; y: number; w: number; h: number } {
  const scale = headWidth / PADDLE_HEAD.width;
  const side = PADDLE_HEAD.size * scale;
  return { x: x - PADDLE_HEAD.x * scale, y: y - PADDLE_HEAD.y * scale, w: side, h: side };
}

/** Create the view inside container (the HUD). */
export function createPingPongView(container: HTMLElement, handlers: ViewHandlers): PingPongView {
  const root = element('div', 'pp-root', container);
  // Hides the other HUD panels while the table is open (minigames.css).
  container.classList.add('pp-open');
  root.setAttribute('role', 'application');
  // needs Pablo's release
  root.setAttribute('aria-label', 'Table tennis against Pablo');
  void withArt2d(COURTYARD_ART, (url) => {
    root.style.setProperty('--pp-courtyard-art', cssUrl(url));
    root.classList.add('pp-courtyard-art');
  });
  const canvas = element('canvas', 'pp-canvas', root);
  const board = element('div', 'pp-board', root);
  const scoreRow = element('div', 'pp-score', board);
  const cards = (['You', 'Pablo'] as const).map((name) => {
    const card = element('div', 'pp-score-card', scoreRow);
    const label = element('span', 'pp-score-name', card);
    label.textContent = name;
    const number = element('strong', 'pp-score-number', card);
    return { card, number };
  });
  const rules = element('div', 'pp-rules', board);
  const subtitle = element('div', 'pp-subtitle', root);
  subtitle.setAttribute('role', 'status');
  subtitle.setAttribute('aria-live', 'polite');
  subtitle.hidden = true;
  const hint = element('div', 'pp-hint', root);
  hint.textContent = 'A / D or mouse: move · Space or click: serve · Esc: leave';
  const tapeCue = button(root, '', handlers.onServe);
  tapeCue.classList.add('pp-tape-cue');
  element('strong', '', tapeCue).textContent = 'Orange tape   ›››';
  element('span', '', tapeCue).textContent =
    'The first bounce kicks right. Try A / D or move your mouse. Your paddle hits automatically.';
  element('b', '', tapeCue).textContent = 'Space or click to serve';
  const sound = button(root, '', handlers.onToggleSound);
  sound.classList.add('pp-sound');
  const card = element('div', 'pp-card', root);
  card.hidden = true;
  const ctx = canvas.getContext('2d');
  const opponent = document.createElement('img');
  opponent.src = pabloFigure;
  // The painted paddles replace the canvas paddles once loaded; until then code draws them.
  const paddles: { near: HTMLImageElement | null; far: HTMLImageElement | null } = {
    near: null,
    far: null,
  };
  for (const side of ['near', 'far'] as const) {
    void withArt2d(PADDLE_ART[side], (_url, image) => {
      paddles[side] = image;
    });
  }
  let projection: TableProjection = createTableProjection(1, 1);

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

  /** The chevrons point the way the ball will jump. Keep the strip flat in table space. */
  function drawTape({ tape, ball, phase }: Readonly<MatchState>): void {
    if (!ctx || !tape) return;
    const x = TAPE_X[tape] * TABLE.widthM / 2;
    const y = (TAPE_Y - 0.5) * TABLE.lengthM;
    const w = TAPE_HALF_WIDTH * TABLE.widthM / 2;
    const d = TAPE_HALF_DEPTH * TABLE.lengthM;
    const dir = Math.sign(TAPE_EXIT_X[tape] - TAPE_X[tape]);
    const point = (u: number, v: number): [number, number, number] => [x + dir * u * w, y + v * d, 0];
    quad([point(-1, -1), point(1, -1), point(1, 1), point(-1, 1)], '#ff8b1c');
    ctx.strokeStyle = '#ffd783';
    segment(point(-1, 0.92), point(1, 0.92), 0.01);
    ctx.strokeStyle = '#a03f0f';
    segment(point(-1, -0.92), point(1, -0.92), 0.01);
    for (const u of [-0.3, 0.3]) {
      quad([
        point(u - 0.3, -0.68), point(u, -0.68), point(u + 0.33, 0),
        point(u, 0.68), point(u - 0.3, 0.68), point(u + 0.03, 0),
      ], '#392312');
    }
    if (phase !== 'rally' || !ball.taped) return;
    const t = (ball.y - ball.landY) / (RULES.paddleLineM - ball.landY);
    const impactX = ball.x - ball.vx * ((ball.y - ball.landY) / ball.vy);
    const p = projection.toScreen(impactX, y);
    const r = p.scale * (0.06 + t * 0.25);
    ctx.strokeStyle = `rgba(255, 235, 157, ${1 - t})`;
    ctx.lineWidth = Math.max(1, p.scale * 0.015);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.43, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Pop away from the kick so the ball and Pablo's return stay readable.
    ctx.save();
    ctx.translate(p.x - dir * p.scale * 0.46, p.y - p.scale * (0.07 + 0.14 * t));
    ctx.rotate(-dir * 0.13);
    ctx.globalAlpha = Math.min(1, (1 - t) * 4);
    ctx.font = `italic 900 ${p.scale * 0.16}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = p.scale * 0.034;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#392312';
    ctx.fillStyle = '#ffdf78';
    ctx.strokeText('BOING!', 0, 0);
    ctx.fillText('BOING!', 0, 0);
    ctx.restore();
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
    ctx.strokeStyle = 'rgba(230, 220, 192, .40)';
    for (let i = 0; i <= 36; i++) {
      const x = w * (2 * i / 36 - 1);
      segment([x, 0, 0], [x, 0, TABLE.netM], .002);
    }
    for (const height of [.25, .5, .75]) {
      segment([-w, 0, TABLE.netM * height], [w, 0, TABLE.netM * height], .002);
    }
    ctx.strokeStyle = COLORS.netTop;
    segment([-w, 0, TABLE.netM], [w, 0, TABLE.netM], 0.012);
  }

  // Six poses rendered from the courtyard rig. Register the racket grip to the
  // playable paddle, so the ball and the actor agree at contact on every viewport.
  const grip = [[98,132], [110,128], [123,124], [136,119], [148,115], [159,110]];
  function drawPablo(state: Readonly<MatchState>, hit: number): void {
    if (!ctx || !opponent.complete || !opponent.naturalWidth) return;
    const paddle = projection.toScreen(state.pablo.x, RULES.paddleLineM, .18);
    const frame = Math.round(5 * Math.sin(hit * Math.PI));
    const unit = projection.toScreen(0, RULES.paddleLineM + .35).scale * 1.98 / 400;
    const [gx, gy] = grip[frame];
    const handleEnd = RULES.paddleHalfM * paddle.scale * .62 * 1.7;
    ctx.save();
    ctx.translate(paddle.x, paddle.y + handleEnd);
    if (state.difficulty === 'chill') ctx.scale(-1, 1);
    ctx.drawImage(opponent, frame * 320, 0, 320, 400, -gx * unit, -gy * unit,
      320 * unit, 400 * unit);
    ctx.restore();
  }

  /** The canvas paddle, the fallback of the painted one: handle, rubber and its rim. */
  function drawCodePaddle(p: { x: number; y: number }, r: number, near: boolean): void {
    if (!ctx) return;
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
  }

  function drawPaddle(x: number, y: number, flash: number, near: boolean): void {
    if (!ctx) return;
    const p = projection.toScreen(x, y, 0.18);
    const r = RULES.paddleHalfM * p.scale * (near ? 0.72 : 0.62);
    ctx.globalAlpha = near ? 0.82 : 1;
    const sprite = near ? paddles.near : paddles.far;
    if (sprite) {
      // Head as wide as the code head (2.7 r), so the hit zone reads the same.
      const b = paddleSpriteBox(p.x, p.y, r * 2.7);
      ctx.drawImage(sprite, b.x, b.y, b.w, b.h);
    } else {
      drawCodePaddle(p, r, near);
    }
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

  let lastBoard = '';
  let welcoming = false;
  function setBoard(state: Readonly<MatchState>): void {
    const score = `${state.score.player}-${state.score.pablo}`;
    const server = state.phase === 'over' ? '' : state.server;
    const winBy = state.winBy ?? RULES.winBy;
    const key = `${score}/${server}/${state.pointsToWin}/${winBy}/${state.difficulty}/${welcoming}`;
    if (key === lastBoard) return;
    lastBoard = key;
    for (const [i, side] of (['player', 'pablo'] as const).entries()) {
      const { card, number } = cards[i];
      card.classList.toggle('pp-serving', server === side);
      const value = String(state.score[side]);
      if (value === number.textContent) continue;
      if (state.score[side] > Number(number.textContent) &&
          !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        number.animate([{ transform: 'rotateX(-65deg)' }, { transform: 'rotateX(0)' }],
          { duration: 170, easing: 'ease-out' });
      }
      number.textContent = value;
    }
    // The welcome match skips the lobby: its rule and promise stand here while it runs.
    const sub = welcoming
      ? lobbyRule(true)
      : `${DIFFICULTY_LABEL[state.difficulty]} · first to ${state.pointsToWin}, win by ${winBy}`;
    if (rules.textContent !== sub) rules.textContent = sub;
    if (root.dataset.score !== score) root.dataset.score = score;
  }

  return {
    root,
    showLobby(selected, record, welcome = false): void {
      card.replaceChildren();
      element('h2', 'pp-title', card).textContent = 'Mandatory Fun: table tennis vs Pablo';
      element('p', 'pp-text', card).textContent = lobbyRule(welcome);
      if (!welcome) {
        const row = element('div', 'pp-row', card);
        DIFFICULTIES.forEach((difficulty, i) => {
          const node = button(row, `${i + 1} · ${DIFFICULTY_LABEL[difficulty]}`, () =>
            handlers.onPick(difficulty),
          );
          if (difficulty === selected) node.classList.add('pp-selected');
        });
      }
      const total = record.wins + record.losses;
      element('p', 'pp-small', card).textContent =
        total > 0 && !welcome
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
        element('p', 'pp-reward', card).textContent = result.consoleSync
          ? `${result.reward} added to your tech stack.`
          : `New in your tech stack: ${result.reward}. Find it bottom left.`;
      }
      if (result.consoleSync) {
        const loan = element('figure', 'pp-loan', card);
        const lcd = element('div', 'pp-handheld', loan);
        element('span', '', lcd).textContent = 'TUE · TIN SYNC';
        element('strong', '', lcd).textContent = result.consoleSync;
        element('figcaption', '', loan).textContent =
          // needs Pablo's release
          'Pablo lends you his old handheld. Fátima synced it to the sardine tin.';
      }
      if (result.note) element('p', 'pp-small', card).textContent = result.note;
      const row = element('div', 'pp-row', card);
      if (result.consoleSync) {
        const next = button(row, 'Space / E · Continue to Demo Day', handlers.onLeave);
        next.classList.add('pp-selected');
        button(row, 'Rematch', handlers.onRematch);
      } else {
        button(row, 'Space · Rematch', handlers.onRematch);
        button(row, 'E · Back to the island', handlers.onLeave);
      }
      card.hidden = false;
      root.dataset.phase = 'over';
    },
    hideCards(): void {
      card.hidden = true;
      root.dataset.phase = 'match';
    },
    setWelcome(on): void {
      welcoming = on;
      rules.classList.toggle('pp-rules-welcome', on);
      root.classList.toggle('pp-taped', on);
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
      root.classList.toggle('pp-waiting', state.phase === 'serve' && state.waiting);
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawFloor();
      drawPablo(state, state.ball.vy < 0 ? flash : 0);
      drawTable();
      drawTape(state);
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
