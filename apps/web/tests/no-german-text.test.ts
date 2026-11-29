/**
 * Everything in the game is English (CLAUDE.md, "Language and terms"; WRITING-GUIDE.md 5.2).
 * Scans the string literals of every source file and stylesheet, and index.html, for umlauts,
 * sharp s, common German words and the endings of German nouns.
 * Portuguese place names and signs pass, because none of their letters or words are listed.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '../src');
const PAGE = join(import.meta.dirname, '../index.html');

/** Letters only German uses among the languages of the game. */
const GERMAN_LETTERS = /[äöüÄÖÜßẞ]/u;

/** German words that are not English, Portuguese or one of Mapsky's Russian words. */
const GERMAN_WORDS = [
  'aber', 'alles', 'auch', 'auf', 'ausgang', 'bargeld', 'bitte', 'bleibt', 'danke', 'dass', 'ein',
  'eine', 'einem', 'einen', 'einer', 'eingang', 'entfernt', 'erfahrung', 'geschlossen', 'gesehen',
  'grund', 'haben', 'hallo', 'hier', 'ich', 'ihre', 'immer', 'inhalt', 'ist', 'jetzt', 'kann',
  'kasse', 'kein', 'keine', 'konto', 'leider', 'nicht', 'nichts', 'noch', 'nur', 'oder', 'paket',
  'sehr', 'sind', 'solange', 'spende', 'suche', 'technisch', 'und', 'vertrauen', 'weil', 'wenn',
  'wir', 'wird', 'zeit', 'zum', 'zur',
];

/**
 * Endings of German nouns, also before the linking s of a compound. A sign in the world is
 * often one noun with no stop-word beside it ("Rettungspaket", "Sicherheit").
 */
const GERMAN_ENDINGS =
  /(?<![\p{L}\p{N}_-])\p{L}{3,}(?:ung(?:en|s\p{L}+)?|[hk]eit|schaft|paket)(?![\p{L}\p{N}_-])/giu;

/** English words that end like a German noun. */
const ENGLISH_ENDINGS = ['fahrenheit', 'hamstrung', 'overhung', 'sprung', 'strung', 'unsung'];

/** Justified exceptions. Without `words` the whole file is exempt, otherwise only those words. */
const ALLOWED: readonly { file: string; words?: readonly string[]; reason: string }[] = [
  {
    file: 'cinematic/script/quotes.ts',
    reason:
      'source record of the Momo quotes: the German original and where it is printed, kept to ' +
      'verify our translation; the player only ever sees the English `en` wording',
  },
  {
    file: 'npc/flx.data.ts',
    words: ['Knödel'],
    reason: "FLX600's South Tyrol joke word, allowed by WRITING-GUIDE.md 5.2",
  },
  {
    file: 'lockin/rooms/w1.ts',
    words: ['Hallo'],
    reason: 'the fingerprint example "Hello" with one letter changed, not a German line',
  },
  {
    file: 'lockin/view.ts',
    words: ['Hallo'],
    reason: 'the fingerprint example "Hello" with one letter changed, not a German line',
  },
  {
    file: 'ui/howto.data.ts',
    words: ['Hallo'],
    reason: 'the fingerprint example "Hello" with one letter changed, not a German line',
  },
];

/** Every TypeScript file and stylesheet under a folder. */
function sources(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.(ts|css)$/.test(entry.name) ? [path] : [];
  });
}

/** The text of every string and template literal in a source; comments are skipped. */
function stringLiterals(code: string): string[] {
  const found: string[] = [];
  /** Brace depth at which each open template literal resumes after a `${ }` hole. */
  const holes: number[] = [];
  let depth = 0;
  let i = 0;
  const readTemplate = () => {
    let text = '';
    while (i < code.length && code[i] !== '`') {
      if (code[i] === '$' && code[i + 1] === '{') {
        holes.push(depth++);
        i += 2;
        found.push(text);
        return;
      }
      if (code[i] === '\\') text += code[i++];
      text += code[i++];
    }
    i++;
    found.push(text);
  };
  while (i < code.length) {
    const c = code[i];
    if (c === '/' && code[i + 1] === '/') {
      while (i < code.length && code[i] !== '\n') i++;
    } else if (c === '/' && code[i + 1] === '*') {
      i = code.indexOf('*/', i + 2);
      i = i < 0 ? code.length : i + 2;
    } else if (c === "'" || c === '"') {
      let text = '';
      // A quote inside a regular expression must not swallow the next lines.
      for (i++; i < code.length && code[i] !== c && code[i] !== '\n'; i++) {
        if (code[i] === '\\') text += code[i++];
        text += code[i];
      }
      i++;
      found.push(text);
    } else if (c === '`') {
      i++;
      readTemplate();
    } else if (c === '{') {
      depth++;
      i++;
    } else if (c === '}') {
      depth--;
      i++;
      if (holes.at(-1) === depth) {
        holes.pop();
        readTemplate();
      }
    } else i++;
  }
  return found;
}

/** The German found in one text: listed letters, words or endings; empty when it is clean. */
function germanIn(text: string): string[] {
  const hits: string[] = [];
  const letter = GERMAN_LETTERS.exec(text);
  if (letter) hits.push(letter[0]);
  for (const word of GERMAN_WORDS) {
    if (new RegExp(`(?<![\\p{L}\\p{N}_-])${word}(?![\\p{L}\\p{N}_-])`, 'iu').test(text)) {
      hits.push(word);
    }
  }
  for (const [noun] of text.matchAll(GERMAN_ENDINGS)) {
    if (!ENGLISH_ENDINGS.includes(noun.toLowerCase())) hits.push(noun);
  }
  return hits;
}

describe('no German text', () => {
  it('reads strings and templates, and skips comments', () => {
    const code = "const a = 'eins'; // 'zwei'\n/* \"drei\" */ const b = `vier ${c ? 'fünf' : d} sechs`;";
    expect(stringLiterals(code)).toEqual(['eins', 'vier ', 'fünf', ' sechs']);
  });

  it('spots German and lets Portuguese and English pass', () => {
    expect(germanIn('Inhalt entfernt. Grund: ✨ · E to close')).toEqual(['entfernt', 'grund', 'inhalt']);
    expect(germanIn('Suche Job.')).toEqual(['suche']);
    expect(germanIn('Leider kein Bargeld verfügbar')).toContain('ü');
    expect(germanIn('Câmara de Lobos · PÃO · CAFÉ · Largo do Socorro')).toEqual([]);
    expect(germanIn('Sorry, no cash available')).toEqual([]);
  });

  it('spots a sign that is one German noun', () => {
    expect(germanIn('Rettungspaket')).toEqual(['Rettungspaket']);
    expect(germanIn('Sicherheit · Achtung')).toEqual(['Sicherheit', 'Achtung']);
    expect(germanIn('Bailout package · young lungs · sprung · 451 Fahrenheit')).toEqual([]);
  });

  it('keeps every string literal in src English', () => {
    const hits: string[] = [];
    for (const path of sources(SRC)) {
      const file = relative(SRC, path).replaceAll('\\', '/');
      const rules = ALLOWED.filter((entry) => entry.file === file);
      if (rules.some((entry) => !entry.words)) continue;
      const words = rules.flatMap((entry) => entry.words ?? []);
      for (const literal of stringLiterals(readFileSync(path, 'utf8'))) {
        const text = words.reduce((rest, word) => rest.replaceAll(word, ''), literal);
        const german = germanIn(text);
        if (german.length) hits.push(`${file}: ${german.join(', ')} in "${literal}"`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('keeps the page around the game English', () => {
    expect(germanIn(readFileSync(PAGE, 'utf8'))).toEqual([]);
  });

  it('gives every exception a reason and a file that still needs it', () => {
    const files = new Set(sources(SRC).map((path) => relative(SRC, path).replaceAll('\\', '/')));
    for (const entry of ALLOWED) {
      expect(files.has(entry.file), entry.file).toBe(true);
      expect(entry.reason.length, entry.file).toBeGreaterThan(20);
      const code = readFileSync(join(SRC, entry.file), 'utf8');
      for (const word of entry.words ?? []) expect(code, entry.file).toContain(word);
    }
  });
});
