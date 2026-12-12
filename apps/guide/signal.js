'use strict';
// Original low-poly portrait. Each row is a half-ring from the nose to the nape.
// Rotate the mesh before sorting its facets, so the far ear passes behind the skull.
const get = id => document.getElementById(id);
const rabbit = get('rabbit');
const canvas = get('signal');
const ctx = canvas.getContext('2d');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let paused = motion.matches, feed = false, claimed = false;
let seconds = 21, time = 0, last = 0, frame = 0, look = 0, turn = 0, jump = -5;

function portrait() {
  const c = ctx, tau = Math.PI*2;
  const d = Math.min(devicePixelRatio || 1, 2);
  const scale = Math.min(3, Math.max(1, d * rabbit.clientHeight / 340));
  const width = Math.round(480*scale), height = Math.round(340*scale);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  c.setTransform(width/480,0,0,height/340,0,0);
  c.clearRect(0,0,480,340);

  const beat = time-jump;
  const lift = beat < .66 ? 38*Math.sin(beat/.66*Math.PI) : 0;
  const yaw = -.67+.16*Math.sin(time*.71)+turn*.48+lift*.01;
  const sine = Math.sin(yaw), cosine = Math.cos(yaw);
  const tilt = .14+.04*Math.sin(time), bounce = 3*Math.cos(time*1.8)-lift;
  const project = ([x,y,z]) => {
    const X = x*cosine + z*sine, Z = z*cosine - x*sine;
    return [248+X, 222+y+bounce+Z*tilt, Z-y*tilt];
  };

  c.save();
  c.translate(240,183);
  c.lineWidth = 1;
  for (let i=0;i<120;i++) {
    c.rotate(tau/120);
    c.strokeStyle = i%5 ? '#597449' : '#c2ff53';
    c.beginPath(); c.moveTo(0,143); c.lineTo(0,i%5?146:151); c.stroke();
  }
  c.rotate(-Math.PI/2);
  c.beginPath(); c.arc(0,0,135,0,tau);
  c.strokeStyle='#bdff563d'; c.stroke();
  c.beginPath(); c.arc(0,0,135,0,tau*(claimed?1:Math.max(.001,seconds/21)));
  c.strokeStyle=claimed?'#bdff47':'#ff692d'; c.lineWidth=3; c.stroke();
  c.restore();

  const polys=[];
  const facet=(points,ink,line='#17281b9e',stroke=.65)=>{
    const vertices=points.map(project);
    polys.push([vertices.reduce((sum,p)=>sum+p[2],0)/points.length,vertices,ink,line,stroke]);
  };
  const ice=['#fcfff2','#dfe4d4','#9aa89c','#697c70','#38453e','#192b25','#0b1713'];
  const lime=['#cdff51','#8ec239','#447222','#29431f','#10200e'];
  const face = [[0,-75,9],[40,-68,18],[74,-24,29],[73,22,16],
    [46,58,31],[0,75,35],[0,48,86],[31,36,74],[0,26,96],[41,13,60],
    [0,-10,70],[36,-25,52],[0,-51,55],[59,-19,-31],[54,41,-29],[0,54,-57],
    [0,-47,-50],[54,7,54],[58,-8,49],[31,1,65],[47,-12,60],[0,61,62]];
  const faces=[[0,1,12,1],[1,2,11,2],[1,11,12,0],[11,10,12,1],[10,11,19,0],
    [11,20,19,2],[11,18,20,4],[11,2,18,3],[2,3,18,4],[18,3,17,2],
    [17,3,7,3],[17,7,9,1],[17,9,19,3],[19,9,10,1],[10,9,8,0],[9,7,8,2],
    [7,6,8,1],[6,7,21,3],[21,7,4,2],[4,7,3,4],[4,5,21,5],
    [2,1,13,3],[2,13,3,5],[13,14,3,4],[3,14,4,6],[4,14,5,5],[5,14,15,6],
    [16,1,0,4],[16,13,1,2],[13,16,14,5],[14,16,15,4]];
  for (const side of [-1,1]) {
    const p=(x,y,z)=>[side*x,y,z];
    const v=face.map(pt=>p(...pt));
    for(const [a,b,k,l] of faces) facet([v[a],v[b],v[k]],ice[l]);
    // Inner ears twist independently around their roots.
    const flick = Math.pow(Math.max(0, Math.cos(time*1.9+side)),12)*.24;
    const ear=(x,y,z)=>p(32+x+y*(.26+flick+side*.08), -41-y, -y*.33+z);
    const e=[[0,-5,0],[-20,75,1],[-14,128,-1],[2,160,-4],[20,141,-3],[29,88,0],
      [21,35,1],[-8,78,11],[3,134,8],[14,94,11],[11,43,11],[2,20,12]].map(t=>ear(...t));
    for(const [a,b,k,l] of [[0,1,11,3],[1,7,11,1],[1,2,7,0],[2,8,7,1],[2,3,8,0],
      [3,4,8,1],[4,5,8,3],[5,9,8,2],[5,6,9,1],[6,10,9,2],[6,0,10,4],[0,11,10,4]])
      facet([e[a],e[b],e[k]],ice[l]);
    facet([ear(-18,0,0),e[1],e[11]],ice[2]);
    facet([ear(-18,0,0),e[11],ear(18,0,0)],ice[3]);
    facet([ear(18,0,0),e[11],e[6]],ice[2]);
    facet([e[7],e[8],e[9]],lime[1]);
    facet([e[7],e[9],e[10],e[11]],lime[3]);
    facet([e[7],e[8],e[3]],ice[1]);
    // Eye socket and orange visor.
    facet([v[19],v[20],v[18],v[17]],'#06100d','#1e3223',2);
    if (Math.sin(time*2.3)<.985) {
      facet([p(39,0,65),p(49,-8,61),p(55,-7,56),p(50,1,61)],'#ff631f','#ff924a');
      facet([p(43,-1,66),p(50,-6,63),p(49,-2,64)],'#ffedbd','#ffedbd');
    }
    facet([p(0,35,98),p(10,28,95),p(0,26,99)],'#21302a');
  }
  polys.sort((a,b)=>a[0]-b[0]);
  for(const [,points,ink,line,stroke] of polys) {
    c.beginPath();
    for(const [x,y] of points)c.lineTo(x,y);
    c.closePath();c.fillStyle=ink;c.fill();c.strokeStyle=line;c.lineWidth=stroke;c.stroke();
  }
  // A tiny burst of escaped seconds after the player breaks the bank's hold.
  if (beat<1.1) for(let i=0;i<21;i++){
    const a=tau*i/21, r=90+beat*(80+i%5*19);
    c.fillStyle=i%3?'#cbff5f':'#ff6b2c';
    c.fillRect(240+Math.cos(a)*r,182+Math.sin(a)*r,6,2);
  }
}

function tick(now) {
  frame=0;
  if(paused || feed || document.hidden || !rabbit.clientWidth) {last=0;return;}
  if(last && now-last<32){frame=requestAnimationFrame(tick);return;}
  if(last)time+=(now-last)/1000;
  last=now;turn+=(look-turn)*.11;
  const next=Math.max(0,Math.ceil(21-time));
  if(next!==seconds && !claimed) {
    seconds=next;
    get('timer').textContent='00:'+String(next).padStart(2,'0');
    if(!next) get('transmission').textContent='BANK +21s  /  Claim them back';
  }
  portrait();
  frame=requestAnimationFrame(tick);
}
function refresh() {
  cancelAnimationFrame(frame);last=0;
  document.body.classList.toggle('paused',paused);
  get('motion').textContent=paused?'Motion off':'Motion on';
  get('motion').setAttribute('aria-pressed',String(!paused));
  if (!feed) {portrait();frame=requestAnimationFrame(tick);}
}
function setFeed(open) {
  feed=open;rabbit.hidden=open;get('view').hidden=!open;
  get('feed').textContent=open?'← Rabbit':'Game feed ↗';
  get('location').hidden=!open;
  refresh();
}
function resetSignal() {
  time=0;seconds=21;claimed=false;jump=-5;look=turn=0;
  get('timer').textContent='00:21';
  get('transmission').textContent='384  /  Time-Savings Bank';
  get('chase').textContent='Follow the rabbit ↗';
  rabbit.setAttribute('aria-label','Follow the white rabbit and reclaim 21 seconds');
  refresh();
}
rabbit.onpointermove=e=>{
  const bounds=rabbit.getBoundingClientRect();
  look=(e.clientX-bounds.left)/bounds.width*2-1;
};
rabbit.onpointerleave=()=>look=0;
rabbit.onclick=()=>{
  if (claimed) {resetSignal();return;}
  claimed=true;jump=paused?-5:time;
  get('timer').textContent='+21s';
  get('transmission').textContent='DECLINED  /  Your time is yours';
  get('chase').textContent='Replay ↺';
  rabbit.setAttribute('aria-label','Reset the 21-second clock');
  refresh();
};
get('feed').onclick=()=>setFeed(!feed);
get('motion').onclick=()=>{paused=!paused;refresh();};
motion.onchange=()=>{paused=motion.matches;refresh();};
document.addEventListener('visibilitychange',refresh);
window.addEventListener('resize',refresh);
