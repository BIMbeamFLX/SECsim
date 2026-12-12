/** Checks of the open view: facts computed from the index and the story model, no opinions. */
import { href } from '../router';
import { refHref, speakerRole, speakerSlug } from '../story';
import { refKind, type RefContext } from './open-refs';

/** One thing a check found. */
export interface CheckItem {
  label: string;
  href?: string;
  note?: string;
}

/** One check: what it counts, the count, and what it found. */
export interface Check {
  id: string;
  label: string;
  /** How the check decides, in one line. */
  rule: string;
  count: number;
  /** Out of how many, when that is part of the fact. */
  of?: number;
  items: CheckItem[];
}

/** Hash route of a lore file in the lore view. */
export function loreFileHref(file: string): string {
  return href('lore', 'file', ...file.split('/'));
}

/** Every check over the index, the story and (when loaded) the test texts. */
export function runChecks(ctx: RefContext): Check[] {
  const { index, story, people } = ctx;
  const out: Check[] = [];

  const noModel = people.filter((p) => !p.model);
  out.push({
    id: 'no-model', label: 'Characters without a model',
    rule: 'named character whose model file is not in the asset index',
    count: noModel.length, of: people.length,
    items: noModel.map((p) => ({ label: p.name, href: refHref(`npc:${p.id}`), note: p.modelPath })),
  });

  const rigItems: CheckItem[] = [];
  for (const p of people) {
    if (!p.model || !p.model.path.endsWith('.glb')) continue;
    const glb = p.model.glb;
    const missing = !glb ? ['no GLB info'] : [
      glb.joints === 0 ? 'no rig' : '', glb.clips.length === 0 ? 'no clips' : '',
    ].filter((s) => s);
    if (missing.length) {
      rigItems.push({
        label: p.name, href: refHref(`npc:${p.id}`),
        note: `${missing.join(', ')} · ${p.model.path}`,
      });
    }
  }
  out.push({
    id: 'no-rig', label: 'Character models without a rig or clips',
    rule: 'GLB of a named character with 0 joints or 0 animation clips',
    count: rigItems.length, of: people.filter((p) => p.model).length, items: rigItems,
  });

  // Keyed by slug: 'GIGI' and 'Gigi' are one speaker, as for voice files.
  const loose = new Map<string, { name: string; lines: number; ref: string }>();
  for (const u of story?.units ?? []) {
    for (const l of u.lines) {
      if (l.speaker === null || l.personId !== null) continue;
      const slug = speakerSlug(l.speaker);
      if (speakerRole(l.speaker) !== null) continue;
      const seen = loose.get(slug) ?? { name: l.speaker, lines: 0, ref: u.ref };
      seen.lines++;
      loose.set(slug, seen);
    }
  }
  out.push({
    id: 'speakers', label: 'Speakers without a character entry',
    rule: 'speaker (by slug) in the story lines that matches no character; roles '
      + '(the player, whoever stands nearest, the phone) excluded',
    count: loose.size,
    items: [...loose.values()].sort((a, b) => b.lines - a.lines).map((v) => ({
      label: v.name, href: refHref(v.ref), note: `${v.lines} line${v.lines === 1 ? '' : 's'}`,
    })),
  });

  const units = story?.units ?? [];
  const placeless = units.filter((u) => u.placeNr === null);
  const kinds = new Map<string, number>();
  for (const u of placeless) kinds.set(refKind(u.ref), (kinds.get(refKind(u.ref)) ?? 0) + 1);
  out.push({
    id: 'no-place', label: 'Story units without a place',
    rule: `units with no place nr (${[...kinds].map(([k, n]) => `${k} ${n}`).join(', ')})`,
    count: placeless.length, of: units.length,
    items: placeless.map((u) => ({ label: u.title, href: refHref(u.ref), note: u.ref })),
  });

  const weeks = units.filter((u) => refKind(u.ref) === 'week');
  const silent = weeks.filter((u) => !u.lines.some((l) => l.speaker !== null));
  out.push({
    id: 'week-silent', label: 'Weekly missions without a spoken line',
    rule: 'week unit none of whose lines has a speaker',
    count: silent.length, of: weeks.length,
    items: silent.map((u) => ({ label: u.title, href: refHref(u.ref), note: u.ref })),
  });

  // An older index has no LoreFile.tests: skip the check rather than flag every file.
  if (index.lore.every((f) => Array.isArray(f.tests))) {
    const untested = index.lore.filter((f) => f.tests.length === 0);
    out.push({
      id: 'lore-untested', label: 'Lore files no test names',
      rule: 'no file in apps/web/tests contains the path below src/ (LoreFile.tests)',
      count: untested.length, of: index.lore.length,
      items: untested.map((f) => ({ label: f.file, href: loreFileHref(f.file), note: f.doc })),
    });
  }

  const rated = (path: string) => index.board.some((it) => it.ref === `doc:${path}`
    || it.ref?.startsWith(`doc:${path}#`));
  const ideas = index.docs.filter((d) => d.path.startsWith('docs/'));
  const unrated = ideas.filter((d) => !rated(d.path));
  out.push({
    id: 'docs-unrated', label: 'Documents never rated',
    rule: "docs/**/*.md with no board item whose ref is 'doc:<path>'",
    count: unrated.length, of: ideas.length,
    items: unrated.map((d) => ({ label: d.title, href: refHref(`doc:${d.path}`), note: d.path })),
  });

  out.push({
    id: 'todos', label: 'Code TODOs',
    rule: 'TODO or FIXME comments in apps/web/src and tools (index.codeTodos)',
    count: index.codeTodos.length,
    items: index.codeTodos.map((t) => ({ label: `${t.file}:${t.line}`, note: t.text })),
  });

  out.push({
    id: 'dirty', label: 'Uncommitted files',
    rule: 'git status --porcelain of the checkout the index was built from',
    count: index.git.dirty.length,
    items: index.git.dirty.map((row) => ({
      label: row.slice(3), note: row.slice(0, 2).trim() || row.slice(0, 2),
    })),
  });

  if (story) {
    // By voice folder (speaker slug), as the recordings are filed.
    const bySpeaker = new Map<string, { name: string; n: number; person: string | null }>();
    const seen = new Set<string>();
    for (const u of story.units) {
      for (const l of u.lines) {
        if (l.speaker === null || l.voice) continue;
        const slug = speakerSlug(l.speaker);
        const key = `${slug}/${l.hash}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const entry = bySpeaker.get(slug) ?? { name: l.speaker, n: 0, person: l.personId };
        entry.n++;
        bySpeaker.set(slug, entry);
      }
    }
    out.push({
      id: 'voice', label: 'Lines without voice',
      rule: 'distinct (speaker, text) pairs with no recording in assets/audio/voice/',
      count: story.voice.total - story.voice.voiced, of: story.voice.total,
      items: [...bySpeaker].sort((a, b) => b[1].n - a[1].n).map(([slug, v]) => ({
        label: v.name,
        href: v.person ? refHref(`npc:${v.person}`) : href('media'),
        note: `${v.n} unvoiced · voice/${slug}/`,
      })),
    });
  }
  return out;
}
