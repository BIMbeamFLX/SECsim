/**
 * Shapes the steps of week 1 share: the bed of every night and the view of a start position.
 * The rows themselves live in the week 1 data files next to this one.
 */
import { type Day, hoursOf } from '../../calendar/days';
import type { GroundPoint, ObjectiveDef } from '../logic';

/** A help line: who says it and what; the hub shows it once after afterS seconds. */
export type Help = NonNullable<ObjectiveDef['help']>;

/** Every bed step: E at the flat door ends the day, the shared beat "sleep" plays the card. */
export const BED = {
  text: 'Sleep · E at the door',
  label: 'Bed',
  frontM: 0.9,
  useM: 2.6,
  usePrompt: 'E: go to bed',
} as const;

/** One night's bed step; `next` is the first step of the morning. */
export function sleepStep(
  id: string,
  day: Day,
  clock: string,
  next: string,
  help: Help,
): ObjectiveDef {
  return {
    id,
    verb: 'sleep',
    text: day === 'sunday' ? BED.text : 'Poncha with the flatmates · E at the door',
    label: BED.label,
    target: { kind: 'door', frontM: BED.frontM },
    useM: BED.useM,
    usePrompt: day === 'sunday' ? BED.usePrompt : 'E · Join the flatmates',
    beat: 'sleep',
    next,
    ringM: 1,
    beaconM: 4,
    leash: 'flat',
    day,
    hours: hoursOf(clock),
    resumeAtDoor: true,
    help,
  };
}

/** A start position at `from`, the camera looking at `to` (forward is -sin yaw, -cos yaw). */
export function facing(from: GroundPoint, to: GroundPoint): { x: number; z: number; yaw: number } {
  return { x: from.x, z: from.z, yaw: Math.atan2(from.x - to.x, from.z - to.z) };
}
