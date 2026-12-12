import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

describe.skipIf(process.platform === 'win32')('the Linux playtest ZIP', () => {
  let folder: string;
  let launcher: string;

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'SECsim Week 1 '));
    launcher = join(folder, 'Play-W1.sh');
    for (const file of ['Play-W1.sh', 'serve-private.mjs']) {
      copyFileSync(new URL(`../scripts/${file}`, import.meta.url), join(folder, file));
    }
  });

  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  it('reports an incomplete extraction before starting the server', () => {
    const run = spawnSync('sh', [launcher], { encoding: 'utf8', timeout: 5000 });
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('dist/index.html');
  });

  it.each(['world', 'world-fixture'])('serves %s from outside the ZIP folder', async (world) => {
    const dist = join(folder, 'dist');
    mkdirSync(join(dist, 'world-fixture'), { recursive: true });
    writeFileSync(join(dist, 'index.html'), '<title>Week 1</title>');
    writeFileSync(join(dist, 'world-fixture', 'meta.json'), '{"fixture":true}');
    if (world === 'world') {
      mkdirSync(join(dist, world));
      writeFileSync(join(dist, world, 'meta.json'), '{"fixture":false}');
    }

    const child = spawn('sh', [launcher], {
      env: { ...process.env, SECSIM_PASS: '' }, timeout: 10000,
    });
    try {
      const lines = createInterface({ input: child.stdout });
      let output = '';
      for await (const line of lines) {
        output += line + '\n';
        if (line.includes('Ctrl+C')) break;
      }
      const origin = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      expect(origin).toBeDefined();
      expect(output).toContain(`${origin}/?theme=local`);
      const firstLink = output.match(/http:\/\/127\.0\.0\.1:\d+\/\?\S+/)?.[0];
      expect(firstLink).toBe(world === 'world-fixture'
        ? `${origin}/?world=fixture&theme=local&intro=0`
        : `${origin}/?theme=local`);
      const meta = await fetch(`${origin}/${world}/meta.json`);
      expect(await meta.json()).toEqual({ fixture: world === 'world-fixture' });
    } finally {
      child.kill();
    }
  });
});
