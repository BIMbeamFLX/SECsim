import { DAY_NAME } from '../calendar/days';
import { safeStorage } from '../collectibles/store';
import { replaySession, type ReplayFrame } from '../util/gameStorage';
import { LOGBOOK } from './logbook.data';
import { replayBoundary, replayGroups, replayLabel, replayStorage } from './replay';
import type { QuestStore } from './store';

const copy = LOGBOOK.replay;

/** The phone keeps the original scene paused, including during conversations and rides. */
export let replayOpen = false;

function play(store: QuestStore, step: string, label: string, status: HTMLElement): void {
  const ended = replayBoundary(store.state, step);
  if (!ended || replayOpen || replaySession) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'mission-replay';
  dialog.setAttribute('aria-label', copy.title);
  const bar = document.createElement('header');
  const name = document.createElement('strong');
  name.textContent = copy.playing + label;
  const back = document.createElement('button');
  back.className = 'ui-button';
  back.textContent = copy.back;
  const frame: ReplayFrame = document.createElement('iframe');
  frame.title = label;
  const url = new URL(location.pathname, location.origin);
  const params = new URLSearchParams(location.search);
  for (const key of ['theme', 'audio', 'quality', 'scale', 'howto', 'world', 'voice']) {
    const value = params.get(key);
    if (value !== null) url.searchParams.set(key, value);
  }
  // The frame owns a single game instance. No story step, flags or debug options in the URL.
  url.searchParams.set('intro', '0');
  url.searchParams.set('replay', '1');
  frame.src = url.href;
  function leave(completed: boolean): void {
    if (!dialog.open) return;
    dialog.close();
    replayOpen = false;
    try {
      frame.missionReplay?.dispose?.();
    } finally {
      dialog.remove();
      status.textContent = completed ? copy.finished : copy.note;
    }
  }
  frame.missionReplay = {
    step,
    storage: replayStorage(safeStorage(), step),
    onStep(id) {
      // Defer disposal until the director has finished dispatching the step.
      if (ended(id)) queueMicrotask(() => leave(true));
      else name.textContent = copy.playing + (replayLabel(id) ?? label);
    },
  };
  back.onclick = () => leave(false);
  dialog.oncancel = (event) => {
    event.preventDefault();
    leave(false);
  };
  dialog.onkeydown = (event) => event.stopPropagation();
  bar.append(name, back);
  dialog.append(bar, frame);
  document.body.append(dialog);
  dialog.showModal();
  replayOpen = true;
  frame.focus();
}

/** Open only the reached steps. A single mission can have several starting points. */
export function replayPicker(store: QuestStore): HTMLElement | null {
  if (replaySession) return null;
  const groups = replayGroups(store.state);
  if (!groups.length) return null;
  const picker = document.createElement('details');
  picker.className = 'logbook-replays';
  const summary = document.createElement('summary');
  summary.textContent = copy.title;
  const count = document.createElement('span');
  count.textContent = String(groups.reduce((n, group) => n + group.entries.length, 0));
  summary.append(count);
  const status = document.createElement('p');
  status.className = 'logbook-note';
  status.setAttribute('role', 'status');
  status.textContent = copy.note;
  picker.append(summary, status);
  // Put the latest mission within thumb reach. Keep its steps in story order.
  for (const { quest, entries } of groups.reverse()) {
    const title = document.createElement('h4');
    title.className = 'logbook-head';
    title.textContent = DAY_NAME[quest.day] + (quest.id === 'sunday' ? '' : ' · ' + quest.title);
    picker.append(title);
    for (const { id, label, current } of entries) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.replay = id;
      button.textContent = label;
      const tag = document.createElement('span');
      tag.textContent = current ? copy.current : copy.play;
      button.append(tag);
      button.onclick = () => play(store, id, label, status);
      picker.append(button);
    }
  }
  return picker;
}
