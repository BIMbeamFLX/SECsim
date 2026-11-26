import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import { parseUrlOptions } from '../src/debug';
import {
  AUTO_QUALITY,
  type AutoQualityState,
  autoStartTier,
  classifyGpu,
  createAutoQualityState,
  nextAutoTier,
  pixelRatioFor,
  quantizeScale,
  startTier,
  stepAutoQuality,
} from '../src/render/autoQuality';
import {
  INTEGRATED_MSAA_MAX,
  POST_TIERS,
  postSettingsFor,
  scaledSize,
  skipDarkLights,
} from '../src/render/post';

/** A machine whose frame costs fixedMs plus perScaleMs at full scale, shown at refreshHz. */
interface Machine {
  fixedMs: number;
  perScaleMs: number;
  /** Display refresh the frame interval snaps to; 0 = uncapped. */
  refreshHz: number;
  /** True reports the GPU time to the controller. */
  gpuTimer: boolean;
}

function frameCost(machine: Machine, scale: number): number {
  return machine.fixedMs + machine.perScaleMs * scale * scale;
}

/** Run the controller against a machine for some seconds; returns the scales it went through. */
function run(
  machine: Machine,
  seconds: number,
  start: AutoQualityState = createAutoQualityState(1),
): { state: AutoQualityState; scales: number[]; tiers: string[]; changes: number } {
  let state = start;
  const scales: number[] = [];
  const tiers: string[] = [];
  let changes = 0;
  for (let t = 0; t < seconds * 1000; ) {
    const cost = frameCost(machine, state.scale);
    const vsync = machine.refreshHz > 0 ? 1000 / machine.refreshHz : 0;
    const frameMs = vsync > 0 ? Math.max(1, Math.ceil(cost / vsync - 1e-9)) * vsync : cost;
    // The GPU does about three quarters of the frame; the rest is the browser.
    const step = stepAutoQuality(state, { frameMs, gpuMs: machine.gpuTimer ? cost * 0.75 : null });
    state = step.state;
    if (step.scaleChanged) changes += 1;
    if (step.tier) tiers.push(step.tier);
    scales.push(state.scale);
    t += frameMs;
  }
  return { state, scales, tiers, changes };
}

describe('GPU class from the renderer string', () => {
  it('tells integrated from discrete GPUs', () => {
    const uhd = 'ANGLE (Intel, Intel(R) UHD Graphics (0x0000A788) Direct3D11 vs_5_0 ps_5_0, D3D11)';
    expect(classifyGpu(uhd)).toBe('integrated');
    expect(classifyGpu('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)')).toBe('integrated');
    expect(classifyGpu('ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0)')).toBe('integrated');
    expect(classifyGpu('Adreno (TM) 740')).toBe('integrated');
    expect(classifyGpu('Mali-G78')).toBe('integrated');
    expect(classifyGpu('Apple GPU')).toBe('integrated');
    expect(
      classifyGpu('ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 Laptop GPU (0x000027E0) Direct3D11)'),
    ).toBe('discrete');
    expect(classifyGpu('ANGLE (AMD, AMD Radeon RX 7800 XT Direct3D11)')).toBe('discrete');
    expect(classifyGpu('ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11)')).toBe('discrete');
    expect(classifyGpu('ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max, Unspecified)')).toBe(
      'discrete',
    );
    expect(classifyGpu('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))')).toBe('software');
    expect(classifyGpu('')).toBe('unknown');
    expect(classifyGpu(null)).toBe('unknown');
    expect(classifyGpu('Some New Chip 9000')).toBe('unknown');
  });

  it('starts integrated GPUs on low and leaves the others on the default', () => {
    expect(startTier('integrated', 'medium')).toBe('low');
    expect(startTier('software', 'medium')).toBe('low');
    expect(startTier('discrete', 'medium')).toBe('medium');
    expect(startTier('unknown', 'medium')).toBe('medium');
  });

  it('reuses the tier it settled on only for the same class of GPU', () => {
    expect(autoStartTier('discrete', 'discrete:high', 'medium')).toBe('high');
    expect(autoStartTier('integrated', 'discrete:high', 'medium')).toBe('low');
    expect(autoStartTier('integrated', 'integrated:medium', 'medium')).toBe('medium');
    expect(autoStartTier('discrete', null, 'medium')).toBe('medium');
    expect(autoStartTier('discrete', 'discrete:ultra', 'medium')).toBe('medium');
  });
});

describe('render scale controller', () => {
  it('keeps the scale on its grid and in range', () => {
    expect(quantizeScale(0.77)).toBe(0.75);
    expect(quantizeScale(0.2)).toBe(AUTO_QUALITY.minScale);
    expect(quantizeScale(3)).toBe(AUTO_QUALITY.maxScale);
    expect(createAutoQualityState(0.83).scale).toBe(0.85);
  });

  it('stays at full scale on a fast machine', () => {
    const fast: Machine = { fixedMs: 2, perScaleMs: 4, refreshHz: 0, gpuTimer: false };
    const { state, changes } = run(fast, 20);
    expect(state.scale).toBe(1);
    expect(changes).toBe(0);
  });

  it('scales down within two seconds of the warm-up until the target holds (uncapped)', () => {
    // 7 + 18.5 at full scale: the measured low tier of the Intel UHD, about 25 ms.
    const igpu: Machine = { fixedMs: 7, perScaleMs: 18.5, refreshHz: 0, gpuTimer: false };
    const early = run(igpu, AUTO_QUALITY.warmupS + 2);
    expect(frameCost(igpu, early.state.scale)).toBeLessThan(AUTO_QUALITY.targetMs * 1.06);
    const { state, scales } = run(igpu, 60);
    expect(frameCost(igpu, state.scale)).toBeLessThan(AUTO_QUALITY.targetMs * 1.06);
    // Not lower than needed: one step up would miss the dead band's upper edge.
    const up = quantizeScale(state.scale + 2 * AUTO_QUALITY.quantum);
    expect(frameCost(igpu, up)).toBeGreaterThan(AUTO_QUALITY.targetMs * AUTO_QUALITY.upBelow);
    // Settled: the last 30 seconds see a single scale.
    const tail = new Set(scales.slice(-Math.floor(scales.length / 2)));
    expect(tail.size).toBe(1);
  });

  it('holds 60 fps behind a 60 Hz display, with and without a GPU timer', () => {
    for (const gpuTimer of [true, false]) {
      const igpu: Machine = { fixedMs: 7, perScaleMs: 18.5, refreshHz: 60, gpuTimer };
      const { state, scales } = run(igpu, 240);
      expect(frameCost(igpu, state.scale)).toBeLessThanOrEqual(1000 / 60);
      // With a timer it rests; without one it probes upwards ever more rarely.
      const tail = scales.slice(-Math.floor(scales.length / 4));
      const missed = tail.filter((scale) => frameCost(igpu, scale) > 1000 / 60).length;
      expect(missed / tail.length).toBeLessThan(gpuTimer ? 0.001 : 0.05);
    }
  });

  it('does not swing: few changes over ten minutes at a constant load', () => {
    for (const refreshHz of [0, 60, 144]) {
      for (const gpuTimer of [true, false]) {
        const machine: Machine = { fixedMs: 6, perScaleMs: 16, refreshHz, gpuTimer };
        const { changes } = run(machine, 600);
        expect(changes).toBeLessThan(40);
      }
    }
  });

  it('comes back up when the load drops', () => {
    const heavy: Machine = { fixedMs: 7, perScaleMs: 22, refreshHz: 0, gpuTimer: false };
    const light: Machine = { fixedMs: 4, perScaleMs: 6, refreshHz: 0, gpuTimer: false };
    const low = run(heavy, 20).state;
    expect(low.scale).toBeLessThan(0.8);
    expect(run(light, 30, low).state.scale).toBe(1);
  });

  it('recovers after a passing load without waiting out a long hold', () => {
    const igpu: Machine = { fixedMs: 6, perScaleMs: 12, refreshHz: 0, gpuTimer: false };
    const rest = run(igpu, 30).state;
    // A burst: another program takes the GPU on and off for 20 seconds.
    let state = rest;
    for (let i = 0; i < 20; i++) {
      const loaded: Machine = { ...igpu, fixedMs: i % 2 === 0 ? 30 : 6 };
      state = run(loaded, 1, state).state;
    }
    expect(state.scale).toBeLessThan(rest.scale);
    // Back inside the dead band below the resting scale, not stuck at the burst's low.
    const after = run(igpu, 30, state).state.scale;
    expect(after).toBeGreaterThanOrEqual(rest.scale - 2 * AUTO_QUALITY.quantum - 1e-9);
    expect(after).toBeGreaterThan(state.scale);
  });

  it('does not swing when the GPU timer reads too low', () => {
    // The timer claims half the real cost; behind 60 Hz only the missed frames tell.
    let state = createAutoQualityState(1);
    let changes = 0;
    for (let t = 0; t < 600000; ) {
      const cost = 6 + 16 * state.scale * state.scale;
      const frameMs = Math.ceil(cost / (1000 / 60) - 1e-9) * (1000 / 60);
      const step = stepAutoQuality(state, { frameMs, gpuMs: cost * 0.3 });
      state = step.state;
      if (step.scaleChanged) changes += 1;
      t += frameMs;
    }
    expect(changes).toBeLessThan(40);
    expect(6 + 16 * state.scale * state.scale).toBeLessThanOrEqual(1000 / 60);
  });

  it('ignores hitches and empty samples', () => {
    let state = createAutoQualityState(1);
    for (let i = 0; i < 200; i++) state = stepAutoQuality(state, { frameMs: 8 }).state;
    for (const frameMs of [900, 0, -5, Number.NaN]) {
      const step = stepAutoQuality(state, { frameMs });
      expect(step.scaleChanged).toBe(false);
      expect(step.state.frameMs).toBeCloseTo(state.frameMs, 6);
    }
  });

  it('asks for a lower tier only after seconds over budget at the smallest scale', () => {
    const hopeless: Machine = { fixedMs: 30, perScaleMs: 30, refreshHz: 0, gpuTimer: false };
    const short = run(hopeless, AUTO_QUALITY.warmupS + 3);
    expect(short.state.scale).toBe(AUTO_QUALITY.minScale);
    expect(short.tiers).toEqual([]);
    const long = run(hopeless, AUTO_QUALITY.warmupS + 12);
    expect(long.tiers[0]).toBe('down');
  });

  it('asks for a higher tier only after a long time with large headroom at full scale', () => {
    const strong: Machine = { fixedMs: 2, perScaleMs: 3, refreshHz: 0, gpuTimer: false };
    expect(run(strong, AUTO_QUALITY.tierUpAfterS - 5).tiers).toEqual([]);
    expect(run(strong, AUTO_QUALITY.tierUpAfterS + 5).tiers).toEqual(['up']);
    // Behind a 60 Hz display the frame time shows no headroom; only a GPU timer can.
    const capped: Machine = { ...strong, refreshHz: 60 };
    expect(run(capped, 60).tiers).toEqual([]);
    expect(run({ ...capped, gpuTimer: true }, 60).tiers).toContain('up');
    // 12 ms of 16.7 is fine for this tier, not room for the next.
    const busy: Machine = { fixedMs: 4, perScaleMs: 8, refreshHz: 0, gpuTimer: false };
    expect(run(busy, 90).tiers).toEqual([]);
  });

  it('never returns to a tier it left for being too slow', () => {
    expect(nextAutoTier('medium', 'down', new Set())).toBe('low');
    expect(nextAutoTier('low', 'down', new Set())).toBeNull();
    expect(nextAutoTier('low', 'up', new Set())).toBe('medium');
    expect(nextAutoTier('low', 'up', new Set(['medium'] as const))).toBeNull();
    expect(nextAutoTier('high', 'up', new Set())).toBeNull();
  });
});

describe('pixels', () => {
  it('caps the pixel ratio by tier and by the pixel budget of an integrated GPU', () => {
    expect(pixelRatioFor(1.3, 1.5, 1334, 1000, null)).toBeCloseTo(1.3);
    expect(pixelRatioFor(2, 1.5, 1334, 1000, null)).toBeCloseTo(1.5);
    expect(pixelRatioFor(1.3, 1, 1334, 1000, 1400000)).toBe(1);
    const ratio = pixelRatioFor(1.3, 1.5, 1334, 1000, 1400000);
    expect(1334 * 1000 * ratio * ratio).toBeCloseTo(1400000, -2);
    // A 4K panel in a browser at scale 1.
    const big = pixelRatioFor(1, 1, 3840, 2160, 1400000);
    expect(3840 * 2160 * big * big).toBeLessThanOrEqual(1400001);
    expect(pixelRatioFor(0, 1, 800, 600, null)).toBe(1);
  });

  it('sizes the scene targets for a render scale', () => {
    expect(scaledSize(1334, 1000, 1)).toEqual([1334, 1000]);
    expect(scaledSize(1334, 1000, 0.75)).toEqual([1001, 750]);
    expect(scaledSize(1334, 1000, 5)).toEqual([1334, 1000]);
    expect(scaledSize(2, 2, 0.1)).toEqual([1, 1]);
  });

  it('leaves the tiers alone on discrete GPUs and caps MSAA on integrated ones', () => {
    for (const quality of ['low', 'medium', 'high'] as const) {
      expect(postSettingsFor(quality, 'discrete')).toBe(POST_TIERS[quality]);
      expect(postSettingsFor(quality, 'unknown')).toBe(POST_TIERS[quality]);
      const integrated = postSettingsFor(quality, 'integrated');
      expect(integrated.msaaSamples).toBeLessThanOrEqual(INTEGRATED_MSAA_MAX);
      expect(integrated.bloom).toBe(POST_TIERS[quality].bloom);
    }
    expect(POST_TIERS.high.msaaSamples).toBe(8);
  });
});

describe('dark lights', () => {
  it('guards the BRDF of point and spot lights and nothing else', () => {
    const chunk = ShaderChunk.lights_fragment_begin;
    const patched = skipDarkLights(chunk);
    expect(patched).not.toBe(chunk);
    expect(patched.match(/if \( directLight\.visible \) \{/g)?.length).toBe(2);
    // Sun and area lights keep three's code; undoing the guard gives the original back.
    const undone = patched.replace(/if \( directLight\.visible \) \{\n\t\t\t(RE_Direct[^\n]+)\n\t\t\}/g, '$1');
    expect(undone).toBe(chunk);
    expect(skipDarkLights(patched)).toBe(patched);
  });
});

describe('address', () => {
  it('reads ?quality=auto and ?scale', () => {
    expect(parseUrlOptions('?quality=auto').autoQuality).toBe(true);
    expect(parseUrlOptions('?quality=auto').quality).toBeNull();
    expect(parseUrlOptions('?quality=low').autoQuality).toBe(false);
    expect(parseUrlOptions('?quality=low&scale=0.75').renderScale).toBe(0.75);
    expect(parseUrlOptions('?scale=0.1').renderScale).toBe(0.5);
    expect(parseUrlOptions('').renderScale).toBeNull();
  });
});
