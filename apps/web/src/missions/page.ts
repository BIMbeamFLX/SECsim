/**
 * The phone's Logbook app. Its home is the crew logbook (src/quests/logbook-view.ts): a record
 * of the crew's work with an option to replay reached steps. The page also hosts the phone
 * game of a week (E at its venue), the rooms behind a door, the island scenes and the
 * card table. Closing the phone always returns to the logbook.
 */
import { button, cards, GAMES, node } from './games';
import { type MissionProgress, VENUES } from './progress';
import { MISSIONS } from './rules';
import { venueWeek } from '../quests/log';
import { logbookModel } from '../quests/logbook';
import { LOGBOOK } from '../quests/logbook.data';
import { useLogbookArt } from '../quests/logbook-art';
import { replayPicker } from '../quests/replay-view';
import { renderLogbook } from '../quests/logbook-view';
import { GROUP_REMOVAL } from '../talks/mapsky.data';
import type { Week } from '../world/expeditions/types';
import type { InteriorEntrance } from '../interiors/doors';
import './missions.css';

/**
 * Build the Logbook app over the weeks of this game. `hasVenue` says whether the world has the
 * place with that location number; `onProgress` runs after a phone game has ended.
 */
export function createMissions(
  progress: MissionProgress,
  hasVenue: (nr: number) => boolean,
  onProgress?: () => void,
) {
  const page = node('section');
  page.className = 'menu-page mission-page';
  let stopVisit: (() => void) | undefined;
  let activeVisit: HTMLElement | null = null;
  function leaveVisit(): void {
    activeVisit = null;
    stopVisit?.();
    stopVisit = undefined;
  }
  /** Open the rooms (or, outdoors, the island scenes) of a week; `exit` replaces the way back. */
  async function visit(
    index: number,
    outdoors: boolean,
    entrance?: InteriorEntrance,
    exit?: () => void,
  ): Promise<void> {
    leaveVisit();
    const host = node('div', 'Opening location…');
    page.replaceChildren(host);
    activeVisit = host;
    const back = exit ?? list;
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
  /** Show the crew logbook as the log stands now. */
  function list(): void {
    leaveVisit();
    const log = progress.log;
    const venue = venueWeek(log);
    const placed = venue === null || hasVenue(VENUES[venue]);
    renderLogbook(page, logbookModel(log, placed), replayPicker(progress.quests));
  }
  /** The card table of the harbour bar. */
  function cardTable(): void {
    leaveVisit();
    const field = node('div'),
      controls = node('div'),
      status = node('p');
    status.setAttribute('role', 'status');
    page.replaceChildren(
      node('h3', 'The printing table'),
      field,
      controls,
      status,
      button(LOGBOOK.back, list),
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
  }
  /**
   * Run the phone game of week index + 1. Finishing it ends that week's Demo Day only if that
   * is the current goal; `cheated` then marks the week in the log.
   */
  function play(week: number, cheated: boolean): void {
    leaveVisit();
    const m = MISSIONS[week];
    const field = node('div'),
      controls = node('div'),
      status = node('p');
    field.className = 'mission-field';
    controls.className = 'mission-controls';
    status.setAttribute('role', 'status');
    const back = button(LOGBOOK.back, list);
    page.replaceChildren(
      node('small', `W${week + 1} · ${m.place}`),
      node('h3', m.title),
      node('p', m.brief),
      field,
      controls,
      status,
      back,
    );
    GAMES[week]({
      field,
      controls,
      tell: (message) => {
        status.textContent = message;
      },
      finish: () => {
        progress.finish(week, cheated);
        onProgress?.();
        field.inert = true;
        controls.hidden = true;
        status.textContent = m.result;
        if (week === 1) {
          field.replaceChildren(
            node('strong', 'Cowork · Group chat'),
            node('p', 'Mapsky: “You can keep the copies. All pins still need my signature.”'),
            // Gigi's act, as the money talk ends: its one source is tagged there.
            node('p', GROUP_REMOVAL.slice(1, -1)),
          );
        }
        back.focus({ preventScroll: true });
      },
    });
  }
  list();
  // A crest that arrives while the logbook shows is drawn at once; games and rooms stay put.
  useLogbookArt(page, () => {
    if (page.querySelector('.logbook-replays[open]')) return;
    if (page.firstElementChild?.classList.contains('logbook-title')) list();
  });
  return {
    page,
    /** A door in the world: open the rooms of the current week; `exit` closes the phone. */
    enter(entrance: InteriorEntrance, exit: () => void): void {
      void visit(Math.min(progress.done, MISSIONS.length - 1), false, entrance, exit);
    },
    /** The phone was closed or shows another app: back to the logbook. */
    hide(): void {
      list();
    },
    /**
     * The app is shown. Only E at the venue of the current Demo Day has set the tracking: then
     * that week's game starts. Anywhere else the app is the logbook, as the log stands now.
     */
    arrive(): void {
      const week = progress.tracked;
      progress.track(null);
      if (week !== null && week === progress.quests.venueWeek()) play(week, false);
      else list();
    },
    play,
    /** Open the rooms or the island scenes of week index + 1; the way back is the logbook. */
    visit(index: number, outdoors: boolean): void {
      void visit(index, outdoors);
    },
    cardTable,
  };
}
