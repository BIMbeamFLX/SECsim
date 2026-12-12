/** Data of the media view: spoken lines by (speaker, text), rows per speaker, export. No DOM. */
import type { CdeIndex, LoreString, VoiceFile } from '../api';
import { PEOPLE, SPEAKER_ROLES, UNKNOWN_CONSENT } from '../people.data';
import type { Person } from '../sources';
import { speakerSlug, voicePath, type Story, type StoryUnit } from '../story';

/** One spoken text: a distinct (speaker slug, text hash) pair, as story.voice counts them. */
export interface VoiceLine {
  /** `<slug>/<hash>`. */
  key: string;
  slug: string;
  /** Speaker as the data writes it (first occurrence). */
  speaker: string;
  personId: string | null;
  text: string;
  hash: string;
  /** File and literal of the first occurrence. */
  file: string;
  s: LoreString | null;
  voice: VoiceFile | null;
  /** Where the recording belongs. */
  expected: string;
  /** Every unit the text is spoken in, in story order. */
  units: StoryUnit[];
}

/** Consent state of a speaker row. */
export type ConsentState = 'optin' | 'invented' | 'player' | 'open';

/** A row of the voice-by-character table. */
export interface SpeakerRow {
  /** Person id, or `speaker:<slug>` for a speaker without a person. */
  id: string;
  person: Person | null;
  slug: string;
  name: string;
  consent: string;
  state: ConsentState;
  lines: number;
  voiced: number;
}

/** Every spoken line of the story, each (slug, hash) once, in story order. */
export function voiceLines(story: Story): VoiceLine[] {
  const out = new Map<string, VoiceLine>();
  for (const u of story.units) {
    for (const l of u.lines) {
      if (l.speaker === null) continue;
      const slug = speakerSlug(l.speaker);
      const key = `${slug}/${l.hash}`;
      const known = out.get(key);
      if (known) {
        if (!known.voice && l.voice) known.voice = l.voice;
        if (!known.units.includes(u)) known.units.push(u);
        if (!known.s && l.s) {
          known.s = l.s;
          known.file = l.file;
        }
        continue;
      }
      out.set(key, {
        key, slug, speaker: l.speaker, personId: l.personId, text: l.text, hash: l.hash,
        file: l.file, s: l.s, voice: l.voice, expected: voicePath(l.speaker, l.hash), units: [u],
      });
    }
  }
  return [...out.values()];
}

/** A text whose speaker the data does not tell: maybe voiced, maybe a caption or button. */
export interface UnknownLine {
  /** `<file>\n<text>`. */
  key: string;
  text: string;
  hash: string;
  file: string;
  s: LoreString | null;
  units: StoryUnit[];
}

/** Every text of the story with an unknown speaker, each file and text once, in story order. */
export function unknownLines(story: Story): UnknownLine[] {
  const out = new Map<string, UnknownLine>();
  for (const u of story.units) {
    for (const l of u.lines) {
      if (l.known) continue;
      const key = `${l.file}\n${l.text}`;
      const known = out.get(key);
      if (known) {
        if (!known.units.includes(u)) known.units.push(u);
        continue;
      }
      out.set(key, { key, text: l.text, hash: l.hash, file: l.file, s: l.s, units: [u] });
    }
  }
  return [...out.values()];
}

/** Unknown-speaker texts per file, most first. */
export function unknownByFile(lines: readonly UnknownLine[]): { file: string; n: number }[] {
  const n = new Map<string, number>();
  for (const l of lines) n.set(l.file, (n.get(l.file) ?? 0) + 1);
  return [...n].map(([file, count]) => ({ file, n: count }))
    .sort((a, b) => b.n - a.n || a.file.localeCompare(b.file));
}

/** Unknown-speaker texts as export rows: speaker '', no expected path. */
export function unknownRows(lines: readonly UnknownLine[]): ExportRow[] {
  return lines.map((l) => ({
    speaker: '', personId: null, unit: l.units[0]?.ref ?? '', units: l.units.map((u) => u.ref),
    text: l.text, hash: l.hash, expected: '', file: l.file, line: l.s?.line ?? null,
  }));
}

/** Voice totals as the summary shows them. */
export interface VoiceTotals {
  total: number;
  voiced: number;
  stale: VoiceFile[];
}

function consentOf(text: string): ConsentState {
  if (/opt-in by registration/i.test(text)) return 'optin';
  if (/^invented/i.test(text)) return 'invented';
  return 'open';
}

/** Consent text for a speaker that maps to no person: alias, PEOPLE by id or name slug. */
function speakerConsent(slug: string): {
  name: string | null; consent: string; state: ConsentState;
} {
  const role = Object.hasOwn(SPEAKER_ROLES, slug) ? SPEAKER_ROLES[slug] : null;
  if (role !== null) return { name: null, consent: role, state: 'player' };
  for (const [id, fact] of Object.entries(PEOPLE)) {
    if (speakerSlug(id) === slug || (fact.name && speakerSlug(fact.name) === slug)) {
      return { name: fact.name ?? null, consent: fact.consent, state: consentOf(fact.consent) };
    }
  }
  return { name: null, consent: UNKNOWN_CONSENT, state: 'open' };
}

/** One row per person with spoken lines, then one per speaker slug without a person. */
export function speakerRows(lines: readonly VoiceLine[], people: readonly Person[]): SpeakerRow[] {
  const rows = new Map<string, SpeakerRow>();
  for (const l of lines) {
    const id = l.personId ?? `speaker:${l.slug}`;
    let row = rows.get(id);
    if (!row) {
      const person = l.personId ? people.find((p) => p.id === l.personId) ?? null : null;
      if (person) {
        row = {
          id, person, slug: l.slug, name: person.name, consent: person.consent,
          state: consentOf(person.consent), lines: 0, voiced: 0,
        };
      } else {
        const c = speakerConsent(l.slug);
        row = {
          id, person: null, slug: l.slug, name: c.name ?? l.speaker, consent: c.consent,
          state: c.state, lines: 0, voiced: 0,
        };
      }
      rows.set(id, row);
    }
    row.lines++;
    if (l.voice) row.voiced++;
  }
  return [...rows.values()].sort((a, b) => Number(!a.person) - Number(!b.person)
    || b.lines - a.lines || a.name.localeCompare(b.name));
}

/** A doc heading about voice or audio: an idea from the docs, not a decision. */
export interface VoiceIdea {
  path: string;
  title: string;
  text: string;
  line: number;
}

/** 'stimm' also catches 'Stimm-Regie'; 'voice' covers 'Voice-Regie'. */
const IDEA_HEADING = /voice|stimm|audio/i;

/** Doc headings that mention voice, Voice-Regie, Stimme (Stimm-Regie) or audio. */
export function voiceIdeas(index: CdeIndex): VoiceIdea[] {
  return index.docs.flatMap((d) => d.headings.filter((hd) => IDEA_HEADING.test(hd.text))
    .map((hd) => ({ path: d.path, title: d.title, text: hd.text, line: hd.line })));
}

/** A missing line for the recording work. */
export interface ExportRow {
  speaker: string;
  personId: string | null;
  unit: string;
  units: string[];
  text: string;
  hash: string;
  expected: string;
  file: string;
  line: number | null;
}

/** The lines without a recording, as export rows. */
export function exportRows(lines: readonly VoiceLine[]): ExportRow[] {
  return lines.filter((l) => !l.voice).map((l) => ({
    speaker: l.speaker,
    personId: l.personId,
    unit: l.units[0]?.ref ?? '',
    units: l.units.map((u) => u.ref),
    text: l.text,
    hash: l.hash,
    expected: l.expected,
    file: l.file,
    line: l.s?.line ?? null,
  }));
}

function csvCell(value: string | number | null): string {
  const text = value === null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV of export rows; `unit` holds every unit ref, joined by '; '. */
export function toCsv(rows: readonly ExportRow[]): string {
  const head = ['speaker', 'personId', 'unit', 'text', 'hash', 'expected', 'file', 'line'];
  const body = rows.map((r) => [
    r.speaker, r.personId, r.units.join('; '), r.text, r.hash, r.expected, r.file, r.line,
  ].map(csvCell).join(','));
  return `${[head.join(','), ...body].join('\r\n')}\r\n`;
}
