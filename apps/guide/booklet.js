'use strict';
// Tiny item tiles use one 10 x 10 grid. No portraits or third-party fonts.
const tokens = {
  ticket:'0000000000/0111111110/1100000011/1102222011/0100000010/1102222011/1100000011/0111111110',
  mug:'0020200000/0202000000/0020200000/0000000000/1111111110/1000001011/1000001011/1000001110/0111110000/2222222200',
  key:'0111100000/1100110000/1000010000/1100110000/0111110000/0000011000/0000001102/0000000112/0000002211',
  bot:'0000200000/0000100000/0111111110/1100000011/1102002011/1100000011/0111111110/0000110000/0001111000',
  mic:'0001111000/0011111100/0011221100/1011111101/1001111001/0100000010/0011111100/0000110000/0000110000/0011111100',
  hat:'0000000000/0011111100/0111011110/0111111110/0222222220/1111111111/0000000000/0011001100/0000000000',
  paddle:'0000111100/0001222210/0012222221/0012222221/0011222221/0001112210/0011011100/0110000000/1100000011',
  bread:'0000110000/0011111100/0111111110/1111111111/0000000000/2222222222/0000000000/0111111110/0011111100',
  grill:'0020020020/0200200200/0020020020/0000000000/1111111111/0111111110/0011111100/0001001000/0010000100/0100000010',
  bolt:'0000111000/0001110000/0011100000/0111111110/0000211100/0002111000/0002110000/0002100000/0002000000',
};
function tile(name) {
  const paths=['',''];
  tokens[name].split('/').forEach((row,y)=>[...row].forEach((digit,x)=>{
    if(+digit) paths[digit-1]+='M'+x+' '+y+'h1v1h-1z';
  }));
  return '<svg viewBox="0 0 10 10" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="'+paths[0]+'"/><path fill="#ff7646" d="'+paths[1]+'"/></svg>';
}
const cast = [
  ['ticket','You','New arrival','You left a job where finishing early got you another meeting. Now you have until Friday to make something your friend can actually play.'],
  ['mug','Scarf','Office lifeline','Your friend back home takes your mug to meetings. So far, nobody has noticed the switch. Save ten minutes for coffee.'],
  ['key','Franchovy','Key keeper','Your flatmate throws you the front door key. Catch it if you can. Dinner is on either way.'],
  ['bolt','BrainOrb','Early riser','Your other flatmate wants one game of table tennis before everyone gets good. Check the noticeboard before setting an alarm.'],
  ['bot','LGTM','Resident clanker','“Looks Good To Me.” An AI assistant who tested your key by opening a photo of it. Always ask how a test passed.'],
  ['hat','Grey Gentlemen','Time-Savings Bank','They take photos of people’s calendars. Check what made it into the frame. Then check what got cropped out.'],
  ['mic','Gigi','Monday kick-off','At the annex, listen to excerpts from his own 2022 Riga talk. After the talk, keep an eye on the door. Something small and white knows the route.'],
  ['paddle','Pablo','Courtyard rival','Your Friday opponent. Watch where the ball lands. You have a match before the demo and a very small table to take home.'],
  ['bread','Sandwich','The Napfather','Friday’s guest has strong opinions about what to call a tiny portable app. Try the offline sound demo at the annex.'],
  ['grill','Zé','Grill master','Follow the smoke to the grill. On Monday, a story can buy you a drink. Save room for Friday’s skewer.'],
];
const keys = [
  ['WASD','Move','Walk or steer. On foot, hold Shift to sprint. The arrow keys work too.'],
  ['E','Use','Walk up to a prompt. Press E to interact, board a ride or advance a line.'],
  ['T','Talk','Stand beside a character. Press T to hear what they have to say.'],
  ['1 / 2','Reply','Pick a reply by number or click it. The conversation waits for you.'],
  ['M','Map','Check the next stop. Drag to turn the camera in the world and scroll to zoom.'],
  ['Esc','Phone','Open the phone during ordinary play. During the intro, Esc skips to the ride.'],
];
function showManual(story, pageIndex) {
  if (pageIndex===0) {
    story.innerHTML='<h2>Ten minutes<br>for coffee<span>.</span></h2>'+
      '<p class="stamp">Funchal · Madeira &nbsp; / &nbsp; Week 01</p>'+
      '<p>The meeting ends ten minutes early. Before you can reach the kettle, the next meeting starts ten minutes early.</p>'+
      '<p>That’s how the Time-Savings Bank gets you. The Grey Gentlemen collect every spare minute. Your mug is still empty.</p>'+
      '<p>Then the office printer coughs up a ticket to Madeira. At the airport, an orange scooter carries the same seal as your invitation.</p>'+
      '<div class="mission"><b>'+tile('mug')+' Your mission</b><p>Get to the flat. Meet the crew. Build a game that Scarf can open at work on Friday. Then steal back ten minutes to play it together.</p></div>'+
      '<p class="aside">A one-player adventure in Funchal. All sats are simulated.</p>';
    return;
  }
  const people = pageIndex===1;
  const rows = people ? cast : keys;
  story.innerHTML='<h2>'+(people?'Meet the crew':'In your hands')+'<span>.</span></h2>'+
    '<p>'+(people?'Choose a name to turn over the card.':'Choose a key to see what it does in the game.')+'</p>'+
    '<div class="tiles '+(people?'cast':'pad')+'">'+rows.map(item=>
      '<button type="button">'+(people?tile(item[0]):'<kbd>'+item[0]+'</kbd>')+item[1]+'</button>'
    ).join('')+'</div><div class="mission" aria-live="polite"></div>'+
    (people?'':'<p class="aside">First run? Follow the seal on the scooter. Press E when the prompt appears. To replay a mission you reached, open the phone and find the crew logbook.</p>');
  const buttons=story.querySelectorAll('.tiles button');
  function select(n) {
    const selected=rows[n];
    buttons.forEach((button,j)=>button.setAttribute('aria-pressed',String(j===n)));
    story.querySelector('.mission').innerHTML='<b>'+(people?selected[1]+' / '+selected[2]:selected[0]+' / '+selected[1])+'</b><p>'+selected.at(-1)+'</p>';
  }
  buttons.forEach((button,n)=>button.onclick=()=>select(n));
  select(0);
}
