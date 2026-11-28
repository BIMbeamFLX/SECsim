import { describe, expect, it, vi } from 'vitest';
import { Box3, Group, InstancedMesh, Matrix4, Vector3 } from 'three';
import { sixHundredPortrait } from '../src/npc/participantPortraits';
import { createBayOutings } from '../src/missions/bayOutings';
import { mountWorkshopCohort } from '../src/missions/workshopCohort';
import type { NpcSystem } from '../src/npc/system';

describe('Wednesday team choice', () => {
  it('gives each bench place a distinct costume silhouette in four shared draws', () => {
    const scene = new Group();
    const release = mountWorkshopCohort(scene, () => 0);
    const seated = scene.getObjectByName('Six seated nyms')!;
    const places = [[152.8,733.75],[155.5,733.75],[158.3,733.75],
      [152.8,737.75],[157.1,739.45],[159.3,739.45]];
    const bounds = places.map(() => new Box3());
    const transform = new Matrix4(), centre = new Vector3();
    const cards = seated.getObjectByName('Tabletop art prints')!;
    expect(cards.children).toHaveLength(6);
    expect(cards.children.every(card => !card.name && card.position.y > .78)).toBe(true);
    const printUrls = ['bam','darren','sat','madmunky','blackcoffee','snick'].map(sixHundredPortrait);
    expect(new Set(printUrls).size).toBe(6);
    expect(printUrls.every(Boolean)).toBe(true);
    const batches = seated.children.filter(c=>c instanceof InstancedMesh);
    expect(batches).toHaveLength(4);
    for (const mesh of batches) {
      expect(mesh).toBeInstanceOf(InstancedMesh);
      const batch = mesh as InstancedMesh;
      batch.geometry.computeBoundingBox();
      for (let i=0; i<batch.count; i++) {
        batch.getMatrixAt(i,transform);
        centre.setFromMatrixPosition(transform);
        const place=places.findIndex(([x,z])=>Math.hypot(centre.x-x,centre.z-z)<.72);
        expect(place).toBeGreaterThanOrEqual(0);
        bounds[place].union(batch.geometry.boundingBox!.clone().applyMatrix4(transform));
      }
    }
    expect(bounds[1].max.y).toBeGreaterThan(1.72); // the two long ears clear the other hats
    expect(bounds[4].max.y).toBeGreaterThan(bounds[2].max.y); // swept crest over round helmet
    expect(bounds[5].min.x-places[5][0]).toBeLessThan(-.45); // the striped tail clears the coat
    expect(new Set(bounds.map(b=>Math.round(b.max.y*100))).size).toBe(6);
    release();
  });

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
