import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Every `models/` file loads from the asset base (CLAUDE.md "Asset hosting"). The app base is
 * only for code-shipped files such as credits.json and the world fixture. With a CDN as asset
 * base, a model read from the app base answers 404 and fails silently (asset audit P2).
 */

const SRC = fileURLToPath(new URL('../src/', import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|js|mjs)$/.test(entry.name) ? [path] : [];
  });
}

/** Source without block comments and whole-line comments, with LF line ends. */
function code(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

/** Statements (split at semicolons) that join the app base with a models/ path. */
function appBaseModelJoins(text: string): string[] {
  return code(text)
    .split(';')
    .filter((statement) => /\b(appBaseUrl|APP_BASE)\b/.test(statement))
    // A path with models/, or a per-file switch to the app base (`appModel ? APP_BASE : base`).
    .filter((s) => /models\//.test(s) || /\?\s*APP_BASE\b|\bAPP_BASE\s*:/.test(s))
    .map((statement) => statement.trim());
}

describe('asset bases', () => {
  it('spots an app base joined with models/', () => {
    const coast = "const a = loader.loadAsync((options.appBaseUrl ?? './') + 'models/x.glb');";
    expect(appBaseModelJoins(coast)).toHaveLength(1);
    expect(appBaseModelJoins('const url = `${APP_BASE}models/gigi.glb`;')).toHaveLength(1);
    const npc = 'url: `${def.appModel ? APP_BASE : baseUrl}${def.model}`;';
    expect(appBaseModelJoins(npc)).toHaveLength(1);
    const credits = 'const credits = `${options.appBaseUrl ?? base}credits.json`;';
    expect(appBaseModelJoins(credits)).toEqual([]);
    expect(appBaseModelJoins("const m = assetBase + 'models/world/forts.glb';")).toEqual([]);
  });

  it('never loads a models/ file from the app base', () => {
    const found = sourceFiles(SRC).flatMap((file) =>
      appBaseModelJoins(readFileSync(file, 'utf8')).map(
        (statement) => `${relative(SRC, file)}: ${statement.slice(0, 120)}`,
      ),
    );
    expect(found).toEqual([]);
  });
});
