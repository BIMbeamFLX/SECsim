import { describe, expect, it, vi } from 'vitest';
import { Group, Mesh, MeshLambertMaterial } from 'three';
import { sixHundredPortrait } from '../src/npc/participantPortraits';
import { createBayOutings } from '../src/missions/bayOutings';
import { mountWorkshopCohort } from '../src/missions/workshopCohort';
import type { NpcSystem } from '../src/npc/system';

describe('Wednesday team choice', () => {
  it('seats six anonymous full-body cutouts on the benches with feet on the courtyard', () => {
    const scene = new Group();
    const release = mountWorkshopCohort(scene, () => 2);
    const seated = scene.getObjectByName('Six seated nyms')!;
    const cards = seated.getObjectByName('Tabletop art prints')!;
    expect(cards.children).toHaveLength(6);
    expect(seated.getObjectByName('Bench contact shadows')).toBeInstanceOf(Mesh);
    const places = [[152.8,733.75],[155.5,733.75],[158.3,733.75],
      [152.8,737.75],[157.1,739.45],[159.3,739.45]];
    const bodies = seated.children.filter((c): c is Mesh => c instanceof Mesh && !c.name);
    expect(bodies).toHaveLength(6);
    for (const [i,figure] of bodies.entries()) {
      expect(figure.name).toBe('');
      expect(figure.receiveShadow).toBe(true);
      expect(Math.abs(cards.children[i].position.x-figure.position.x)).toBeGreaterThan(.5);
      expect(figure.position.toArray()).toEqual([places[i][0],2,places[i][1]]);
      expect((figure.material as MeshLambertMaterial).alphaTest).toBeGreaterThan(0);
      const pos = figure.geometry.getAttribute('position');
      const uv = figure.geometry.getAttribute('uv');
      expect(uv.getY(0)).toBe(1);
      expect(uv.getY(uv.count-1)).toBe(0);
      expect(pos.getY(2)).toBeCloseTo(.52);
      expect(pos.getZ(2)).toBeCloseTo(0);
      expect(pos.getY(pos.count-1)).toBeCloseTo(0,1);
      expect(pos.getZ(pos.count-1)).toBeCloseTo(i<4 ? .43 : -.43);
    }
    const urls = ['bam','darren','sat','madmunky','blackcoffee','snick'].map(sixHundredPortrait);
    expect(new Set(urls).size).toBe(6);
    expect(urls.every(Boolean)).toBe(true);
    release();
    expect(seated.children).toHaveLength(0);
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
