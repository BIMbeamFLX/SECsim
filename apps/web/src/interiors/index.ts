import { openHome } from '../flat/home';
import { inspectEncounter } from './encounters';
import { howtoNeeded, openHowtoCard } from '../ui/howto';
import { INTERIORS, type Interior } from './rooms';
import { createInteriorView } from './view';
import type { InteriorEntrance } from './doors';
import './interiors.css';

function button(text: string, click: () => void) {
  const control = document.createElement('button');
  control.type = 'button';
  control.className = 'ui-button';
  control.textContent = text; control.onclick = click;
  return control;
}

/** Browse one chapter's interiors from the mission or doorway. Closing the host frees GPU resources. */
export function openChapterInterior(week: number, host: HTMLElement, onExit: () => void,
  entrance?: InteriorEntrance): () => void {
  const rooms = INTERIORS.filter(room => entrance ? entrance.ids.includes(room.id) : room.week === week);
  const root = document.createElement('section');
  root.className = 'chapter-interior';
  host.replaceChildren(root);
  let view: ReturnType<typeof createInteriorView> | undefined;
  let home: ReturnType<typeof openHome> | undefined;
  function release() { home?.dispose(); home = undefined; view?.dispose(); view = undefined; }
  function dispose() { release(); root.remove(); }
  const exit = () => { dispose(); onExit(); };

  function enter(room: Interior) {
    release();
    if (room.id === 'old-town-flat') {
      try {
        root.replaceChildren();
        home = openHome(root, rooms.length > 1 ? list : exit, false,
          (host, refresh) => inspectEncounter(host, room.id, 0, refresh));
        return;
      } catch { /* Keep the accessible station list on devices without WebGL. */ }
    }
    const title = document.createElement('h3'), stage = document.createElement('div');
    title.textContent = room.name; title.tabIndex = -1;
    stage.className = 'interior-stage';
    const controls = document.createElement('div'), status = document.createElement('p');
    controls.className = 'interior-stations'; status.setAttribute('role', 'status');
    const wide = button('Whole room', () => view?.overview());
    const encounter = document.createElement('div');
    encounter.className = 'interior-encounter';
    function showOverview() {
      wide.hidden = true; encounter.replaceChildren();
      status.textContent = 'Tap the floor to walk, or choose a station.';
    }
    wide.hidden = true;
    const inspect = (i: number) => {
      status.textContent = room.stations[i].detail; wide.hidden = !view;
      inspectEncounter(encounter, room.id, i, () => view?.refresh());
    };
    for (const [i, station] of room.stations.entries())
      controls.append(button(station.label, () => { if (view) view.visit(i); else inspect(i); }));
    root.replaceChildren(title, stage, controls, status, encounter, wide);
    if (rooms.length > 1) root.append(button('Other rooms', list));
    root.append(button('Leave interior', exit));
    try {
      view = createInteriorView(stage, room, inspect, showOverview);
      showOverview();
    } catch {
      stage.hidden = true;
      status.textContent = '3D view unavailable. Select a station to inspect it.';
    }
    title.focus({preventScroll: true});
    // Explain the two checks before opening the board starts LGTM’s one-minute timer.
    if (room.id === 'dawn-courtyard' && howtoNeeded('notices')) {
      openHowtoCard('notices', { container: document.body });
    }
  }
  function list() {
    release();
    const heading = document.createElement('h3');
    heading.textContent = entrance?.name ?? 'Week ' + week + ' · Interiors'; heading.tabIndex = -1;
    root.replaceChildren(heading, ...rooms.map(r => button(r.name, () => enter(r))), button('Back', exit));
    heading.focus({preventScroll: true});
  }
  if (rooms.length === 1) enter(rooms[0]); else list();
  return dispose;
}
