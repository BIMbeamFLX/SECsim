import {
  BoxGeometry, Color, CylinderGeometry, DodecahedronGeometry, Euler, Group, InstancedMesh,
  Matrix4, MeshStandardMaterial, Quaternion, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector3,
} from 'three';
import type { PhysicsWorld } from '../../physics/world';
import placements from '../madeira-street-details.json';

type Part = 'block' | 'rock' | 'post' | 'basin';

/** Repeated basalt details on surveyed clear margins beside paths in the Funchal bake. */
export async function createMadeiraDetails(base: string, ground: (x:number,z:number)=>number,
  physics: PhysicsWorld) {
  const map = await new TextureLoader().loadAsync(base + 'models/world/basalt-masonry.jpg');
  map.wrapS = map.wrapT = RepeatWrapping;
  map.colorSpace = SRGBColorSpace;
  const masonry = new MeshStandardMaterial({map,roughness:.96});
  const basalt = new MeshStandardMaterial({color:0x454348,roughness:.93,flatShading:true});
  const water = new MeshStandardMaterial({color:0x526663,roughness:.33});
  const geometry = {block:new BoxGeometry(),rock:new DodecahedronGeometry(.62,0),
    post:new CylinderGeometry(.36,.48,1,8),basin:new BoxGeometry()};
  const groups: Record<Part,Matrix4[]> = {block:[],rock:[],post:[],basin:[]};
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
  const root=new Group();
  root.name='madeira-street-details';
  for(const type of Object.keys(groups) as Part[]){
    const mesh=new InstancedMesh(geometry[type],type==='block'?masonry:type==='basin'?water:basalt,groups[type].length);
    groups[type].forEach((matrix,i)=>{mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,new Color().setScalar(.83+.16*((i*17)%13)/12));});
    mesh.receiveShadow=true;root.add(mesh);
  }
  return {root,dispose(){
    for(const remove of release)remove();
    for(const g of Object.values(geometry))g.dispose();
    for(const mesh of root.children)(mesh as InstancedMesh).dispose();
    masonry.dispose(); basalt.dispose(); water.dispose(); map.dispose(); root.removeFromParent();
  }};
}
