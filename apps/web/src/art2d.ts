/**
 * 2D art (backdrops, props, portraits, UI pictures) below the asset base. The files are WebP,
 * published by tools/assets/art2d.py from the rows of tools/assets/art2d.json; the keys here are
 * the `asset` ids of those rows (tests/art2d.test.ts keeps both in step).
 *
 * A slot asks for its picture and swaps it in only once it has loaded. While it loads, and when
 * it fails (no asset folder, server down), the slot keeps its own look (CSS or a code drawing),
 * never a broken image.
 */

import { ASSET_BASE } from './assets';

/** One published picture: path below `assets/` of the asset base, size in pixels. */
export interface Art2dFile {
  readonly path: string;
  readonly width: number;
  readonly height: number;
  /** True when the picture has a transparent background. */
  readonly alpha: boolean;
}

/** A picture at art2d/<path>.webp. */
function pic(path: string, width: number, height: number, alpha: boolean): Art2dFile {
  return { path: `art2d/${path}.webp`, width, height, alpha };
}

/** Every published 2D picture, by the asset id of its manifest row. */
export const ART2D = {
  'ui-loading': pic('ui/loading', 1664, 936, false),
  'lockin-title': pic('lockin/title', 1664, 936, false),
  'minigames-pingpong-courtyard': pic('minigames/pingpong-courtyard', 1664, 936, false),
  'intro-office-clock': pic('intro/office-clock', 512, 512, true),
  'intro-hour-flower': pic('intro/hour-flower', 128, 160, true),
  'seal-stone-outside': pic('seal/stone-outside', 320, 400, true),
  'seal-stone-face': pic('seal/stone-face', 320, 400, true),
  'seal-ink-pad-purple': pic('seal/ink-pad-purple', 256, 128, true),
  'seal-ink-pad-orange': pic('seal/ink-pad-orange', 256, 128, true),
  'intro-tick': pic('intro/tick', 128, 128, true),
  'intro-cross': pic('intro/cross', 128, 128, true),
  'ui-stamp': pic('ui/stamp', 640, 200, true),
  'ui-sats-burst': pic('ui/sats-burst', 128, 128, true),
  'intro-bank-brochure': pic('intro/bank-brochure', 1792, 664, false),
  'intro-cabin-tray': pic('intro/cabin-tray', 1600, 576, false),
  'intro-trolley': pic('intro/trolley', 320, 272, false),
  'world-kiosk-board': pic('world/kiosk-board', 1024, 192, false),
  'lockin-shadrach': pic('lockin/shadrach', 400, 660, true),
  'lockin-grey-gentleman': pic('lockin/grey-gentleman', 320, 640, true),
  'portraits-builder': pic('portraits/builder', 160, 160, false),
  'portraits-graca': pic('portraits/graca', 160, 160, false),
  'portraits-vendor-unimpressed': pic('portraits/vendor-unimpressed', 160, 160, false),
  'portraits-vendor-approving': pic('portraits/vendor-approving', 160, 160, false),
  'cutouts-coffee-vendor': pic('cutouts/coffee-vendor', 288, 480, true),
  'lockin-items-fob': pic('lockin/items/fob', 256, 256, true),
  'lockin-items-slip': pic('lockin/items/slip', 256, 256, true),
  'lockin-items-note': pic('lockin/items/note', 256, 256, true),
  'lockin-items-printed-note': pic('lockin/items/printed-note', 256, 256, true),
  'lockin-items-card': pic('lockin/items/card', 256, 256, true),
  'lockin-items-page': pic('lockin/items/page', 256, 256, true),
  'ui-crests-w1': pic('ui/crests/w1', 128, 128, true),
  'ui-crests-w2': pic('ui/crests/w2', 128, 128, true),
  'ui-crests-w3': pic('ui/crests/w3', 128, 128, true),
  'ui-crests-w4': pic('ui/crests/w4', 128, 128, true),
  'ui-crests-w5': pic('ui/crests/w5', 128, 128, true),
  'ui-crests-w6': pic('ui/crests/w6', 128, 128, true),
  'ui-phone-frame': pic('ui/phone-frame', 820, 1460, true),
  'ui-phone-wallpaper': pic('ui/phone-wallpaper', 816, 1056, false),
  'ui-start-gate': pic('ui/start-gate', 1664, 936, false),
  'lockin-walls-north': pic('lockin/walls/north', 1600, 900, false),
  'lockin-walls-east': pic('lockin/walls/east', 1600, 900, false),
  'lockin-walls-south': pic('lockin/walls/south', 1600, 900, false),
  'lockin-walls-west': pic('lockin/walls/west', 1600, 900, false),
  'lockin-stage': pic('lockin/stage', 1600, 900, false),
  'lockin-audience': pic('lockin/audience', 1600, 367, true),
  'lockin-backs-brainorb': pic('lockin/backs/brainorb', 256, 320, true),
  'lockin-backs-bitblitboi': pic('lockin/backs/bitblitboi', 256, 320, true),
  'lockin-backs-shadrach': pic('lockin/backs/shadrach', 256, 320, true),
  'lockin-backs-franchovy': pic('lockin/backs/franchovy', 256, 320, true),
  'lockin-backs-crew-1': pic('lockin/backs/crew-1', 256, 320, true),
  'lockin-backs-crew-2': pic('lockin/backs/crew-2', 256, 320, true),
  'lockin-backs-crew-3': pic('lockin/backs/crew-3', 256, 320, true),
  'lockin-objects-machine': pic('lockin/objects/machine', 504, 588, true),
  'lockin-objects-clock': pic('lockin/objects/clock', 396, 168, true),
  'lockin-objects-cart-up': pic('lockin/objects/cart-up', 420, 384, true),
  'lockin-objects-cart-down': pic('lockin/objects/cart-down', 420, 384, true),
  'lockin-objects-board': pic('lockin/objects/board', 432, 432, true),
  'lockin-objects-note': pic('lockin/objects/note', 144, 144, true),
  'lockin-objects-checker': pic('lockin/objects/checker', 312, 372, true),
  'lockin-objects-drawer': pic('lockin/objects/drawer', 264, 204, true),
  'lockin-objects-door': pic('lockin/objects/door', 324, 624, true),
  'lockin-objects-grill': pic('lockin/objects/grill', 180, 155, true),
  'lockin-objects-glass-closed': pic('lockin/objects/glass-closed', 360, 360, true),
  'lockin-objects-glass-open': pic('lockin/objects/glass-open', 360, 360, true),
  'lockin-objects-node-desk': pic('lockin/objects/node-desk', 336, 216, true),
  'lockin-objects-mushrooms': pic('lockin/objects/mushrooms', 130, 125, true),
  'lockin-objects-oldnet': pic('lockin/objects/oldnet', 168, 192, true),
  'lockin-objects-cat': pic('lockin/objects/cat', 240, 132, true),
  'lockin-objects-keywall': pic('lockin/objects/keywall', 384, 456, true),
  'lockin-objects-box-closed': pic('lockin/objects/box-closed', 228, 276, true),
  'lockin-objects-box-open': pic('lockin/objects/box-open', 228, 276, true),
  'lockin-objects-book': pic('lockin/objects/book', 336, 180, true),
  'lockin-objects-press': pic('lockin/objects/press', 168, 348, true),
  'lockin-bank-desk': pic('lockin/bank/desk', 672, 564, true),
  'lockin-bank-printer-empty': pic('lockin/bank/printer-empty', 180, 156, true),
  'lockin-bank-printer-full': pic('lockin/bank/printer-full', 180, 156, true),
  'lockin-bank-recovery': pic('lockin/bank/recovery', 144, 96, true),
  'lockin-bank-key': pic('lockin/bank/key', 96, 48, true),
  'lockin-bank-ticket': pic('lockin/bank/ticket', 84, 144, true),
  'lockin-bank-card': pic('lockin/bank/card', 192, 96, true),
  'lockin-icons-anchor': pic('lockin/icons/anchor', 96, 96, true),
  'lockin-icons-banana': pic('lockin/icons/banana', 96, 96, true),
  'lockin-icons-cup': pic('lockin/icons/cup', 96, 96, true),
  'lockin-icons-fish': pic('lockin/icons/fish', 96, 96, true),
  'lockin-icons-octopus': pic('lockin/icons/octopus', 96, 96, true),
  'lockin-icons-parrot': pic('lockin/icons/parrot', 96, 96, true),
  'lockin-icons-star': pic('lockin/icons/star', 96, 96, true),
  'lockin-icons-wave': pic('lockin/icons/wave', 96, 96, true),
  'seal-die-1': pic('seal/die-1', 192, 192, true),
  'seal-die-2': pic('seal/die-2', 192, 192, true),
  'seal-die-3': pic('seal/die-3', 192, 192, true),
  'seal-die-4': pic('seal/die-4', 192, 192, true),
  'seal-die-5': pic('seal/die-5', 192, 192, true),
  'seal-die-6': pic('seal/die-6', 192, 192, true),
  'seal-hand': pic('seal/hand', 288, 192, true),
  'seal-pen': pic('seal/pen', 224, 112, true),
  'seal-napkin': pic('seal/napkin', 352, 352, true),
  'seal-bank-napkin': pic('seal/bank-napkin', 720, 300, true),
  'seal-routes-aisle': pic('seal/routes/aisle', 832, 532, false),
  'seal-routes-middle': pic('seal/routes/middle', 832, 532, false),
  'seal-routes-window': pic('seal/routes/window', 832, 532, false),
  'catch-cup-calm': pic('catch/cup-calm', 320, 320, true),
  'catch-cup-splash': pic('catch/cup-splash', 320, 320, true),
  'minigames-paddles-near': pic('minigames/paddles/near', 256, 256, true),
  'minigames-paddles-far': pic('minigames/paddles/far', 256, 256, true),
  'talks-w1-title': pic('talks/w1/title', 512, 384, true),
  'talks-w1-apps': pic('talks/w1/apps', 512, 384, true),
  'talks-w1-server': pic('talks/w1/server', 512, 384, true),
  'talks-w1-tam': pic('talks/w1/tam', 512, 384, true),
  'talks-w1-data': pic('talks/w1/data', 512, 384, true),
  'talks-w1-revenue': pic('talks/w1/revenue', 512, 384, true),
  'talks-w1-pay': pic('talks/w1/pay', 512, 384, true),
  'talks-w1-ask': pic('talks/w1/ask', 512, 384, true),
  'talks-w1-crash': pic('talks/w1/crash', 512, 384, false),
  'talks-w1-mesh': pic('talks/w1/mesh', 512, 384, true),
  'howto-levada': pic('howto/levada', 480, 224, false),
  'howto-pingpong': pic('howto/pingpong', 480, 224, false),
  'howto-lockin': pic('howto/lockin', 480, 224, false),
  'howto-decline': pic('howto/decline', 480, 224, false),
  'howto-seal': pic('howto/seal', 480, 224, false),
  'howto-catch': pic('howto/catch', 480, 224, false),
  'howto-convince': pic('howto/convince', 480, 224, false),
  'minigames-levada-terraces': pic('minigames/levada-terraces', 720, 236, false),
  'world-rooftop-sign': pic('world/rooftop-sign', 1024, 256, false),
  'world-gate-sign': pic('world/gate-sign', 1024, 256, false),
  'world-talks-banner': pic('world/talks-banner', 1024, 64, false),
  'world-pingpong-poster': pic('world/pingpong-poster', 1024, 512, false),
  'world-bar-band': pic('world/bar-band', 1024, 64, false),
  'world-poncha-board': pic('world/poncha-board', 512, 1024, false),
  'world-flag-cloth': pic('world/flag-cloth', 1024, 640, false),
  'world-bank-fascia-lit': pic('world/bank-fascia-lit', 1024, 128, false),
  'world-bank-fascia-dead': pic('world/bank-fascia-dead', 1024, 128, false),
  'world-atm-idle': pic('world/atm-idle', 1024, 512, false),
  'world-atm-printing': pic('world/atm-printing', 1024, 512, false),
  'world-sicherbot-neutral': pic('world/sicherbot-neutral', 512, 512, false),
  'world-sicherbot-smile': pic('world/sicherbot-smile', 512, 512, false),
  'world-zarco-plaque': pic('world/zarco-plaque', 1024, 256, false),
  'world-memorial-plaque': pic('world/memorial-plaque', 512, 512, false),
  'world-memorial-correction': pic('world/memorial-correction', 512, 128, false),
  'world-noticeboard-face': pic('world/noticeboard-face', 1024, 512, false),
  'world-noticeboard-header': pic('world/noticeboard-header', 1024, 256, false),
  'world-notices': pic('world/notices', 1024, 512, false),
  'world-jar-label': pic('world/jar-label', 512, 256, false),
  'world-taxi-rank': pic('world/taxi-rank', 512, 256, false),
  'world-door-plaque': pic('world/door-plaque', 1024, 256, false),
  'world-scooter-plate': pic('world/scooter-plate', 256, 256, true),
  'rooms-dawn-notice-board': pic('rooms/dawn-notice-board', 128, 256, false),
  'rooms-dawn-notice-card': pic('rooms/dawn-notice-card', 640, 400, false),
  'rooms-rudi-note': pic('rooms/rudi-note', 640, 320, false),
  'rooms-wax-orange': pic('rooms/wax/orange', 128, 128, true),
  'rooms-wax-grey': pic('rooms/wax/grey', 128, 128, true),
  'rooms-wax-purple': pic('rooms/wax/purple', 128, 128, true),
  'intro-fieldguide-calendar': pic('intro/fieldguide/calendar', 400, 400, true),
  'intro-fieldguide-pizza': pic('intro/fieldguide/pizza', 400, 400, true),
  'intro-fieldguide-postcard': pic('intro/fieldguide/postcard', 400, 400, true),
  'intro-fieldguide-switch': pic('intro/fieldguide/switch', 400, 400, true),
  'intro-fieldguide-hands': pic('intro/fieldguide/hands', 640, 192, true),
  'intro-seat-note': pic('intro/seat-note', 600, 640, false),
  'intro-safety-card': pic('intro/safety-card', 610, 662, false),
  'ui-map-frame': pic('ui/map-frame', 716, 716, true),
  'ui-log-header': pic('ui/log-header', 716, 200, false),
  'ui-day-card-sunday': pic('ui/day-card/sunday', 840, 280, false),
  'ui-day-card-monday': pic('ui/day-card/monday', 840, 280, false),
  'ui-day-card-tuesday': pic('ui/day-card/tuesday', 840, 280, false),
  'ui-day-card-wednesday': pic('ui/day-card/wednesday', 840, 280, false),
  'ui-day-card-thursday': pic('ui/day-card/thursday', 840, 280, false),
  'ui-day-card-friday': pic('ui/day-card/friday', 840, 280, false),
  'ui-taxi-ride': pic('ui/taxi-ride', 640, 360, false),
  'ui-bank-seal': pic('ui/bank-seal', 64, 64, true),
  'ui-collect-radio': pic('ui/collect/radio', 128, 128, true),
  'ui-collect-node': pic('ui/collect/node', 128, 128, true),
  'catch-fob-dry': pic('catch/fob-dry', 320, 268, true),
  'catch-fob-wet': pic('catch/fob-wet', 320, 268, true),
  'minigames-convince-sticker': pic('minigames/convince/sticker', 64, 64, true),
  'minigames-convince-taxi-sign': pic('minigames/convince/taxi-sign', 192, 64, true),
  'minigames-decline-desk': pic('minigames/decline/desk', 1024, 136, false),
  'rooms-builder-body': pic('rooms/builder-body', 512, 1024, true),
  'talks-w2-tablet': pic('talks/w2/tablet', 512, 384, true),
  'talks-w2-cantino': pic('talks/w2/cantino', 512, 384, true),
  'talks-w2-agloe': pic('talks/w2/agloe', 512, 384, true),
  'talks-w2-datum': pic('talks/w2/datum', 512, 384, true),
  'talks-w2-tiles': pic('talks/w2/tiles', 512, 384, true),
  'talks-w2-gateway': pic('talks/w2/gateway', 512, 384, true),
  'talks-w2-osm': pic('talks/w2/osm', 512, 384, true),
  'talks-w2-timechain': pic('talks/w2/timechain', 512, 384, true),
  'talks-w2-nostr': pic('talks/w2/nostr', 512, 384, true),
  'talks-w2-summary': pic('talks/w2/summary', 512, 384, true),
  'talks-kickoff-title': pic('talks/kickoff/title', 512, 384, true),
  'talks-kickoff-fish': pic('talks/kickoff/fish', 512, 384, true),
  'talks-kickoff-language': pic('talks/kickoff/language', 512, 384, true),
  'talks-kickoff-rule': pic('talks/kickoff/rule', 512, 384, true),
  'talks-kickoff-rice': pic('talks/kickoff/rice', 512, 384, true),
  'talks-kickoff-seal': pic('talks/kickoff/seal', 512, 384, true),
  'talks-kickoff-time': pic('talks/kickoff/time', 512, 384, true),
  'talks-kickoff-clock': pic('talks/kickoff/clock', 512, 384, true),
  'talks-kickoff-where': pic('talks/kickoff/where', 512, 384, true),
  'talks-kickoff-rabbit': pic('talks/kickoff/rabbit', 512, 384, true),
  'mesh-stickers-under': pic('mesh/stickers/under', 256, 256, true),
  'mesh-stickers-par': pic('mesh/stickers/par', 256, 256, true),
  'mesh-stickers-over': pic('mesh/stickers/over', 256, 256, true),
  'howto-firstlight': pic('howto/firstlight', 480, 224, false),
  'airport-arrivals': pic('airport/arrivals', 1536, 288, false),
  'airport-belt': pic('airport/belt', 1024, 320, false),
  'airport-welcome': pic('airport/welcome', 1536, 768, false),
  'airport-bank-lightbox': pic('airport/bank-lightbox', 1024, 1536, false),
  'airport-tour-band': pic('airport/tour-band', 1024, 144, false),
  'office-posters-banked': pic('office/posters/banked', 682, 1024, false),
  'office-posters-pillar': pic('office/posters/pillar', 682, 1024, false),
  'office-posters-idle': pic('office/posters/idle', 682, 1024, false),
  'office-notes-taped': pic('office/notes/taped', 512, 768, false),
  'office-notes-laminated': pic('office/notes/laminated', 512, 768, false),
  'office-banner': pic('office/banner', 1536, 336, false),
  'office-pillar-plaque': pic('office/pillar-plaque', 1024, 320, false),
  'office-pillar-poster': pic('office/pillar-poster', 768, 1024, false),
  'office-whiteboard': pic('office/whiteboard', 1536, 936, false),
  'office-screens-chrome': pic('office/screens/chrome', 1024, 640, false),
  'office-screens-sheet': pic('office/screens/sheet', 1024, 640, false),
  'office-screens-slides': pic('office/screens/slides', 1024, 640, false),
  'office-screens-it': pic('office/screens/it', 1024, 640, false),
  'office-screens-suspended': pic('office/screens/suspended', 1024, 640, false),
  'office-city': pic('office/city', 1536, 768, false),
  'zine-cover': pic('zine/cover', 1664, 936, false),
  'zine-z0': pic('zine/z0', 1536, 1024, false),
  'zine-z1': pic('zine/z1', 1536, 1024, false),
  'zine-z2': pic('zine/z2', 1536, 1024, false),
  'zine-z3': pic('zine/z3', 1536, 1024, false),
  'zine-z4': pic('zine/z4', 1536, 1024, false),
  'zine-z5': pic('zine/z5', 1536, 1024, false),
  'zine-z6': pic('zine/z6', 1536, 1024, false),
  'office-zine-prop': pic('office/zine-prop', 512, 720, false),
  'office-signs-kitchen': pic('office/signs/kitchen', 512, 320, false),
  'office-signs-pillar': pic('office/signs/pillar', 512, 256, false),
  'office-signs-switch': pic('office/signs/switch', 256, 96, false),
  'office-pizza-lid': pic('office/pizza/lid', 512, 512, false),
  'office-pizza-top': pic('office/pizza/top', 1024, 1024, false),
  'bedroom-chart': pic('bedroom/chart', 640, 448, false),
  'bedroom-moon': pic('bedroom/moon', 384, 544, false),
  'bedroom-calendar': pic('bedroom/calendar', 312, 416, false),
  'bedroom-postcards-beach': pic('bedroom/postcards/beach', 192, 136, false),
  'bedroom-postcards-ridges': pic('bedroom/postcards/ridges', 192, 136, false),
  'bedroom-postcards-ship': pic('bedroom/postcards/ship', 192, 136, false),
  'bedroom-tags-short': pic('bedroom/tags/short', 192, 96, false),
  'bedroom-tags-long': pic('bedroom/tags/long', 400, 96, false),
  'bedroom-window': pic('bedroom/window', 768, 510, false),
  'cabin-pocket-card': pic('cabin/pocket/card', 240, 336, false),
  'cabin-pocket-magazine': pic('cabin/pocket/magazine', 240, 336, false),
  'cabin-hat-print': pic('cabin/hat-print', 512, 256, false),
  'cabin-fin-mark': pic('cabin/fin-mark', 512, 512, true),
  'airport-cardboard-sheet': pic('airport/cardboard/sheet', 768, 552, false),
  'airport-cardboard-inset': pic('airport/cardboard/inset', 600, 624, false),
  'airport-cardboard-crate': pic('airport/cardboard/crate', 1024, 320, false),
  'airport-cardboard-espresso': pic('airport/cardboard/espresso', 1280, 256, false),
  'missions-plates-lido': pic('missions/plates/lido', 720, 288, false),
  'missions-plates-bank-atm': pic('missions/plates/bank/atm', 720, 229, false),
  'missions-plates-bank-barber': pic('missions/plates/bank/barber', 720, 229, false),
  'missions-plates-bank-payout': pic('missions/plates/bank/payout', 720, 229, false),
  'missions-plates-bank-statement': pic('missions/plates/bank/statement', 720, 229, false),
  'missions-plates-pool': pic('missions/plates/pool', 720, 288, false),
  'missions-plates-harbour': pic('missions/plates/harbour', 720, 252, false),
  'missions-bbq-invite': pic('missions/bbq-invite', 640, 240, true),
  'rooms-reading-lists-brainorb': pic('rooms/reading-lists/brainorb', 256, 352, false),
  'rooms-reading-lists-shadrach': pic('rooms/reading-lists/shadrach', 256, 352, false),
  'rooms-courier-screens-account': pic('rooms/courier-screens/account', 512, 296, false),
  'rooms-courier-screens-checker': pic('rooms/courier-screens/checker', 512, 296, false),
  'rooms-press-label': pic('rooms/press-label', 256, 184, false),
  'world-bailout-parcel': pic('world/bailout-parcel', 512, 140, false),
  'world-bailout-note': pic('world/bailout-note', 512, 332, false),
  'world-atm-slip': pic('world/atm-slip', 512, 220, true),
  'world-rabbit-run': pic('world/rabbit-run', 256, 256, true),
  'world-rabbit-sit': pic('world/rabbit-sit', 256, 256, true),
  'world-kick-rental': pic('world/kick-rental', 512, 256, false),
  'ui-rabbit-hole': pic('ui/rabbit-hole', 1664, 936, false),
  'bench-scene': pic('bench/scene', 1520, 600, false),
  'bench-board-green': pic('bench/board-green', 256, 168, true),
  'bench-board-blue': pic('bench/board-blue', 256, 168, true),
  'bench-antenna': pic('bench/antenna', 32, 144, true),
  'bench-hand': pic('bench/hand', 192, 88, true),
  'bench-crate': pic('bench/crate', 176, 136, true),
  'bench-laptop': pic('bench/laptop', 184, 80, true),
  'bench-smoke': pic('bench/smoke', 128, 128, true),
  'bench-poster': pic('bench/poster', 480, 124, true),
  'bench-sticky': pic('bench/sticky', 256, 64, true),
  'bench-claim-running': pic('bench/claim/running', 240, 72, true),
  'bench-claim-not-yet': pic('bench/claim/not-yet', 240, 72, true),
  'bench-claim-predicted': pic('bench/claim/predicted', 240, 72, true),
  'howto-bench': pic('howto/bench', 480, 224, false),
  'phone-graphene-frame': pic('phone/graphene/frame', 820, 1460, true),
  'phone-graphene-wallpaper': pic('phone/graphene/wallpaper', 816, 1056, false),
  'ui-stamp-long': pic('ui/stamp-long', 960, 200, true),
  'portraits-ze': pic('portraits/ze', 160, 160, false),
} as const satisfies Record<string, Art2dFile>;

/** Asset id of a published 2D picture. */
export type Art2dKey = keyof typeof ART2D;

/** URL of a picture below the asset base (default: the base of this build). */
export function art2dUrl(key: Art2dKey, base: string = ASSET_BASE): string {
  return `${base}assets/${ART2D[key].path}`;
}

/** A CSS `url(...)` value for a picture URL, quoted for any base. */
export function cssUrl(url: string): string {
  return `url("${url.replace(/["\\\n]/g, (c) => (c === '\n' ? '' : `\\${c}`))}")`;
}

const loads = new Map<string, Promise<HTMLImageElement | null>>();

/**
 * Load a picture once per URL. Resolves the decoded image, or null when it fails or the page
 * has no image support (tests, workers), so the caller keeps its own look.
 */
export function loadArt2d(
  key: Art2dKey,
  base: string = ASSET_BASE,
): Promise<HTMLImageElement | null> {
  const url = art2dUrl(key, base);
  const known = loads.get(url);
  if (known) return known;
  const load = new Promise<HTMLImageElement | null>((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const image = new Image();
    // Before src: an asset base on another origin (a CDN) must answer with CORS, or the picture
    // taints every canvas it is drawn into and the WebGL upload throws a SecurityError.
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => resolve(image.naturalWidth > 0 ? image : null);
    image.onerror = () => resolve(null);
    image.src = url;
  });
  loads.set(url, load);
  return load;
}

/**
 * Hand a slot its picture once it has loaded: `apply` runs with the URL and the image, and
 * never runs when the picture fails. Resolves true when the picture was applied.
 */
export async function withArt2d(
  key: Art2dKey,
  apply: (url: string, image: HTMLImageElement) => void,
  base: string = ASSET_BASE,
): Promise<boolean> {
  const image = await loadArt2d(key, base);
  if (!image) return false;
  apply(art2dUrl(key, base), image);
  return true;
}

/** Forget loaded pictures (tests). */
export function resetArt2dLoads(): void {
  loads.clear();
}
