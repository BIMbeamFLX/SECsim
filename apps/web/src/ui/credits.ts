/** Credits: every third-party asset and data source, read from public/credits.json. */

/** One asset of credits.json. */
export interface CreditAsset {
  kind: string;
  title: string;
  author: string;
  author_url?: string;
  license: string;
  license_url?: string;
  source: string;
  used_as: string;
  changes: string;
  /** Where to listen to and support the artist (music). */
  support_url?: string;
  support_label?: string;
  /** The release a track comes from (music). */
  album?: string;
  /** Number of tracks of that release (music): one track makes it a single. */
  album_tracks?: number;
}

/** One map data source of credits.json. */
export interface CreditData {
  title: string;
  attribution: string;
  license: string;
  /** Licence text, e.g. the ODbL for OpenStreetMap. */
  license_url?: string;
  source: string;
  used_as: string;
}

/** credits.json, written by tools.assets.credits. */
export interface CreditsFile {
  version: 1;
  data: CreditData[];
  assets: CreditAsset[];
}

/** One line of the view: text parts, some of them links. */
export interface CreditLine {
  title: string;
  titleUrl: string | null;
  author: string;
  authorUrl: string | null;
  license: string;
  licenseUrl: string | null;
  /** What the game uses it for and what was changed. */
  note: string;
  /** A link to support the artist, e.g. "Listen and support on Wavlake". */
  support?: { label: string; url: string } | null;
}

/** A headed group of credit lines. */
export interface CreditSection {
  heading: string;
  /** A note under the heading that holds for every line. */
  intro?: string;
  lines: CreditLine[];
}

/** The credits list as an element for the menu; the file is fetched on first use. */
export interface CreditsBody {
  readonly element: HTMLElement;
  /** Fetch and render credits.json once; later calls do nothing. */
  load(): void;
}

/** A piece of running text: plain, or a link when url is set. */
export interface TextPart {
  text: string;
  url: string | null;
}

const HEADINGS = {
  music: 'Music',
  soundtrack: 'Soundtrack: WEB5 FM',
  data: 'Map data',
  texts: 'Texts',
  attribution: 'Models with attribution (CC BY 4.0), modified',
  icons: 'Icons',
  fonts: 'Fonts',
  cc0: 'Public domain (CC0 1.0)',
  other: 'Other',
} as const;

/** What holds for every soundtrack track on the scooter radio. */
export const SOUNDTRACK_NOTE =
  'Every track streams from Wavlake through its OP3 play counter, so each play counts for the ' +
  'artist. A local copy plays only when the stream fails.';

function httpUrl(value: unknown): string | null {
  return typeof value === 'string' && /^https?:\/\//.test(value) ? value : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** A name without case, spaces and punctuation ("Who's Garden?" equals "Who's Garden"). */
function plainName(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

/**
 * Where a soundtrack track comes from: a one-track release named like its track is "A single",
 * another one-track release "the single", a longer one "the album". Without the release's
 * number of tracks (an older credits.json) only the names decide.
 */
export function releaseNote(asset: Pick<CreditAsset, 'title' | 'album' | 'album_tracks'>): string {
  const album = text(asset.album);
  const alike = album === '' || plainName(album) === plainName(text(asset.title));
  const tracks = typeof asset.album_tracks === 'number' ? asset.album_tracks : null;
  if (alike && (tracks === null || tracks === 1)) return 'A single';
  return tracks === 1 ? `From the single ${album}` : `From the album ${album}`;
}

/** Check the shape of credits.json; null if it is not a credits document. */
export function parseCredits(value: unknown): CreditsFile | null {
  if (typeof value !== 'object' || value === null) return null;
  const doc = value as { version?: unknown; data?: unknown; assets?: unknown };
  if (doc.version !== 1 || !Array.isArray(doc.data) || !Array.isArray(doc.assets)) return null;
  const isRecord = (entry: unknown): boolean => typeof entry === 'object' && entry !== null;
  if (!doc.data.every(isRecord) || !doc.assets.every(isRecord)) return null;
  return doc as unknown as CreditsFile;
}

/**
 * Group the credits: the theme, the soundtrack (the other music, one short line per track), map
 * data, texts, assets with attribution, icons, fonts, the rest, CC0.
 */
export function creditSections(file: CreditsFile): CreditSection[] {
  const data = file.data.map(
    (entry): CreditLine => ({
      title: text(entry.title),
      titleUrl: httpUrl(entry.source),
      author: text(entry.attribution),
      authorUrl: null,
      license: text(entry.license),
      licenseUrl: httpUrl(entry.license_url),
      note: text(entry.used_as),
    }),
  );
  const music: CreditLine[] = [];
  const soundtrack: CreditLine[] = [];
  type Group = 'texts' | 'attribution' | 'icons' | 'fonts' | 'cc0' | 'other';
  const groups: Record<Group, CreditLine[]> = {
    texts: [],
    attribution: [],
    icons: [],
    fonts: [],
    cc0: [],
    other: [],
  };
  for (const asset of file.assets) {
    const license = text(asset.license);
    if (asset.kind === 'music') {
      const url = httpUrl(asset.support_url);
      const theme = music.length === 0;
      const note = theme
        ? [text(asset.used_as), text(asset.changes)].filter((part) => part !== '').join('. ')
        : releaseNote(asset);
      (theme ? music : soundtrack).push({
        title: text(asset.title),
        titleUrl: httpUrl(asset.source),
        author: text(asset.author),
        authorUrl: httpUrl(asset.author_url),
        license,
        licenseUrl: httpUrl(asset.license_url),
        note,
        support: url ? { label: text(asset.support_label) || url, url } : null,
      });
      continue;
    }
    // A text a talk adapts (CC BY-SA) is no model: it gets its own heading.
    const group: Group =
      asset.kind === 'text'
        ? 'texts'
        : asset.kind === 'icons'
        ? 'icons'
        : asset.kind === 'font'
          ? 'fonts'
          : /^CC BY/i.test(license)
          ? 'attribution'
          : /^CC0/i.test(license)
            ? 'cc0'
            : 'other';
    groups[group].push({
      title: text(asset.title),
      titleUrl: httpUrl(asset.source),
      author: text(asset.author),
      authorUrl: httpUrl(asset.author_url),
      license,
      licenseUrl: httpUrl(asset.license_url),
      note: [text(asset.used_as), text(asset.changes)].filter((part) => part !== '').join('. '),
    });
  }
  return [
    { heading: HEADINGS.music, lines: music },
    { heading: HEADINGS.soundtrack, intro: SOUNDTRACK_NOTE, lines: soundtrack },
    { heading: HEADINGS.data, lines: data },
    { heading: HEADINGS.texts, lines: groups.texts },
    { heading: HEADINGS.attribution, lines: groups.attribution },
    { heading: HEADINGS.icons, lines: groups.icons },
    { heading: HEADINGS.fonts, lines: groups.fonts },
    { heading: HEADINGS.other, lines: groups.other },
    { heading: HEADINGS.cc0, lines: groups.cc0 },
  ].filter((section) => section.lines.length > 0);
}

function part(label: string, url: string | null): HTMLElement {
  if (!url) {
    const span = document.createElement('span');
    span.textContent = label;
    return span;
  }
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = label;
  return link;
}

/** Split text at its http(s) addresses, so they can be shown as links. */
export function linkParts(value: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of value.matchAll(/https?:\/\/[^\s)]+/g)) {
    const url = match[0].replace(/[.,;]+$/, '');
    if (match.index > last) parts.push({ text: value.slice(last, match.index), url: null });
    parts.push({ text: url, url });
    last = match.index + url.length;
  }
  if (last < value.length) parts.push({ text: value.slice(last), url: null });
  return parts;
}

/** Text with its addresses as links, for the attribution paragraph. */
export function linkedText(value: string): HTMLElement[] {
  return linkParts(value).map((piece) => part(piece.text, piece.url));
}

function renderSections(sections: readonly CreditSection[]): HTMLElement[] {
  return sections.flatMap((section) => {
    const heading = document.createElement('h3');
    heading.textContent = section.heading;
    const intro: HTMLElement[] = [];
    if (section.intro) {
      const note = document.createElement('p');
      note.className = 'credits-note';
      note.textContent = section.intro;
      intro.push(note);
    }
    const list = document.createElement('ul');
    list.className = 'credits-list';
    for (const line of section.lines) {
      const item = document.createElement('li');
      const head = document.createElement('div');
      head.append(part(line.title, line.titleUrl));
      if (line.author !== '') head.append(' by ', part(line.author, line.authorUrl));
      if (line.license !== '') head.append(' · ', part(line.license, line.licenseUrl));
      const note = document.createElement('div');
      note.className = 'credits-note';
      note.textContent = line.note;
      item.append(head, note);
      if (line.support) {
        const support = document.createElement('div');
        support.className = 'credits-support';
        support.append(part(line.support.label, line.support.url));
        item.append(support);
      }
      list.append(item);
    }
    return [heading, ...intro, list];
  });
}

/**
 * Create the credits list. The file at url is fetched on the first load(); until then, and if
 * it cannot be read, the element says so (the attribution line stands above it in the menu).
 */
export function createCreditsBody(url: string): CreditsBody {
  const element = document.createElement('div');
  const status = document.createElement('p');
  status.className = 'credits-note';
  status.textContent = 'Loading the list of assets ...';
  element.append(status);
  let loaded = false;

  async function fetchCredits(): Promise<void> {
    try {
      const response = await fetch(url);
      const file = response.ok ? parseCredits(await response.json()) : null;
      if (file) element.replaceChildren(...renderSections(creditSections(file)));
      else status.textContent = 'The list of assets could not be read.';
    } catch {
      status.textContent = 'The list of assets could not be loaded.';
    }
  }

  return {
    element,
    load(): void {
      if (loaded) return;
      loaded = true;
      void fetchCredits();
    },
  };
}
