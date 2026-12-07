import {
  BackSide,
  Color,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';

/** Low-frequency swells and a broken reflection, one draw independent of the route length. */
export function ocean(world: Group, height: number) {
  const material = new ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      horizon: { value: new Color(0x899ba7) },
      deep: { value: new Color(0x244e65) },
    },
    vertexShader: `
      varying vec3 surface;
      void main() {
        vec4 v = modelMatrix * vec4(position, 1.0);
        surface = v.xyz;
        gl_Position = projectionMatrix * viewMatrix * v;
      }`,
    fragmentShader: `
      uniform float time;
      uniform vec3 horizon, deep;
      varying vec3 surface;
      void main() {
        vec2 p = surface.xz;
        float d = distance(cameraPosition, surface);
        float swell = sin(dot(p, vec2(.27,.45)) + time * .68)
          + .6 * sin(dot(p, vec2(-.71,.36)) - time * .43);
        vec3 eye = normalize(cameraPosition - surface);
        float grazing = pow(1.0 - abs(eye.y), 4.0);
        vec3 water = mix(deep, horizon, .18 + .22 * grazing);
        water += swell * .016 * exp(-d*.009);
        float thin = .5 + .5 * sin(2.4*p.y + .57*p.x + swell*2.1 + time*.6);
        float crest = smoothstep(.88, .99, thin) * smoothstep(.22,1.35,swell);
        water += vec3(.13,.17,.17)*crest*exp(-d*.018);
        gl_FragColor = vec4(mix(water,horizon, smoothstep(350.,2400.,d)*.72),1.);
        #include <colorspace_fragment>
      }`,
  });
  const water = new Mesh(new PlaneGeometry(4500, 4500), material);
  water.name = 'surface-water';
  water.position.set(0, height, -430);
  water.rotation.x = -Math.PI / 2;
  world.add(water);
}

/** A continuous sky over the off-map horizon; the moon disk is purely scenic. */
export function skyDome(world: Group, color: number, night: boolean, alpine = false) {
  const horizon = new Color(color);
  const zenith = horizon.clone().multiplyScalar(night ? 0.24 : 0.61);
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      horizon: { value: horizon },
      zenith: { value: zenith },
      moon: { value: night && !alpine ? 1 : 0 },
      galactic: { value: night && alpine ? 1 : 0 },
      orb: { value: new Vector3(-0.48, 0.28, -1).normalize() },
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction=position;
        gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 direction;
      uniform vec3 horizon,zenith,orb;
      uniform float moon, galactic;
      float hashCell(vec2 cell){
        vec3 a=fract(cell.xyx*vec3(.1031,.1030,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        vec4 h=vec4(hashCell(i),hashCell(i+vec2(1,0)),hashCell(i+vec2(0,1)),hashCell(i+1.));
        return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
      }
      void main() {
        vec3 ray=normalize(direction);
        vec3 sky=mix(horizon,zenith,smoothstep(-.035,.68,ray.y));
        if(galactic>.5) {
          // An uneven dust lane with a broad low-southern bulge and a dark central rift.
          vec2 plane=vec2(dot(ray,vec3(.91,.11,.40)),dot(ray,vec3(-.14,.97,.20)));
          float haze=noise(plane*11.)*.52+noise(plane*28.+4.)*.32+noise(plane*73.)*.16;
          float d=dot(ray,normalize(vec3(-.30,.89,.28)))+.03;
          float lane=exp(-17.*abs(d+.035*(haze-.5)));
          float core=.26+.74*pow(max(0.,dot(ray,normalize(vec3(.16,.26,-.95)))),4.);
          sky+=vec3(.047,.042,.055)*core*lane*smoothstep(.24,.75,haze);
          sky*=1.-.20*lane*smoothstep(.51,.75,noise(plane*21.));
        }
        float d=distance(ray,orb);
        sky+=moon*(vec3(.24,.27,.30)*exp(-32.*d) +
          vec3(.56,.59,.57)*(1.-smoothstep(.015,.017,d)));
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new Mesh(new SphereGeometry(1900, 24, 12), material);
  dome.name = 'field-sky';
  dome.renderOrder = -100;
  world.add(dome);
}
/** A wind-streaked cloud bank in the valleys, drawn below the navigable ridge. */
export function cloudBank(world: Group, height: number, strength: number) {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { strength: { value: strength } },
    vertexShader: `
      varying vec3 positionWorld;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        positionWorld=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader: `
      varying vec3 positionWorld;
      uniform float strength;
      float h(vec2 v){vec3 p=fract(vec3(v.xyx)*vec3(.1031,.113,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}
      float n(vec2 v){
        vec2 c=floor(v),f=fract(v);f=f*f*(3.-2.*f);
        return mix(mix(h(c),h(c+vec2(1,0)),f.x),mix(h(c+vec2(0,1)),h(c+1.),f.x),f.y);
      }
      void main(){
        vec2 p=positionWorld.xz*vec2(.0027,.0041);
        float density=.51*n(p)+.28*n(p*2.07+6.)+.14*n(p*4.21)+.07*n(p*8.62);
        float d=distance(cameraPosition,positionWorld);
        vec3 color=mix(vec3(.068,.086,.12),vec3(.21,.23,.28),smoothstep(.26,.81,density));
        float alpha=smoothstep(.3,.63,density)*strength*(1.-smoothstep(2100.,3500.,d));
        gl_FragColor=vec4(color,alpha);
        #include <colorspace_fragment>
      }`,
  });
  const clouds = new Mesh(new PlaneGeometry(6500, 6500), material);
  clouds.name = 'valley-clouds';
  clouds.rotation.x = -Math.PI / 2;
  clouds.position.y = height;
  world.add(clouds);
}
