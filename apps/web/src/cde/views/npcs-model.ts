/** Pure helpers of the npcs view: rig state, problems, speakers without a character. */
import type { Person } from '../sources';
import { speakerRole, speakerSlug, type Story, type StoryLine, type StoryUnit } from '../story';

/** Rig state of a person's model. */
export type Rig =
  | { kind: 'rigged'; joints: number; clips: number }
  | { kind: 'norig' }
  | { kind: 'nomodel' };

/** Rig state from the index facts of the model file. */
export function rigOf(p: Person): Rig {
  if (!p.model) return { kind: 'nomodel' };
  const g = p.model.glb;
  if (!g || g.joints === 0) return { kind: 'norig' };
  return { kind: 'rigged', joints: g.joints, clips: g.clips.length };
}

/** Badge text of a rig state (the CSS adds the brackets). */
export function rigLabel(rig: Rig): string {
  if (rig.kind === 'nomodel') return 'no model';
  if (rig.kind === 'norig') return 'no rig';
  return `rigged ${rig.joints} with ${rig.clips} clip${rig.clips === 1 ? '' : 's'}`;
}

/** Problems of a person, as facts from the index only. */
export function problemsOf(p: Person): string[] {
  const out: string[] = [];
  if (!p.model) {
    out.push(p.modelPath ? `No model file: ${p.modelPath} is not in the asset index.`
      : 'No model: no NPC def, roster or story file names this character.');
    return out;
  }
  const g = p.model.glb;
  if (!g) {
    out.push(`Model ${p.model.path} has no GLB facts in the index.`);
    return out;
  }
  if (g.joints === 0) out.push(`Model ${p.model.path} has no skin (0 joints).`);
  if (g.clips.length === 0) out.push(`Model ${p.model.path} has no animation clips.`);
  return out;
}

/** A speaker name in the scripts that matches no character and is not the player. */
export interface LooseSpeaker {
  slug: string;
  /** Names as the data writes them. */
  names: string[];
  lines: StoryLine[];
  units: StoryUnit[];
}

/** Speakers in the story that have no character entry, by slug, most lines first. */
export function looseSpeakers(story: Story): LooseSpeaker[] {
  const found = new Map<string, LooseSpeaker>();
  for (const u of story.units) {
    for (const l of u.lines) {
      if (l.speaker === null || l.personId !== null) continue;
      const slug = speakerSlug(l.speaker);
      if (!slug) continue;
      // A role (the player, whoever stands nearest) is a known speaker, not a missing character.
      if (speakerRole(l.speaker) !== null) continue;
      let s = found.get(slug);
      if (!s) {
        s = { slug, names: [], lines: [], units: [] };
        found.set(slug, s);
      }
      if (!s.names.includes(l.speaker)) s.names.push(l.speaker);
      if (!s.lines.some((o) => o.file === l.file && o.text === l.text)) s.lines.push(l);
      if (!s.units.includes(u)) s.units.push(u);
    }
  }
  return [...found.values()].sort((a, b) => b.lines.length - a.lines.length
    || a.slug.localeCompare(b.slug));
}

/** Lines of `unit` spoken by person `id`. */
export function linesIn(unit: StoryUnit, id: string): StoryLine[] {
  return unit.lines.filter((l) => l.personId === id);
}
