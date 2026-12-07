import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Binary assets are hosted on the asset server, not in git (CLAUDE.md "Asset hosting"; asset
 * audit 2026-12-02, P9). This guard lists the binaries git tracks under apps/web and fails on
 * any file outside the allowlist, so nothing new lands in src/ or public/. The allowlist is
 * today's set and only shrinks: an entry that git no longer tracks fails too, so remove it.
 * Reads the local index with `git ls-files`; no network.
 */

const WEB = fileURLToPath(new URL('..', import.meta.url));
const BINARY = /\.(webp|png|jpe?g|glb|gltf|ogg|mp3|wav|ktx2|bin)$/i;

/** Gigi at 512 px: the documented fallback for a checkout without the asset folder. */
const FALLBACKS = ['public/models/gigi.glb'];

/** Shrinks with audit step P5: pinned in tools/assets/own.json, served below assets/models/. */
const PUBLIC_MODELS = [
  'public/models/scooter.glb',
  'public/models/story/pablo.glb',
  'public/models/world/basalt-masonry.jpg',
  'public/models/world/funchal-carrack/lod0.glb',
  'public/models/world/funchal-carrack/lod1.glb',
  'public/models/world/funchal-forts.glb',
  'public/models/world/funchal-liner/lod0.glb',
  'public/models/world/funchal-liner/lod1.glb',
  'public/models/world/funchal-rivers.glb',
  'public/models/world/santa-luzia.glb',
  'public/models/world/waterfront-reflections.webp',
  'public/models/world/zona-velha-coast.glb',
];

/**
 * Shrinks with audit step P4: each file gets an art2d.json row (an audio row for the .ogg) and
 * loads through art2dUrl/withArt2d with its code fallback, once Felix has settled source and
 * licence (ASSETS.md "open").
 */
const SRC_ART = [
  'src/cinematic/art/carrack-bow.webp',
  'src/cinematic/art/keyring.webp',
  'src/cinematic/art/window-speakers.webp',
  'src/lockin/sprites/bitblitboi.webp',
  'src/lockin/sprites/brainorb.webp',
  'src/lockin/sprites/franchovy.webp',
  'src/minigames/pingpong/pablo-forehand.webp',
  'src/missions/workshopArt/bam.webp',
  'src/missions/workshopArt/blackcoffee.webp',
  'src/missions/workshopArt/darren.webp',
  'src/missions/workshopArt/madmunky.webp',
  'src/missions/workshopArt/sat.webp',
  'src/missions/workshopArt/snick.webp',
  'src/npc/cutouts/avo.webp',
  'src/npc/cutouts/bitblitboi.webp',
  'src/npc/cutouts/bowline.webp',
  'src/npc/cutouts/brainorb.webp',
  'src/npc/cutouts/builder.webp',
  'src/npc/cutouts/farmer.webp',
  'src/npc/cutouts/flx600.webp',
  'src/npc/cutouts/franchovy.webp',
  'src/npc/cutouts/gigi.webp',
  'src/npc/cutouts/graca.webp',
  'src/npc/cutouts/handpacker.webp',
  'src/npc/cutouts/honeybadger.webp',
  'src/npc/cutouts/jin.webp',
  'src/npc/cutouts/mapsky.webp',
  'src/npc/cutouts/maxi.webp',
  'src/npc/cutouts/megatron.webp',
  'src/npc/cutouts/pablo.webp',
  'src/npc/cutouts/racoodni.webp',
  'src/npc/cutouts/rudi.webp',
  'src/npc/cutouts/saltmonster.webp',
  'src/npc/cutouts/secrab.webp',
  'src/npc/cutouts/senhor-to.webp',
  'src/npc/cutouts/shadrach.webp',
  'src/npc/cutouts/sicher.webp',
  'src/npc/cutouts/ze.webp',
  'src/npc/portraits/600/aj.webp',
  'src/npc/portraits/600/arbadacarba.webp',
  'src/npc/portraits/600/bam.webp',
  'src/npc/portraits/600/benarc.webp',
  'src/npc/portraits/600/bk.webp',
  'src/npc/portraits/600/blackcoffee.webp',
  'src/npc/portraits/600/cuddy.webp',
  'src/npc/portraits/600/darren.webp',
  'src/npc/portraits/600/dni.webp',
  'src/npc/portraits/600/essex.webp',
  'src/npc/portraits/600/flx.webp',
  'src/npc/portraits/600/gadaj.webp',
  'src/npc/portraits/600/jedai.webp',
  'src/npc/portraits/600/leon.webp',
  'src/npc/portraits/600/longy.webp',
  'src/npc/portraits/600/madmunky.webp',
  'src/npc/portraits/600/mhb.webp',
  'src/npc/portraits/600/michael1011.webp',
  'src/npc/portraits/600/morgs.webp',
  'src/npc/portraits/600/mtoshi.webp',
  'src/npc/portraits/600/nc.webp',
  'src/npc/portraits/600/nind.webp',
  'src/npc/portraits/600/proton.webp',
  'src/npc/portraits/600/rootzoll.webp',
  'src/npc/portraits/600/sat.webp',
  'src/npc/portraits/600/shillie.webp',
  'src/npc/portraits/600/snick.webp',
  'src/npc/portraits/600/tal.webp',
  'src/npc/portraits/600/tobo.webp',
  'src/npc/portraits/600/tonichina.webp',
  'src/npc/portraits/crew/bitblitboi.webp',
  'src/npc/portraits/crew/bowline.webp',
  'src/npc/portraits/crew/brainorb.webp',
  'src/npc/portraits/crew/farmer.webp',
  'src/npc/portraits/crew/franchovy.webp',
  'src/npc/portraits/crew/gigi.webp',
  'src/npc/portraits/crew/handpacker.webp',
  'src/npc/portraits/crew/honeybadger.webp',
  'src/npc/portraits/crew/jin.webp',
  'src/npc/portraits/crew/mapsky.webp',
  'src/npc/portraits/crew/megatron.webp',
  'src/npc/portraits/crew/pablo.webp',
  'src/npc/portraits/crew/saltmonster.webp',
  'src/npc/portraits/crew/secrab.webp',
  'src/npc/portraits/crew/shadrach.webp',
  'src/talks/wepeace-pitch.ogg',
];

const ALLOWED = new Set([...FALLBACKS, ...PUBLIC_MODELS, ...SRC_ART]);

function trackedBinaries(): string[] {
  const out = execFileSync('git', ['ls-files', '-z', '--', '.'], { cwd: WEB, encoding: 'utf8' });
  return out
    .split('\0')
    .filter((path) => BINARY.test(path))
    .sort();
}

describe('tracked binaries under apps/web', () => {
  const tracked = trackedBinaries();

  it('finds the binaries git tracks', () => {
    expect(tracked).toContain('public/models/gigi.glb');
  });

  it('adds no binary outside the allowlist', () => {
    expect(tracked.filter((path) => !ALLOWED.has(path))).toEqual([]);
  });

  it('drops allowlist entries once git no longer tracks them', () => {
    const present = new Set(tracked);
    expect([...ALLOWED].filter((path) => !present.has(path))).toEqual([]);
  });
});
