import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { controlGroups } from '../src/ui/controls';
import { HOWTO } from '../src/ui/howto.data';
import { manoeuvreIcon } from '../src/ui/hud';
import { isIconName } from '../src/ui/icons';
import {
  BENCH_CHIP_ICON,
  CHECK_ICON,
  HOWTO_ICONS,
  LOOK_ICON,
  MENU_BUTTON_ICON,
  MENU_ROW_ICONS,
  MOUSE_ICONS,
  RADIO_ICONS,
  TAXI_TAG_ICONS,
  TOAST_ICONS,
  TURN_ICONS,
  WALLET_ICONS,
} from '../src/ui/iconSlots';
import { KEY_ICONS } from '../src/ui/keycaps';

const SRC = join(import.meta.dirname, '..', 'src');
const read = (path: string): string => readFileSync(join(SRC, path), 'utf8');

/** Every slot table holds registered names only. */
const TABLES = {
  TURN_ICONS,
  MOUSE_ICONS,
  TOAST_ICONS,
  WALLET_ICONS,
  RADIO_ICONS,
  MENU_ROW_ICONS,
  HOWTO_ICONS,
  TAXI_TAG_ICONS,
};

describe('icon slots in the HUD, the phone and the cards (ORDERS-b3.md)', () => {
  it('names registered icons only', () => {
    for (const [table, slots] of Object.entries(TABLES)) {
      for (const name of Object.values(slots)) expect(isIconName(name), `${table} ${name}`).toBe(true);
    }
    for (const name of [MENU_BUTTON_ICON, CHECK_ICON, LOOK_ICON, BENCH_CHIP_ICON]) {
      expect(isIconName(name), name).toBe(true);
    }
  });

  it('turns the goal chip arrows by manoeuvre', () => {
    expect(manoeuvreIcon('left')).toBe(TURN_ICONS.left);
    expect(manoeuvreIcon('sharp-right')).toBe(TURN_ICONS.right);
    expect(manoeuvreIcon('u-turn')).toBe(TURN_ICONS.uTurn);
    expect(manoeuvreIcon('arrive')).toBe(TURN_ICONS.arrive);
    expect(manoeuvreIcon(null)).toBe(TURN_ICONS.straight);
  });

  it('gives the mouse hints their own marks', () => {
    expect(KEY_ICONS.Drag).toBe(MOUSE_ICONS.drag);
    expect(KEY_ICONS.Wheel).toBe(MOUSE_ICONS.wheel);
    expect(KEY_ICONS.Click).toBe(MOUSE_ICONS.click);
  });

  it('marks every how-to card and its controls group with its slot icon', () => {
    const slot: Record<string, keyof typeof HOWTO_ICONS> = {
      levada: 'levada',
      mesh: 'firstLight',
      pingpong: 'pingpong',
      notices: 'seal',
      lockin: 'lockin',
      bench: 'bench',
      decline: 'decline',
      seal: 'seal',
      catch: 'catch',
      convince: 'convince',
    };
    for (const [id, entry] of Object.entries(HOWTO)) {
      expect(entry.icon, id).toBe(HOWTO_ICONS[slot[id]]);
    }
    const groups = controlGroups();
    expect(groups.find((group) => group.heading === 'How-to cards')?.icon).toBe(
      MENU_ROW_ICONS.howtoCards,
    );
    expect(groups.find((group) => group.heading === 'Intro')?.icon).toBe(MENU_ROW_ICONS.intro);
  });

  it('wires each slot from the slot table, not by a literal glyph', () => {
    const wired: [string, string[]][] = [
      ['ui/hud.ts', ['icon(MENU_BUTTON_ICON', 'TURN_ICONS.uTurn']],
      ['objectives/view.ts', ['TOAST_ICONS[kind]']],
      ['objectives/director.ts', ["STORY.toastS, 'newItem')"]],
      ['game.ts', ["story.toast(title, note, 'taxiUnlocked')"]],
      ['wallet/view.ts', ['icon(WALLET_ICONS.euro', 'icon(WALLET_ICONS.sats']],
      ['audio/radio.ts', ['RADIO_ICONS.on : RADIO_ICONS.muted']],
      ['ui/playerPortrait.ts', ['icon(CHECK_ICON']],
      ['quests/logbook-view.ts', ['icon(CHECK_ICON']],
      ['missions/games.ts', ['icon(CHECK_ICON']],
      ['bench/view.ts', ['iconSvg(CHECK_ICON']],
      ['ui/howto.ts', ['icon(LOOK_ICON']],
      ['bench/hud.ts', ['icon(BENCH_CHIP_ICON']],
      ['taxi/view.ts', ['TAXI_TAG_ICONS[destination.tag]']],
      ['quests/cheats-view.ts', ['MENU_ROW_ICONS.newGame']],
      [
        'ui/menu.ts',
        [
          'MENU_ROW_ICONS.howtoCards',
          'MENU_ROW_ICONS.showCardsAgain',
          'MENU_ROW_ICONS.soundEffects',
          'MENU_ROW_ICONS.music,',
          'MENU_ROW_ICONS.musicVolume',
          'MENU_ROW_ICONS.flxMuted',
          'MENU_ROW_ICONS.routeLine',
          'MENU_ROW_ICONS.apps',
        ],
      ],
    ];
    for (const [file, needles] of wired) {
      const text = read(file);
      for (const needle of needles) expect(text, `${file}: ${needle}`).toContain(needle);
    }
    // The old glyphs are gone from their slots.
    expect(read('ui/playerPortrait.ts')).not.toContain("'✓'");
    expect(read('missions/missions.css')).not.toContain('content: "✓ "; color: var(--ui-phosphor)');
    for (const file of ['missions/missions.css', 'missions/games.ts', 'bench/view.ts']) {
      expect(read(file), file).not.toContain('✓');
    }
  });
});

describe('beacon plate mark', () => {
  it('puts the ship wheel orange into the 2D goal plate before the goal name', async () => {
    const { BEACON_ICON } = await import('../src/ui/iconSlots');
    expect(BEACON_ICON).toBe('ship-wheel');
    const story = read('objectives/index.ts');
    expect(story).toContain("plate.body.innerHTML = iconSvg(BEACON_ICON, { size: 's' });");
    expect(story).toContain('plate.body.append(def.label);');
    expect(read('ui/anchors.css')).toMatch(/\.anchor-goal \.anchor-body \.ui-icon \{\s*color: var\(--ui-orange\);/);
  });
});

describe('goal chip verbs of week 1', () => {
  it('gives every objective of the first hour a verb and the chip its icon', async () => {
    const { OBJECTIVES } = await import('../src/objectives/data');
    const { VERB_ICONS } = await import('../src/ui/iconSlots');
    const { goalChip } = await import('../src/ui/hud');
    const verbs = OBJECTIVES.map((objective) => objective.verb);
    expect(verbs).toEqual([
      'ride', 'catch', 'dinner', 'sleep', 'cowork', 'pitch', 'lido', 'pay',
      'ride', 'dinner', 'pay', 'taxi', 'sleep', 'coffee', 'sleep', 'seal', 'crate', 'sleep',
      'bank', 'sleep', 'lockIn', 'tableTennis', 'demo', 'dinner', 'notes', 'weekEnd', 'freeTime',
    ]);
    // Every verb has an icon of the existing set: no new icon for the new steps.
    for (const verb of verbs) expect(verb && verb in VERB_ICONS, verb).toBe(true);
    const chip = goalChip({ objective: { text: 'Beat Pablo once', distanceM: 9, verb: 'tableTennis' } }, null);
    expect(chip?.verbIcon).toBe(VERB_ICONS.tableTennis);
    expect(goalChip({ objective: { text: 'Go', distanceM: 1 } }, null)?.verbIcon).toBeNull();
    const director = read('objectives/director.ts');
    expect(director).toContain('...(def.verb ? { verb: def.verb } : {})');
    expect(director).toContain('...(next.verb ? { verb: next.verb } : {})');
  });
});
