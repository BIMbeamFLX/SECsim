import {
  Box3, BoxGeometry, type Camera, Color, CylinderGeometry, DodecahedronGeometry, Euler, Frustum, Group, InstancedMesh,
  Matrix4, MeshStandardMaterial, Quaternion, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector3,
} from 'three';
import type { PhysicsWorld } from '../../physics/world';
import placements from '../madeira-street-details.json';

import promenadeWalls from '../promenade-walls.json';

type Part = 'block' | 'rock' | 'post' | 'basin' | 'seaWall' | 'coping';

/** Keep nearby street props in the same draw while letting the frustum reject a whole district. */
export function cullStreetDetails(mesh: InstancedMesh, matrices: readonly Matrix4[], colour: (index: number) => Color) {
  const cells = new Map<string, number[]>();
  matrices.forEach((matrix, index) => {
    const key = `${Math.floor(matrix.elements[12] / 512)},${Math.floor(matrix.elements[14] / 512)}`;
    const indices = cells.get(key);
    if (indices) indices.push(index);
    else cells.set(key, [index]);
  });
  mesh.geometry.computeBoundingBox();
  const partBox = mesh.geometry.boundingBox!;
  const box = new Box3();
  let offset = 0;
  const districts = Array.from(cells.values(), indices => {
    const bounds = new Box3();
    const start = offset;
    for (const index of indices) {
      const matrix = matrices[index];
      bounds.union(box.copy(partBox).applyMatrix4(matrix));
      mesh.setMatrixAt(offset, matrix);
      mesh.setColorAt(offset++, colour(index));
    }
    return { bounds, start, end: offset, visible: true };
  });
  const transforms = mesh.instanceMatrix.array.slice();
  const colours = mesh.instanceColor!.array.slice();
  mesh.frustumCulled = false;
  return (frustum: Frustum) => {
    let changed = false;
    for (const district of districts) {
      const visible = frustum.intersectsBox(district.bounds);
      if (visible !== district.visible) changed = true;
      district.visible = visible;
    }
    if (!changed) return;
    let count = 0;
    for (const { start, end, visible } of districts) {
      if (!visible) continue;
      mesh.instanceMatrix.array.set(transforms.subarray(start * 16, end * 16), count * 16);
      mesh.instanceColor!.array.set(colours.subarray(start * 3, end * 3), count * 3);
      count += end - start;
    }
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
  };
}

/** Repeated basalt details on surveyed clear margins beside paths in the Funchal bake. */
export async function createMadeiraDetails(base: string, ground: (x:number,z:number)=>number,
  physics: PhysicsWorld) {
  const map = await new TextureLoader().loadAsync(base + 'models/world/basalt-masonry.jpg');
  map.wrapS = map.wrapT = RepeatWrapping;
  map.colorSpace = SRGBColorSpace;
  const masonry = new MeshStandardMaterial({map,roughness:.96});
  const basalt = new MeshStandardMaterial({color:0x454348,roughness:.93,flatShading:true});
  const water = new MeshStandardMaterial({color:0x526663,roughness:.33});
  const geometry = {seaWall:new BoxGeometry(),coping:new BoxGeometry(),block:new BoxGeometry(),rock:new DodecahedronGeometry(.62,0),
    post:new CylinderGeometry(.36,.48,1,8),basin:new BoxGeometry()};
  const groups: Record<Part,Matrix4[]> = {block:[],rock:[],post:[],basin:[],seaWall:[],coping:[]};
  const release: (()=>void)[]=[];
  for(const [kind,xx,zz,aa] of placements) {
    const x=Number(xx),z=Number(zz),angle=Number(aa),c=Math.cos(angle),s=Math.sin(angle);
    const rotation=new Quaternion().setFromEuler(new Euler(0,-angle,0));
    const level=ground(x,z);
    function piece(type:Part,u:number,v:number,w:number,h:number,d:number,bottom?:number) {
      const px=x+c*u-s*v,pz=z+s*u+c*v,y=(bottom??ground(px,pz)-.12)+h/2;
      groups[type].push(new Matrix4().compose(new Vector3(px,y,pz),rotation,new Vector3(w,h,d)));
      if(type==='basin')return;
      const desc=type==='post'?physics.rapier.ColliderDesc.cylinder(h/2,.42*w):
        physics.rapier.ColliderDesc.cuboid(w*(type==='rock'?.39:.5),h*(type==='rock'?.44:.5),d*(type==='rock'?.39:.5));
      release.push(physics.addWalkable(desc.setTranslation(px,y,pz).setRotation(rotation)));
    }
    if(kind==='steps'){
      for(let i=0;i<6;i++){
        const u=(i-2.5)*.46, y=ground(x+c*u,z+s*u);
        piece('block',u,0,.46,.51,1.6,y-.38);
      }
    }else if(kind==='wall'){
      for(let i=-1;i<=1;i++)piece('block',i*1.54,0,1.54,.83,.55);
    }else if(kind==='trough'){
      piece('block',0,0,2.18,.52,1.03,level-.16);
      for(const side of [-1,1]){
        piece('block',0,side*.45,2.18,.34,.14,level+.35);
        piece('block',side*1.02,0,.14,.34,.78,level+.35);
      }
      piece('basin',0,0,1.89,.03,.73,level+.46);
    }else if(kind==='bollards'){
      for(const u of [-1.4,0,1.4])piece('post',u,0,.75,.86,.75);
    }else{
      piece('rock',-.8,0,2.3,1.04,1.4);piece('rock',1,.3,1.58,.71,1.18);
      piece('rock',.2,-.7,.98,.57,.77);
    }
  }
  // Each surveyed run ends before the next crossing, beach stair or pier entrance.
  for (const [ax, az, bx, bz] of promenadeWalls) {
    const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
    const bays = Math.ceil(length / 2.5), width = length / bays;
    const rotation = new Quaternion().setFromEuler(new Euler(0, -Math.atan2(dz, dx), 0));
    for (let i = 0; i < bays; i++) {
      const t = (i + 0.5) / bays, x = ax + dx * t, z = az + dz * t;
      const endA = ground(ax + dx * i / bays, az + dz * i / bays);
      const endB = ground(ax + dx * (i + 1) / bays, az + dz * (i + 1) / bays);
      const top = Math.max(endA, endB) + 0.77, base = Math.min(endA, endB) - 0.3;
      groups.seaWall.push(new Matrix4().compose(new Vector3(x, (top + base) / 2, z),
        rotation, new Vector3(width, top - base, 0.42)));
      groups.coping.push(new Matrix4().compose(new Vector3(x, top + 0.055, z),
        rotation, new Vector3(width - 0.012, 0.11, 0.50)));
      const collider = physics.rapier.ColliderDesc.cuboid(width / 2, (top + 0.11 - base) / 2, 0.25);
      release.push(physics.addWalkable(collider.setTranslation(x, (top + 0.11 + base) / 2, z)
        .setRotation(rotation)));
    }
  }
  const root=new Group();
  root.name='madeira-street-details';
  const cull: Array<(frustum: Frustum) => void> = [];
  for(const type of Object.keys(groups) as Part[]){
    const instances = groups[type];
    const material = type === 'block' || type === 'seaWall' ? masonry : type === 'basin' ? water : basalt;
    if (!instances.length) continue;
    const mesh = new InstancedMesh(geometry[type], material, instances.length);
    cull.push(cullStreetDetails(mesh, instances, index =>
      new Color().setScalar((type === 'seaWall' ? .52 : .83) + .16 * ((index * 17) % 13) / 12)));
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  const frustum = new Frustum();
  const projection = new Matrix4();
  return {root, update(camera: Camera) {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const update of cull) update(frustum);
  }, dispose(){
    for(const remove of release)remove();
    for(const g of Object.values(geometry))g.dispose();
    for(const mesh of root.children)(mesh as InstancedMesh).dispose();
    masonry.dispose(); basalt.dispose(); water.dispose(); map.dispose(); root.removeFromParent();
  }};
}
