import { expect, it } from 'vitest';
import { DESK, TOOLS, href, parseRoute } from '../src/cde/router';
import { sceneText, type Scene } from '../src/cde/screenplay';

it('starts with Story and keeps old technical links behind Details', () => {
  expect(DESK).toEqual(['screenplay', 'dialogue', 'characters']);
  expect(parseRoute('')).toEqual({ view: 'screenplay', args: [] });
  expect(parseRoute('#/unknown/raw-id')).toEqual({ view: 'screenplay', args: [] });
  for (const view of TOOLS) {
    expect(parseRoute(href(view, 'an old/link'))).toEqual({ view, args: ['an old/link'] });
  }
  expect(parseRoute(href('dialogue', '06'))).toEqual({ view: 'dialogue', args: ['06'] });
});

it('lifts just the location out of the reading view and keeps the whole editable body', () => {
  const body = '**Tuesday · Market Hall**\r\n\r\n**YOU**  Is the stall open?';
  const scene: Scene = { id: '06', title: 'Market', body, start: 0, end: body.length };
  expect(sceneText(scene)).toEqual({ place: 'Tuesday · Market Hall', body: '**YOU**  Is the stall open?' });
  expect(scene.body).toBe(body);
  expect(sceneText({ ...scene, body: '**YOU**  Ready?' }))
    .toEqual({ place: 'Tuesday · Market', body: '**YOU**  Ready?' });
});
