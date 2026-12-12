import { Box3, type Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CUT_AT_M, PORTAL, PORTAL_MOUTH_M, routePoint } from '../src/walk/route';
import { createPortal, PORTAL_BUILD, portalFrame, portalSolids } from '../src/world/walk/portal';

/** The ground at the mouth, as TECH-WALK measured it, metres. */
const MOUTH_GROUND_M = 22.7;

describe('the portal at the end of the Walk', () => {
  it('stands at the mouth, its opening back down the route, the wall top 3 m over the bore', () => {
    const portal = createPortal(() => MOUTH_GROUND_M);
    const { object } = portal;
    expect([object.position.x, object.position.z]).toEqual([PORTAL.x, PORTAL.z]);
    // Out of the opening is back down the route, towards the cut.
    const out = new Vector3(0, 0, 1).applyQuaternion(object.quaternion);
    const back = routePoint(CUT_AT_M);
    expect(out.x * (back.x - PORTAL.x) + out.z * (back.z - PORTAL.z)).toBeGreaterThan(7);
    expect(PORTAL_MOUTH_M - CUT_AT_M).toBe(8);
    const wall = object.getObjectByName('walk:portal-head-wall') as Mesh;
    const box = new Box3().setFromObject(wall);
    const { edge, top } = portalFrame();
    expect(edge).toBeCloseTo(4.1, 9);
    expect(box.max.y).toBeCloseTo(MOUTH_GROUND_M + top, 6);
    expect(MOUTH_GROUND_M + top).toBeCloseTo(29.1, 6);
    expect(PORTAL_BUILD.bore).toEqual({ width: 4.2, height: 3.4, wing: 2 });
    // The rock behind rises into the slope.
    const rock = new Box3().setFromObject(object.getObjectByName('walk:portal-rock') as Mesh);
    expect(rock.max.y).toBeCloseTo(MOUTH_GROUND_M + top + PORTAL_BUILD.blockRiseM, 6);
    portal.dispose();
    expect(object.parent).toBeNull();
  });

  it('keeps the player out with a box behind the wall and two low wing boxes', () => {
    const solids = portalSolids(MOUTH_GROUND_M);
    expect(solids).toHaveLength(3);
    const [body, ...wings] = solids;
    const { edge, top } = portalFrame();
    expect(body.half[0]).toBeCloseTo(edge, 9);
    // From the foot below the ground to the wall top.
    expect(body.centre[1] + body.half[1]).toBeCloseTo(MOUTH_GROUND_M + top, 9);
    expect(body.centre[1] - body.half[1]).toBeCloseTo(MOUTH_GROUND_M - PORTAL_BUILD.footM, 9);
    // Its front is the mouth: the centre lies half its depth behind it.
    const out = { x: Math.sin(PORTAL.yaw), z: Math.cos(PORTAL.yaw) };
    const behind = (body.centre[0] - PORTAL.x) * out.x + (body.centre[2] - PORTAL.z) * out.z;
    expect(behind).toBeCloseTo(-body.half[2], 6);
    for (const wing of wings) {
      expect(wing.centre[1] + wing.half[1]).toBeCloseTo(MOUTH_GROUND_M + PORTAL_BUILD.wingEndM, 9);
      expect(wing.yaw).toBe(PORTAL.yaw);
    }
  });
});
