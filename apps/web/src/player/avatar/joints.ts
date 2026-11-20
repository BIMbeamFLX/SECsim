/** Joints the animation code looks up by name. */
export const JOINT_KEYS = [
  'hips',
  'spine',
  'head',
  'leftThigh',
  'rightThigh',
  'leftShin',
  'rightShin',
  'leftFoot',
  'rightFoot',
  'leftToe',
  'rightToe',
  'leftUpperArm',
  'rightUpperArm',
  'leftForeArm',
  'rightForeArm',
  'leftHand',
  'rightHand',
] as const;

/** Key of a known joint. */
export type JointKey = (typeof JOINT_KEYS)[number];

/** Joint key to the name used in a skin; missing joints are absent. */
export type JointNames = Partial<Record<JointKey, string>>;

const SIDED: Record<string, RegExp> = {
  Thigh: /^(upleg|upperleg|thigh)$/,
  Shin: /^(leg|lowerleg|shin|calf)$/,
  Foot: /^(foot|ankle)$/,
  Toe: /^(toebase|toe|toes|ball)$/,
  UpperArm: /^(arm|upperarm)$/,
  ForeArm: /^(forearm|lowerarm)$/,
  Hand: /^(hand|wrist)$/,
};

/** Lower-case joint name without rig prefix and separators. */
export function normaliseJointName(name: string): string {
  return name
    .toLowerCase()
    .replace(/^.*[:|]/, '')
    .replace(/^mixamorig\d*/, '')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Map the joint names of a skin (Mixamo style and close relatives) to known joints. The first
 * match in skin order wins, so "spine" is the lowest spine joint of a top-down skeleton.
 */
export function findJoints(names: readonly string[]): JointNames {
  const found: JointNames = {};
  for (const name of names) {
    const key = normaliseJointName(name);
    if (/^(hips|hip|pelvis)$/.test(key)) found.hips ??= name;
    else if (/^spine\d*$/.test(key)) found.spine ??= name;
    else if (key === 'head') found.head ??= name;
    const sided = /^(left|right|l|r)(.+)$/.exec(key);
    if (!sided) continue;
    const side = sided[1].startsWith('l') ? 'left' : 'right';
    for (const [part, pattern] of Object.entries(SIDED)) {
      if (pattern.test(sided[2])) found[`${side}${part}` as JointKey] ??= name;
    }
  }
  return found;
}
