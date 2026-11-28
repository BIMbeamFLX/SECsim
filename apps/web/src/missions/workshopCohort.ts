import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  SRGBColorSpace, TextureLoader, type Object3D,
} from 'three';
import { sixHundredPortrait } from '../npc/participantPortraits';
import { mountRosterFigure, type RosterId } from '../npc/rosterFigures';

const VISITORS: readonly [RosterId, string, number, number, number][] = [
  ['farmer', 'Farmer', 151.0, 734.0, 1.7], ['handpacker', 'handpacker', 159.8, 740.7, 1.72],
  ['honeybadger', 'Honeybadger', 161.5, 734.8, 1.61], ['saltmonster', 'Salt Monster', 150.3, 739.8, 1.95],
];

const cutouts = import.meta.glob<string>('./workshopArt/*.webp', {
  eager: true, import: 'default', query: '?url&no-inline',
});

// Aspect ratios are those of the trimmed, transparent full-body originals.
const SEATS = [
  { x: 152.8, table: 734.6, side: -1, print: 'bam', cardOffset: -.60, width: 353, height: 644, stature: 1.70 },
  { x: 155.5, table: 734.6, side: -1, print: 'darren', cardOffset: .68, width: 384, height: 644, stature: 1.87 },
  { x: 158.3, table: 734.6, side: -1, print: 'sat', cardOffset: -.57, width: 407, height: 644, stature: 1.56 },
  { x: 152.8, table: 738.6, side: -1, print: 'madmunky', cardOffset: -.62, width: 439, height: 644, stature: 1.73 },
  { x: 157.1, table: 738.6, side: 1, print: 'blackcoffee', cardOffset: -.63, width: 480, height: 604, stature: 1.81 },
  { x: 159.3, table: 738.6, side: 1, print: 'snick', cardOffset: -.66, width: 342, height: 644, stature: 1.61 },
] as const;

function seatFigure(root: Group, seat: typeof SEATS[number], floor: number) {
  const halfWidth = .5 * seat.stature * seat.width / seat.height;
  // Fold the original drawing at the hip and knees. The bench top is at 47 cm;
  // the shins sit ahead of its front edge and the shoes rest on the courtyard.
  const rows = [
    [1, .52 + .53 * seat.stature, -.025], [.47,.52,0], [.42,.485,.045],
    [.27,.476,.29], [.23,.432,.345], [.055,.10,.365], [0,.008,.43],
  ];
  const positions: number[] = [], uvs: number[] = [], colors: number[] = [], indices: number[] = [];
  const foldLight = [1, .98, .90, .84, .73, .79, .74];
  for (const [i,[v,y,forward]] of rows.entries()) {
    const z = -seat.side * forward;
    positions.push(-halfWidth,y,z, halfWidth,y,z);
    uvs.push(0,v,1,v);
    for (let c = 0; c < 6; c++) colors.push(foldLight[i]);
    if (i) {
      const a = 2*i-2;
      indices.push(a,a+2,a+1, a+1,a+2,a+3);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uvs,2));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new MeshLambertMaterial({
    side: DoubleSide, alphaTest: .36, color: 0xfff9f1, vertexColors: true,
  });
  // Pivot each horizontal strip toward the viewer. The hips, knees and feet keep
  // their world anchors when the player walks around to the other side of the table.
  material.onBeforeCompile = shader => {
    // The artwork already contains its own modeled light. Let the courtyard light
    // tint the ink, with enough fill to keep the dark detail readable in shade.
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight = diffuseColor.rgb * .27 + .73 * min(outgoingLight, 1.3 * diffuseColor.rgb);
      #include <opaque_fragment>
    `);
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', `
      #include <beginnormal_vertex>
      objectNormal = vec3(0., 1., 0.);
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec2 horizontalRight = normalize(vec2(viewMatrix[0][0], viewMatrix[2][0]));
      transformed.xz = vec2(0., position.z) + horizontalRight * position.x;
    `);
  };
  const figure = new Mesh(geometry,material);
  figure.receiveShadow = true;
  figure.position.set(seat.x,floor,seat.table + .85*seat.side);
  root.add(figure);
  if (typeof document !== 'undefined') {
    figure.visible = false;
    const url = cutouts['./workshopArt/' + seat.print + '.webp'];
    material.map = new TextureLoader().load(url, () => { figure.visible = true; });
    material.map.colorSpace = SRGBColorSpace;
  }
  return () => {
    figure.removeFromParent();
    material.map?.dispose();
    material.dispose();
    geometry.dispose();
  };
}

// The folded legs rest ahead of the narrow bench. Both contact patches fade
// out before the board edge, and share one transparent draw for the full group.
function benchShadows(root: Group, ground: (x: number, z: number) => number) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  function patch(x: number,y: number,z: number,rx: number,rz: number) {
    const start = positions.length / 3, segments = 20;
    positions.push(x,y,z);
    colors.push(.10,.075,.055,.41);
    for (let i = 0; i < segments; i++) {
      const a = i*2*Math.PI/segments;
      positions.push(x+rx*Math.cos(a), y, z+rz*Math.sin(a));
      colors.push(.10,.075,.055,0);
      indices.push(start,start+1+(i+1)%segments,start+1+i);
    }
  }
  for (const seat of SEATS) {
    const y = Math.max(ground(152,seat.table),ground(160,seat.table));
    const z = seat.table + seat.side*.85;
    patch(seat.x,y+.473,z,.35,.152);
    for (const x of [-.108,.108])
      patch(seat.x+x,y+.007,z-seat.side*.39,.17,.14);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,4));
  geometry.setIndex(indices);
  const material = new MeshBasicMaterial({vertexColors:true, transparent:true, depthWrite:false});
  const mesh = new Mesh(geometry,material);
  mesh.name = 'Bench contact shadows';
  root.add(mesh);
  return () => { mesh.removeFromParent(); geometry.dispose(); material.dispose(); };
}

// One folded print at each place. Both sides reproduce the art upright, including
// from across the table. There are no participant names or handles on the cards.
function mountArtCards(root: Group, ground: (x: number, z: number) => number) {
  const geometry = new BufferGeometry();
  const points: number[] = [], uvs: number[] = [];
  for (const face of [-1, 1]) {
    const x = .095 * face, foot = .045 * face;
    points.push(-x,0,foot, x,0,foot, x,.18,0, -x,0,foot, x,.18,0, -x,.18,0);
    uvs.push(0,0, 1,0, 1,1, 0,0, 1,1, 0,1);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(points,3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs,2));
  const cards = new Group();
  cards.name = 'Tabletop art prints';
  const materials = SEATS.map(seat => {
    const url = sixHundredPortrait(seat.print);
    const texture = typeof document !== 'undefined' && url ? new TextureLoader().load(url) : null;
    if (texture) texture.colorSpace = SRGBColorSpace;
    const material = new MeshBasicMaterial({ map: texture, color: 0xfff4df, toneMapped: false });
    const card = new Mesh(geometry,material);
    card.position.set(seat.x+seat.cardOffset, Math.max(ground(152,seat.table),ground(160,seat.table))+.781,
      seat.table + .25 * seat.side);
    cards.add(card);
    return material;
  });
  root.add(cards);
  return () => {
    cards.removeFromParent();
    for (const m of materials) { m.map?.dispose(); m.dispose(); }
    geometry.dispose();
  };
}

/** Four visitors and six seated nyms join the ten regulars and the player for team choice. */
export function mountWorkshopCohort(world: Object3D, ground: (x: number, z: number) => number) {
  const group = new Group();
  group.name = 'Wednesday workshop visitors';
  world.add(group);
  const release = VISITORS.map(([id, displayName, x, z, heightM]) => mountRosterFigure(group, {
    id, displayName, x, y: ground(x, z), z, heightM, maxWidthM: 1.1,
    yaw: Math.atan2(156 - x, 736.5 - z),
  }));
  const seated = new Group();
  seated.name = 'Six seated nyms';
  group.add(seated);
  for (const seat of SEATS) {
    const floor = Math.max(ground(152,seat.table),ground(160,seat.table));
    release.push(seatFigure(seated,seat,floor));
  }
  release.push(mountArtCards(seated,ground), benchShadows(seated,ground));
  return () => {
    group.removeFromParent();
    for (const stop of release) stop();
  };
}
