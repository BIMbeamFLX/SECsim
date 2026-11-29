import { button, cards, GAMES, node } from './games';
import { type MissionProgress, VENUES } from './progress';
import { MISSIONS } from './rules';
import { readStored } from '../collectibles/store';
import type { Week } from '../world/expeditions/types';
import type { InteriorEntrance } from '../interiors/doors';
import './missions.css';

export function createMissions(
  progress: MissionProgress,
  trackVenue: (week: number) => void,
  hasVenue: (nr: number) => boolean,
  outing?: (kind: import('./bayOutings').BayOuting) => void,
  onProgress?: () => void,
) {
  const page = node('section');
  page.className = 'menu-page mission-page';
  let stopVisit: (() => void) | undefined;
  let activeVisit: HTMLElement | null = null;
  function leaveVisit() {
    activeVisit = null;
    stopVisit?.();
    stopVisit = undefined;
  }
  async function visit(
    index: number,
    outdoors: boolean,
    entrance?: InteriorEntrance,
    exit?: () => void,
  ) {
    leaveVisit();
    const host = node('div', 'Opening location…');
    page.replaceChildren(host);
    activeVisit = host;
    const back = exit ?? (() => brief(index));
    try {
      const week = (index + 1) as Week;
      if (outdoors) {
        const { mountExpedition } = await import('../world/expeditions/view');
        if (activeVisit !== host) return;
        host.replaceChildren();
        stopVisit = mountExpedition(host, week, back);
      } else {
        const { openChapterInterior } = await import('../interiors');
        if (activeVisit !== host) return;
        host.replaceChildren();
        stopVisit = openChapterInterior(week, host, back, entrance);
      }
    } catch {
      if (activeVisit === host)
        host.replaceChildren(node('p', 'The location could not be opened.'), button('Back', back));
    }
  }
  function list() {
    leaveVisit();
    const title = node('h3', 'Weekly missions');
    const count = node('p', `${progress.done} of ${MISSIONS.length} complete`);
    page.replaceChildren(title, count);
    MISSIONS.forEach((mission, week) => {
      const prefix = week < progress.done ? '✓ ' : '';
      const item = button(`${prefix}W${week + 1} · ${mission.title}`, () => brief(week));
      item.disabled = week > progress.done;
      page.append(item);
    });
  }
  function brief(week: number) {
    leaveVisit();
    const m = MISSIONS[week];
    page.replaceChildren(
      node('small', `W${week + 1} · ${m.place}`),
      node('h3', m.title),
      node('p', m.brief),
      button('Play mission', () => play(week)),
      button('Visit indoor locations', () => void visit(week, false)),
      button('Visit island locations', () => void visit(week, true)),
    );
    if (outing && week === 0)
      page.append(button('Join Wednesday’s crew at the cowork', () => outing('workshop')));
    if (outing && (week === 2 || week === 3)) {
      page.append(button('Photograph the bank handoff', () => outing('photo')));
      if (readStored('secsim.bank-photo.relay') === 'retained') {
        page.append(node('p', 'As long as one relay keeps it, it stays.'));
      }
    }
    if (week === 2)
      page.append(
        button('Play cards at the harbour bar', () => {
          const field = node('div'),
            controls = node('div'),
            status = node('p');
          status.setAttribute('role', 'status');
          page.replaceChildren(
            node('h3', 'The printing table'),
            field,
            controls,
            status,
            button('Back', () => brief(week)),
          );
          cards({
            field,
            controls,
            tell: (message) => {
              status.textContent = message;
            },
            finish: () => {
              controls.replaceChildren();
              status.textContent = 'Two coffees. The second one took twice as many cards.';
            },
          });
        }),
      );
    if (outing && week === 5) page.append(button('Lead the waterfront walk', () => outing('walk')));
    if (progress.tracked === week)
      page.append(
        button('Stop tracking', () => {
          progress.track(null);
          brief(week);
        }),
      );
    else if (hasVenue(VENUES[week])) page.append(button('Track location', () => trackVenue(week)));
    page.append(button('All weeks', list));
  }
  function play(week: number) {
    const m = MISSIONS[week];
    const field = node('div'),
      controls = node('div'),
      status = node('p');
    field.className = 'mission-field';
    controls.className = 'mission-controls';
    status.setAttribute('role', 'status');
    page.replaceChildren(
      node('small', `W${week + 1} · ${m.place}`),
      node('h3', m.title),
      node('p', m.brief),
      field,
      controls,
      status,
      button('All weeks', list),
    );
    GAMES[week]({
      field,
      controls,
      tell: (message) => {
        status.textContent = message;
      },
      finish: () => {
        progress.finish(week);
        onProgress?.();
        field.inert = true;
        controls.hidden = true;
        status.textContent = m.result;
        if (week === 1) {
          field.replaceChildren(
            node('strong', 'Cowork · Group chat'),
            node('p', 'Mapsky: “You can keep the copies. All pins still need my signature.”'),
            node('p', 'Gigi removed Mapsky from the group.'),
            node('p', 'Shadrach’s laptop is still serving the map.'),
          );
        }
        const next = week + 1;
        const proceed =
          next < MISSIONS.length
            ? button(`Continue to W${next + 1}`, () => brief(next))
            : button('Finish campaign', list);
        status.after(proceed);
        proceed.focus({ preventScroll: true });
      },
    });
  }
  list();
  return {
    page,
    enter(entrance: InteriorEntrance, exit: () => void) {
      void visit(Math.min(progress.done, MISSIONS.length - 1), false, entrance, exit);
    },
    hide() {
      if (activeVisit) list();
    },
    arrive() {
      const week = progress.tracked;
      if (week !== null) brief(week);
    },
  };
}
