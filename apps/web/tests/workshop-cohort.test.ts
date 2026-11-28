import { describe, expect, it, vi } from 'vitest';
import { Group } from 'three';
import { createBayOutings } from '../src/missions/bayOutings';
import { mountWorkshopCohort } from '../src/missions/workshopCohort';
import type { NpcSystem } from '../src/npc/system';

describe('Wednesday team choice', () => {
  it('joins the player with fourteen named participants and six anonymous bench seats', () => {
    const city = ['jin','pablo','gigi','brainorb','bitblitboi','shadrach','franchovy','secrab','mapsky','flx600'];
    const npcs = {list: () => city.map(id=>({id,x:0,z:0,visible:true})), moveTo: vi.fn(()=>true),
      setHidden:vi.fn()} as unknown as NpcSystem;
    const scene = new Group();
    const outing = createBayOutings(npcs,()=>false,()=>false,()=>mountWorkshopCohort(scene,()=>0));
    outing.start('workshop');
    expect(npcs.moveTo).toHaveBeenCalledTimes(city.length);
    const guests = scene.getObjectByName('Wednesday workshop visitors')!;
    const visitors = guests.children.slice(0, -1).map(c=>c.name);
    expect(new Set([...city,...visitors]).size).toBe(14);
    expect(guests.getObjectByName('Six seated nyms')).toBeTruthy();
    outing.start('workshop');
    expect(scene.children).toHaveLength(1);
    outing.update({x:0,z:0});
    expect(scene.children).toHaveLength(0);
  });
});
