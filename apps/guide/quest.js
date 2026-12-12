'use strict';
const roles = [
  {
    name: 'Vibe coder', hook: 'Give a clanker its first honest job.', path: 'M4 5h16v13H4z M8 9l3 3-3 3 M13 15h3 M12 5V2',
    title: 'The missing turn', scene: 'Find the next stop after the market delivery. A stranger should know where to walk without asking you.',
    owner: 'apps/web/src/objectives/week1/', check: 'objectives',
    goal: 'Trace the market handoff to the live objective. Improve one confusing fictional hint, only if the current text really leaves the destination unclear.',
    replay: 'Hide the map. Have somebody else follow the hint. Reload before the handoff and try the other reply.',
  }, {
    name: 'World builder', hook: 'Keep both wheels on the ground.', path: 'M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3z M9 3v15 M15 6v15',
    title: 'Mind the gap', scene: 'Ride a bridge in both directions. A clean road can still hide a collision seam. Find a real one before touching the mesh.',
    owner: 'apps/web/src/world/', check: 'heightfield',
    goal: 'Follow the road mesh and collision height across one bridge. Find the first sample where they disagree. If reproducible, add a failing regression test and fix just that seam.',
    replay: 'Cross slowly, stop on the join, then ride back at speed. Compare low and high detail at the same camera angle.',
  }, {
    name: 'Story writer', hook: 'Make one sentence earn its screen time.', path: 'M3 4h18v13H11l-5 4v-4H3z M7 9h10 M7 12h6',
    title: 'One mug too many', scene: 'The flatmates already have an agent to help with dinner. Give a fictional character a reason to unplug it.',
    owner: 'apps/web/src/flat/home.data.ts', check: 'flat',
    goal: 'Find one existing housewarming line from a fictional flatmate. Offer two shorter replacements that use a prop visible in the room. Keep the line that makes the next player action clearer.',
    replay: 'Read it aloud before the next line lands. Skip the scene, then enter it again. Check that the joke still works on a narrow screen.',
  }, {
    name: 'Mechanic', hook: 'Follow one bug from the quay to the ship.', path: 'M21 5a6 6 0 0 1-8 7L6 20a2 2 0 0 1-3-3l8-8a6 6 0 0 1 8-7l-4 4 3 3z',
    title: 'Walk the plank', scene: 'A gangway has two ends. Trace the trip from the quay to the stern and back. Which surface holds the player on the way off?',
    owner: 'apps/web/src/world/layers/harbour/boarding.ts', check: 'ship-boarding',
    goal: 'Read the boarding test and the gangway code. Identify one uncovered return path and test that the player can reach the quay. Only change behaviour if the test exposes a real bug.',
    replay: 'Walk out and back. Pause halfway, rotate the camera, then try the return trip from the other edge.',
  },
];
const $ = id => document.getElementById(id);
const pages = ['intro', 'crew', 'pad', 'start', 'pack', 'quest', 'test', 'ship'];
const marina = [$('view').src, 'Funchal · Marina'];
const flat = ['@@housewarming@@', 'The flat · Arrival'];
const lido = ['@@lido@@', 'Lido · Seafront'];
const pictures = [marina,flat,lido,marina,flat,lido,marina,['@@table@@','The annex · Friday']];
const key = 'secsim.guide.v1';
let saved;
try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
let role = Number.isInteger(saved?.role) && roles[saved.role] ? saved.role : 0;
let checks = Array.isArray(saved?.checks) ? saved.checks.filter(x => [0,1,2,3].includes(x)) : [];
let current;
function save() {
  try { localStorage.setItem(key, JSON.stringify({role,checks})); } catch {}
}
function page(i) {
  if (pages[i]) location.hash = pages[i];
}
function copyBox(text, label) {
  return '<textarea id="copy" aria-label="'+label+'" rows="9" readonly>'+text+
    '</textarea><button type="button" class="action" id="copyBtn">'+label+'</button><span class="live" role="status"></span>';
}
function render() {
  current = Math.max(0, pages.indexOf(location.hash.slice(1)));
  const i = current - 3;
  const r = roles[role];
  document.body.dataset.chapter = pages[current];
  document.querySelectorAll('nav a').forEach((a,n) => {
    if(current===n) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
  });
  $('back').disabled = !current;
  $('next').textContent = ['Meet the cast →','Controls →','Pick a class →','Open kit →',
    'Get quest →','Test it →','Pack PR →','Play again ↺'][current];
  $('pageNo').textContent = 'Page 0'+(current+1)+' / 0'+pages.length;
  $('player').textContent = i < 0 ? ['The story','Who’s who','How to play'][current] : r.name+' · '+checks.length+'/4';
  $('view').src = pictures[current][0];
  $('view').alt = 'Game still · '+pictures[current][1];
  $('location').textContent = pictures[current][1];
  setFeed(current !== 0 && current !== 3);
  const story=$('story');
  if (!document.body.classList.contains('paused')) {
    story.animate([{opacity:0.45,transform:'translateY(5px)'},{opacity:1,transform:'none'}],
      {duration:230,easing:'ease-out'});
  }
  if (i<0) showManual(story, current);
  else if(i===0) {
    story.innerHTML='<h2>Choose your class<span>.</span></h2><p>One evening. A borrowed scooter. An agent who swears it works on its machine. What will you fix first?</p>'+
      roles.map((job,n)=>'<button class="role" aria-pressed="'+(role===n)+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+job.path+'"/></svg><span><strong>'+job.name+'</strong><small>'+job.hook+'</small></span><em>'+(role===n?'✓':'›')+'</em></button>').join('');
    story.querySelectorAll('.role').forEach((b,n)=>b.onclick=()=>{
      if(role!==n){role=n;checks=[];save();render();story.querySelectorAll('.role')[n].focus({preventScroll:true});}
    });
  } else if(i===1) {
    story.innerHTML='<h2>Pack light.</h2><p>Use your own checkout of <a href="https://github.com/labsBIMbeam/SECsim" rel="noreferrer" target="_blank">the repository ↗</a>. Bring Node.js 24, Corepack, Python 3.12 and uv. Work on a fresh branch.</p>'+
      '<pre>git switch -c feat/my-first-quest\nuv sync --frozen\ncorepack pnpm install --frozen-lockfile\ncorepack pnpm dev</pre>'+
      '<p>Use the address Vite prints. Append <span class="code">?world=fixture&amp;theme=local&amp;intro=0</span> for the small test world. Walk with <b>WASD</b>, drag to look and press <b>E</b> to interact.</p>'+
      '<p class="tip"><b>Missing Madeira?</b> The full route uses a separate asset pack. See <b>docs/DEVELOPMENT.md</b>. You can read the code and run the focused tests without the pack.</p>';
  } else if(i===2) {
    const prompt='My SECsim quest is “'+r.title+'”. Start in '+r.owner+' '+r.goal+'\n\nShow me the trigger and the player-visible effect before editing. Preserve save IDs, prices, protected dialogue and credits. Keep this change on my branch.\n\nRun the nearest test. '+r.replay+' Tell me which parts you could not verify. Leave publication to me.';
    story.innerHTML='<h2>'+r.title+'.</h2><p>'+r.scene+'</p><p class="tag">Quest slip · give this to your agent</p>'+copyBox(prompt,'Copy brief');
  } else if(i===3) {
    story.innerHTML='<h2>The demo curse.</h2><p>“It worked all morning.” Now prove it to a witness.</p>'+
      '<pre>corepack pnpm --filter @secsim/web exec vitest run '+r.check+'</pre><p>'+r.replay+'</p>'+
      ['I reproduced the problem or identified a real coverage gap.','I checked the result and the other path.','I read the diff and ran the project checks.','I recorded what I could not test.'].map((t,n)=>
        '<label><input type="checkbox" '+(checks.includes(n)?'checked':'')+'>'+t+'</label>').join('');
    story.querySelectorAll('input').forEach((box,n)=>box.onchange=()=>{
      checks=checks.filter(v=>v!==n); if(box.checked)checks.push(n);
      save(); $('player').textContent=r.name+' · '+checks.length+'/4';
    });
  } else {
    const status=checks.length===4?'Ready for review.':'Still scouting. '+(4-checks.length)+' checks left.';
    const draft='## '+r.title+'\n\nPlayer impact — [what changes]\nWhere to start — '+r.owner+'\nSteps — [position, input, expected result]\nChecks — [commands and results]\nEvidence — [before / after]\nLimitations — [untested paths]';
    story.innerHTML='<h2>Bring it home.</h2><p class="tip">'+status+' Replace the brackets with your observations.</p>'+copyBox(draft,'Copy PR outline')+
      '<p>Use a focused Conventional Commit. Credit collaborators. Open a draft pull request and let someone else try the route.</p><p><b>Victory condition</b> — someone else can see the difference.</p>';
  }
  if($('copyBtn')) $('copyBtn').onclick=async()=>{
    const area=$('copy'),status=story.querySelector('.live');
    try { await navigator.clipboard.writeText(area.value);status.textContent='Copied.'; }
    catch { area.focus();area.select();status.textContent='Selected. Copy with Ctrl/Cmd + C.'; }
  };
}
$('back').onclick=()=>page(current-1);
$('next').onclick=()=>page((current+1)%pages.length);
$('reset').onclick=()=>{checks=[];role=0;resetSignal();save();page(0);render();};
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);$('story').focus({preventScroll:true});});
window.addEventListener('keydown',e=>{
  if(e.target.matches('input,textarea')||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.key==='ArrowRight')page(current+1);
  if(e.key==='ArrowLeft')page(current-1);
});
render();
