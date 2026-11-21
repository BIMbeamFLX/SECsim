/** Credits view: every third-party asset and data source, read from public/credits.json. */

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
}

/** A headed group of credit lines. */
export interface CreditSection {
  heading: string;
  lines: CreditLine[];
}

/** The credits view: a panel over the game, toggled by a key or the HUD button. */
export interface CreditsView {
  readonly open: boolean;
  toggle(force?: boolean): void;
  dispose(): void;
}

const HEADINGS = {
  data: 'Map data',
  attribution: 'Models with attribution (CC BY 4.0), modified',
  cc0: 'Public domain (CC0 1.0)',
  other: 'Other',
} as const;

function httpUrl(value: unknown): string | null {
  return typeof value === 'string' && /^https?:\/\//.test(value) ? value : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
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

/** Group the credits for display: map data, attribution-required assets, CC0, the rest. */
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
  const groups: Record<'attribution' | 'cc0' | 'other', CreditLine[]> = {
    attribution: [],
    cc0: [],
    other: [],
  };
  for (const asset of file.assets) {
    const license = text(asset.license);
    const group = /^CC BY/i.test(license) ? 'attribution' : /^CC0/i.test(license) ? 'cc0' : 'other';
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
    { heading: HEADINGS.data, lines: data },
    { heading: HEADINGS.attribution, lines: groups.attribution },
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

function renderSections(sections: readonly CreditSection[]): HTMLElement[] {
  return sections.flatMap((section) => {
    const heading = document.createElement('h3');
    heading.textContent = section.heading;
    const list = document.createElement('ul');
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
      list.append(item);
    }
    return [heading, list];
  });
}

/**
 * Create the credits panel inside container. The file at url is fetched on first opening;
 * always shown: the attribution line of the map data (fallback).
 */
export function createCreditsView(
  container: HTMLElement,
  url: string,
  fallback: string,
): CreditsView {
  const panel = document.createElement('div');
  panel.className = 'credits-view';
  panel.hidden = true;
  const title = document.createElement('h2');
  title.textContent = 'Credits';
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Close (C)';
  const body = document.createElement('div');
  body.textContent = fallback;
  panel.append(close, title, body);
  container.append(panel);
  let loaded = false;

  async function load(): Promise<void> {
    loaded = true;
    try {
      const response = await fetch(url);
      const file = response.ok ? parseCredits(await response.json()) : null;
      if (file) body.replaceChildren(...renderSections(creditSections(file)));
    } catch {
      body.textContent = fallback;
    }
  }

  const view: CreditsView = {
    get open(): boolean {
      return !panel.hidden;
    },
    toggle(force?: boolean): void {
      panel.hidden = !(force ?? panel.hidden);
      if (!panel.hidden && !loaded) void load();
    },
    dispose(): void {
      window.removeEventListener('keydown', onKeyDown);
      panel.remove();
    },
  };
  function onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.code === 'KeyC') view.toggle();
    else if (event.code === 'Escape' && view.open) view.toggle(false);
  }
  window.addEventListener('keydown', onKeyDown);
  close.addEventListener('click', () => view.toggle(false));
  return view;
}
