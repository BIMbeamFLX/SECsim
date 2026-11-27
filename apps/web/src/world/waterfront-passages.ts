import type { Vec2 } from './format';

/** Mapped harbour arcade and São Tiago passages. The southwest spur opens onto the beach walk. */
export const waterfrontPassages = [
  { road: 'w1475010060', buildings: ['w746954604','w165551867'], path: [[-52.8,1756.05],[-1.7,1751.12]] },
  { road: 'w1571749622', buildings: [], path: [[1498.55,1099.48],[1499.9,1100.25]] },
  { road: 'w1571749624', buildings: ['w1571749618'], path: [[1518.83,1127.5],[1518.33,1139.49],
    [1519.66,1141.31],[1515.8,1142.3],[1511.5,1148.6]] },
] satisfies { road: string; buildings: string[]; path: Vec2[] }[];

/** Split a facade segment at each end of an opening, retaining the lintel above it. */
export function passageWall(id: string | number, a: Vec2, b: Vec2, ground: (x:number,z:number)=>number) {
  const passage = waterfrontPassages.find(p => p.buildings.some(v => v === id));
  if (!passage) return null;
  const dx = b[0]-a[0], dz=b[1]-a[1];
  for (let i=1;i<passage.path.length;i++) {
    const [sx,sz]=passage.path[i-1], [ex,ez]=passage.path[i];
    const length=Math.hypot(ex-sx,ez-sz), ux=(ex-sx)/length, uz=(ez-sz)/length;
    const from=(a[0]-sx)*uz-(a[1]-sz)*ux, change=dx*uz-dz*ux;
    if (Math.abs(change)<0.001) continue;
    const t=-from/change;
    const along=(a[0]+dx*t-sx)*ux+(a[1]+dz*t-sz)*uz;
    if (along < -0.3 || along > length+0.3) continue;
    const lo=Math.max(0,t-1.85/Math.abs(change)), hi=Math.min(1,t+1.85/Math.abs(change));
    if (hi<=lo) continue;
    const left:Vec2=[a[0]+dx*lo,a[1]+dz*lo], right:Vec2=[a[0]+dx*hi,a[1]+dz*hi];
    return {left,right,lintel:Math.max(ground(...left),ground(...right))+3.3};
  }
  return null;
}
