/** The same tiny court runs inside the editor, on stage and in the exported game. */
import { ballHeight, createMatch, RULES, TABLE, type MatchInput } from '../minigames/pingpong/logic';
import {
  TAPE_EXIT_X, TAPE_HALF_DEPTH, TAPE_HALF_WIDTH, TAPE_X, TAPE_Y, type TapeSlot,
} from '../minigames/pingpong/tape';
import './portable.css';

interface TableOptions {
  practice?: boolean;
  muted?: boolean;
  onBounce?: () => void;
  onFinish?: (won: boolean) => void;
}

/** Keep the preview on the outgoing ball, before the CPU can return it. */
export function createTableRound(slot: TapeSlot, practice = false, round = 0) {
  const match = createMatch({
    difficulty: 'chill', pointsToWin: 3, winBy: 1, tape: slot, seed: 'table-' + round,
  });
  let sinceTape = Infinity;
  let held = false;
  let serving = false;
  let serveX = 0;
  return {
    state: match.state,
    get serveX() { return serveX; },
    get held() { return held; },
    get sinceTape() { return sinceTape; },
    step(dt: number, input: MatchInput) {
      if (held) return [];
      if (input.serve && match.state.phase === 'serve' && match.state.server === 'player') serving = true;
      const events = match.step(dt, { ...input, serve: serving });
      sinceTape += dt;
      for (const event of events) {
        if (event.type === 'serve') {
          serveX = match.state.ball.x;
          serving = false;
        }
        if (event.type === 'tape') sinceTape = 0;
      }
      if (practice && Number.isFinite(sinceTape) && sinceTape >= 0.2) held = true;
      return events;
    },
  };
}

type Round = ReturnType<typeof createTableRound>;

const half = TABLE.widthM / 2;
const end = TABLE.lengthM / 2;
const line = RULES.paddleLineM;
const tapeY = (TAPE_Y - 0.5) * TABLE.lengthM;
const kick = (slot: TapeSlot) => Math.sign(TAPE_EXIT_X[slot] - TAPE_X[slot]);

/** One projection for the playfield and the inverse pointer mapping at the near paddle. */
function court(width: number, height: number) {
  const depth = Math.min(height * 0.88, width * 1.32);
  const scale = Math.min(width * 0.49, depth * 0.92) / (RULES.reachM + RULES.paddleHalfM);
  const unit = (y: number) => scale * (0.87 - 0.13 * y / line);
  return {
    unit,
    x: (x: number, y: number) => width / 2 + x * unit(y),
    y: (y: number) => height / 2 - y * depth / (2 * line),
    lift: Math.min(depth * 0.1, 38),
  };
}

function paint(ctx: CanvasRenderingContext2D, w: number, h: number, round: Round, slot: TapeSlot) {
  const { state, sinceTape } = round;
  const { ball, score, phase } = state;
  const { x, y, unit, lift } = court(w, h);
  const tapeX = TAPE_X[slot] * half;
  const tx = x(tapeX, tapeY);
  const ty = y(tapeY);
  const opening = score.player + score.pablo === 0 && state.rally <= 1;
  ctx.clearRect(0, 0, w, h);

  function stroke(fromX: number, fromY: number, toX: number, toY: number, colour: string, width = 1) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
    ctx.stroke();
  }

  function quad(cx: number, cy: number, rx: number, ry: number, fill: string | CanvasGradient, dy = 0) {
    ctx.beginPath();
    ctx.moveTo(x(cx - rx, cy + ry), y(cy + ry) + dy);
    ctx.lineTo(x(cx + rx, cy + ry), y(cy + ry) + dy);
    ctx.lineTo(x(cx + rx, cy - ry), y(cy - ry) + dy);
    ctx.lineTo(x(cx - rx, cy - ry), y(cy - ry) + dy);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  // A stepped rim and a brushed blue-green surface.
  const surface = ctx.createLinearGradient(0, y(end), 0, y(-end));
  surface.addColorStop(0, '#0d5a6d');
  surface.addColorStop(0.5, '#108887');
  surface.addColorStop(1, '#146077');
  quad(0, 0, half, end, '#062b3c', 6);
  quad(0, 0, half, end, '#41b1b4', 3);
  quad(0, 0, half, end, surface);
  ctx.strokeStyle = '#c7f5e8';
  ctx.lineWidth = 2;
  ctx.stroke();
  stroke(w / 2, y(-end), w / 2, y(end), '#baf0df99');

  // Tape footprint in simulation coordinates. A chevron marks its sideways kick.
  const tw = half * TAPE_HALF_WIDTH * unit(tapeY);
  const th = ty - y(tapeY + TABLE.lengthM * TAPE_HALF_DEPTH);
  quad(tapeX, tapeY, half * TAPE_HALF_WIDTH, TABLE.lengthM * TAPE_HALF_DEPTH, '#ffae41');
  const dir = kick(slot);
  for (const i of [-0.45, 0, 0.45]) {
    const start = tx + dir * tw * (i - 0.1);
    for (const side of [-1, 1]) {
      stroke(start, ty + th * side * 0.6, start + dir * tw * 0.25, ty, '#623706', 2);
    }
  }

  const post = (half + 0.08) * unit(0);
  const net = Math.max(7, TABLE.netM * lift * 1.8);
  ctx.fillStyle = '#09243add';
  ctx.fillRect(w / 2 - post, h / 2 - net, post * 2, net);
  for (let i = -post; i < post; i += 5) {
    stroke(w / 2 + i, h / 2 - net, w / 2 + i, h / 2, '#96eddf55');
  }
  stroke(w / 2 - post, h / 2 - net, w / 2 + post, h / 2 - net, '#e2fff8', 1.6);
  for (const side of [-1, 1]) {
    const px = w / 2 + side * post;
    stroke(px, h / 2 + 2, px, h / 2 - net - 2, '#77c7d3', 4);
  }

  const bx = x(ball.x, ball.y);
  const by = y(ball.y) - (phase === 'serve' ? -Math.sign(ball.y) * 12 : lift * ballHeight(ball));
  if (opening) {
    ctx.setLineDash([3, 6]);
    const origin = state.rally ? round.serveX : state.player.x;
    stroke(x(origin, -line), y(-line) - 12, tx, ty + th, '#ffe2a388', 1.5);
    ctx.setLineDash([]);
  }

  // Flash at the strip and trace the deflected path while the ball is in flight.
  if (sinceTape < 0.5) {
    ctx.globalAlpha = 1 - sinceTape * 2;
    ctx.beginPath();
    ctx.ellipse(tx, ty, tw + sinceTape * 54, th + sinceTape * 39, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffd58a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (ball.taped && phase === 'rally') stroke(tx, ty, bx, by, '#ffc45a', 2.5);

  function paddle(pos: number, side: number, colour: string) {
    const py = y(side * line);
    const px = x(pos, side * line);
    const size = RULES.paddleHalfM * unit(side * line);
    ctx.lineCap = 'round';
    stroke(px - size + 4, py + 2, px + size - 4, py + 2, '#030f21', 12);
    stroke(px - size + 4, py, px + size - 4, py, colour, 9);
    stroke(px - size + 5, py - 2, px + size - 5, py - 2, '#ffffff88', 2);
    ctx.lineCap = 'butt';
  }
  paddle(state.pablo.x, 1, '#ff7991');
  paddle(state.player.x, -1, '#63ffd5');

  if (phase === 'point' || phase === 'over') return;
  const radius = Math.min(7, Math.max(5, unit(ball.y) * 0.044));
  ctx.beginPath();
  ctx.ellipse(bx, y(ball.y), radius, radius * 0.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#041c2b69';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx, by, radius, 0, Math.PI * 2);
  ctx.fillStyle = ball.taped ? '#ffdf84' : '#fffef6';
  ctx.shadowBlur = ball.taped ? 15 : 6;
  ctx.shadowColor = ball.taped ? '#ff9614' : '#ecfff8';
  ctx.fill();
  ctx.shadowBlur = 0;
}

function sound(initiallyMuted: boolean) {
  let muted = initiallyMuted;
  let ctx: AudioContext | undefined;
  function unlock() {
    if (muted || typeof AudioContext === 'undefined') return;
    try {
      ctx ??= new AudioContext();
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    } catch {
      // A host may deny audio. The point and the tape kick remain visible.
    }
  }
  function ping(hz: number, end: number, duration = 0.075) {
    if (!ctx || muted || ctx.state === 'closed') return;
    const at = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const amp = ctx.createGain();
    oscillator.frequency.setValueAtTime(hz, at);
    oscillator.frequency.exponentialRampToValueAtTime(end, at + duration);
    amp.gain.setValueAtTime(0.09, at);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    oscillator.connect(amp).connect(ctx.destination);
    oscillator.start(at);
    oscillator.stop(at + duration);
  }
  return {
    unlock, ping,
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      unlock();
      ping(540, 780);
    },
    dispose() { if (ctx) void ctx.close().catch(() => {}); },
  };
}

/** All events are local to this instance. The host retains Escape and its own shortcuts. */
export function mountTable(container: HTMLElement, slot: TapeSlot, options: TableOptions = {}): () => void {
  const root = document.createElement('div');
  root.className = 'stt-game';
  function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '') {
    const child = document.createElement(tag);
    child.textContent = text;
    parent.append(child);
    return child;
  }
  const header = add(root, 'div');
  add(header, 'span', options.practice ? 'Practice' : 'First to 3');
  const score = add(header, 'strong');
  if (!options.practice) add(score, 'span', 'You');
  const tally = add(score, 'b');
  if (!options.practice) add(score, 'span', 'CPU');
  const volume = add(header, 'button');
  volume.type = 'button';
  const canvas = add(root, 'canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Table tennis. Space to serve. Drag or use the left and right arrows to move.');
  const ctx = canvas.getContext('2d')!;
  const footer = add(root, 'div');
  const status = add(footer, 'span');
  status.setAttribute('role', 'status');
  const action = add(footer, 'button', 'Serve');
  action.type = 'button';
  container.append(root);

  const audio = sound(options.muted ?? false);
  function showAudio() {
    volume.textContent = audio.muted ? 'Muted' : 'Sound';
    volume.setAttribute('aria-label', 'Sound');
    volume.setAttribute('aria-pressed', String(!audio.muted));
  }
  showAudio();
  volume.onclick = () => {
    audio.toggle();
    showAudio();
    canvas.focus({ preventScroll: true });
  };

  let index = 0;
  let round = createTableRound(slot, options.practice);
  let width = 0;
  let height = 0;
  let stopped = false;
  let frame = 0;
  let last = 0;
  const keys = new Set<string>();
  const input: MatchInput = { move: 0, serve: false, targetX: null };

  function show() {
    const s = round.state;
    const points = options.practice ? slot + ' tape' : s.score.player + ' · ' + s.score.pablo;
    if (tally.textContent !== points) tally.textContent = points;
    const ready = s.phase === 'serve' && s.server === 'player';
    const done = s.phase === 'over';
    const button = round.held ? 'Try again' : done ? 'Rematch' : 'Serve';
    if (action.textContent !== button) action.textContent = button;
    action.hidden = !(ready || round.held || done);
    let hint = 'Drag or use ← → to move';
    if (round.held) hint = kick(slot) < 0 ? 'Tape kicks left!' : 'Tape kicks right!';
    else if (done) hint = s.winner === 'player' ? 'You win!' : 'CPU wins';
    else if (s.phase === 'point') hint = s.lastPoint?.winner === 'player' ? 'Your point!' : 'CPU scores';
    else if (round.sinceTape < 0.55) hint = 'Tape kick!';
    else if (ready) hint = 'Tap or press Space to serve';
    else if (s.phase === 'serve') hint = 'CPU serving';
    else if (options.practice) hint = 'Watch the orange tape';
    if (status.textContent !== hint) status.textContent = hint;
    if (width && height) paint(ctx, width, height, round, slot);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    show();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  function tick(now: number) {
    let elapsed = Math.min((now - last) / 1000, 0.08);
    last = now;
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    input.move = Number(right) - Number(left);
    while (elapsed > 0 && !round.held && round.state.phase !== 'over') {
      const dt = Math.min(elapsed, 1 / 100);
      elapsed -= dt;
      const events = round.step(dt, input);
      input.serve = false;
      for (const event of events) {
        switch (event.type) {
          case 'hit': audio.ping(event.by === 'player' ? 640 : 490, 190); break;
          case 'bounce': audio.ping(330, 190, 0.05); break;
          case 'tape':
            audio.ping(620, 1450, 0.16);
            options.onBounce?.();
            break;
          case 'point': audio.ping(490, event.winner === 'player' ? 920 : 230, 0.21); break;
          case 'over': options.onFinish?.(event.winner === 'player'); break;
        }
        if (stopped) return;
      }
    }
    show();
    frame = round.held || round.state.phase === 'over' ? 0 : requestAnimationFrame(tick);
  }

  function serve() {
    canvas.focus({ preventScroll: true });
    audio.unlock();
    if (round.held || round.state.phase === 'over') {
      round = createTableRound(slot, options.practice, ++index);
      input.targetX = null;
    }
    input.serve = true;
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  action.onclick = serve;
  canvas.onkeydown = (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code === 'Space' || e.code === 'Enter') {
      if (!e.repeat) serve();
    } else if (['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD'].includes(e.code)) {
      keys.add(e.code);
      input.targetX = null;
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  canvas.onkeyup = (e) => { keys.delete(e.code); };
  canvas.onblur = () => keys.clear();
  function steer(e: PointerEvent) {
    if (!width || options.practice) return;
    const pointer = e.clientX - canvas.getBoundingClientRect().left;
    input.targetX = (pointer - width / 2) / court(width, height).unit(-line);
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    serve();
    steer(e);
  };
  canvas.onpointermove = (e) => {
    if (frame && e.isPrimary && (e.pointerType === 'mouse' || canvas.hasPointerCapture(e.pointerId))) steer(e);
  };
  canvas.focus({ preventScroll: true });

  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    audio.dispose();
    root.remove();
  };
}
