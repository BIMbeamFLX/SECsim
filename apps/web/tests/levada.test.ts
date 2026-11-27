import { expect, it } from 'vitest';
import { pour, SPRING } from '../src/minigames/levada';

it('cannot draw from a dry terrace and splits three measures without creating water', () => {
  expect(pour(SPRING, 1)).toBe(SPRING);
  const watered = pour(pour(pour(SPRING, 0), 0), 1);
  expect(watered).toEqual([1, 1, 1]);
  expect(SPRING).toEqual([3, 0, 0]);
});
