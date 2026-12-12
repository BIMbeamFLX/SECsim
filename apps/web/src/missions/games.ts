import { createLevada } from '../minigames/levada';
import { howtoNeeded, openHowtoCard } from '../ui/howto';
import { icon } from '../ui/icons';
import { CHECK_ICON } from '../ui/iconSlots';
import { bankShot, BUOYS, CARD_HAND, CREW_HASH, liveBuoy, openParcel, PRINT_PRICES } from './rules';
import { readStored, writeStored } from '../collectibles/store';
import { cssUrl, withArt2d } from '../art2d';
import { paintInvitation } from './invite';
import { ATM_SLIP_ART, type PlateArtName, usePlateArt } from './plateArt';

import levadaPlate from './plates/levada.svg?raw';
import lidoPlate from './plates/lido.svg?raw';
import bankPlate from './plates/bank.svg?raw';
import poolPlate from './plates/pool.svg?raw';
import harbourPlate from './plates/harbour.svg?raw';
import parcelPlate from './plates/parcel.svg?raw';

export function node<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

export function button(label: string, click: () => void) {
  const control = node('button', label);
  control.type = 'button';
  control.className = 'ui-button';
  control.onclick = click;
  return control;
}

interface Stage {
  field: HTMLElement;
  controls: HTMLElement;
  tell(message: string): void;
  finish(): void;
}

function plate(art: string, stage?: string, label?: string) {
  const frame = node('div');
  frame.className = 'mission-plate';
  frame.innerHTML = art;
  if (stage) {
    for (const scene of frame.querySelectorAll<SVGGElement>('[data-stage]')) {
      if (scene.dataset.stage !== stage) scene.remove();
    }
  }
  if (label) frame.querySelector('svg')!.setAttribute('aria-label',label);
  return frame;
}

function water({ field, finish }: Stage) {
  // The code plate is the fallback; the game swaps in the painted terraces and fills the water.
  const game = createLevada((replay) => {
    const container = field.closest<HTMLElement>('.menu-root')?.parentElement;
    if (container && (replay || howtoNeeded('levada')))
      openHowtoCard('levada', { container, reopen: replay });
  }, finish, plate(levadaPlate));
  field.append(game);
  game.open = true;
}

function relay({ field, controls, tell, finish }: Stage) {
  // Play the final return of the match. The operator camps one side of the table.
  const title = node('strong', 'Match point · Lido');
  const table = usePlateArt(plate(lidoPlate), 'lido');
  field.append(title, table);
  const ball = table.querySelector<SVGCircleElement>('[data-ball]')!;
  function returnBall(left: boolean) {
    const x = left ? 69 : 217;
    const y = left ? 18 : 88;
    ball.setAttribute('cx', String(x));
    ball.setAttribute('cy', String(y));
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const frames = [{ transform: `translate(${160 - x}px,${99 - y}px)` }];
      if (!left) frames.push({ transform: 'translate(0px,-70px)' });
      frames.push({ transform: 'translate(0,0)' });
      ball.animate(frames, { duration: left ? 360 : 560 });
    }
    if (!left) {
      tell('He guards the right edge like a password. Try his backhand on the left.');
      return;
    }
    title.textContent = '11–9 · Your point';
    tell('He puts down his paddle and picks up his tablet. The rematch takes one tap.');
    controls.replaceChildren(
      button('Look towards the bench', () => {
        field.replaceChildren(
          node('strong', 'Lido board'),
          node('p', 'Mum liked your match result.'),
          node('p', 'Account suspended. Reason: ✨'),
        );
        tell('His own mother’s screen goes grey. She looks up. He studies his shoes.');
        controls.replaceChildren(
          button('Send the barbecue invitation', () => {
            field.replaceChildren();
            controls.replaceChildren();
            tell('BrainOrb reads the courtyard board. Shadrach reads the pier. Pin the same signed invite to both.');
            pinInvitation({ field, controls, tell, finish });
          }),
        );
      }),
    );
  }
  controls.append(
    button('Return cross-court · left', () => returnBall(true)),
    button('Return down the line · right', () => returnBall(false)),
  );
}

function pinInvitation({ field, controls, tell, finish }: Stage) {
  const boards = ['Lido · banned', 'Courtyard · BrainOrb', 'Pier · Shadrach'];
  const delivered = new Set<number>();
  const receipt = node('p', 'Delivery receipts: 0 / 2');
  const guests = node('div');
  guests.className = 'mission-guests';
  const stamps = ['BrainOrb', 'Shadrach'].map((name) => {
    const stamp = node('span', name);
    guests.append(stamp);
    return stamp;
  });
  // The painted card takes the title and the name tags; the receipt count stays below it.
  const card = node('div');
  card.className = 'mission-invite';
  const words = node('div');
  words.className = 'mission-invite-words';
  // On the card the title takes two lines without the dot; the plain fallback keeps one line.
  const title = node('strong');
  const dot = node('span', ' · ');
  dot.className = 'mission-invite-dot';
  title.append(node('span', 'Signed invitation'), dot, node('span', 'Friday barbecue'));
  words.append(title, guests);
  card.append(words);
  paintInvitation(card);
  field.append(card, receipt);
  for (const [i, name] of boards.entries()) {
    const pin = button(name, () => {
      if (!i) {
        tell('The Lido rejects your pin. You still have your signature. Try the courtyard or the pier.');
        return;
      }
      delivered.add(i);
      stamps[i - 1].classList.add('is-delivered');
      stamps[i - 1].prepend(icon(CHECK_ICON, { size: 's', lead: true }));
      pin.disabled = true;
      receipt.textContent = `Delivery receipts: ${delivered.size} / 2`;
      if (delivered.size === 2) finish();
      else if (i === 1) tell('BrainOrb has a copy. Send the same signed invite to the pier.');
      else tell('Shadrach has a copy. Send the same signed invite to the courtyard.');
    });
    controls.append(pin);
  }
}

export function cards({ field, controls, tell, finish }: Stage) {
  let sales = 0;
  const selected = new Set<number>();
  const price = node('strong'),
    offer = node('p'),
    hand = node('div');
  hand.className = 'mission-hand';
  field.append(price, offer, hand);
  const total = () => Array.from(selected).reduce((sum, i) => sum + CARD_HAND[i], 0);
  const draw = () => {
    price.textContent = `Coffee · ${PRINT_PRICES[sales]} pips`;
    offer.textContent = `Your offer: ${total()} pips`;
  };
  const tiles = CARD_HAND.map((value, i) => {
    const tile = button(String(value), () => {
      if (selected.has(i)) selected.delete(i);
      else selected.add(i);
      tile.setAttribute('aria-pressed', String(selected.has(i)));
      draw();
    });
    tile.dataset.pips = String(value);
    tile.setAttribute('aria-label', `Card ${i + 1}: ${value} pips`);
    tile.setAttribute('aria-pressed', 'false');
    hand.append(tile);
    return tile;
  });
  controls.append(
    button('Buy a coffee', () => {
      if (total() !== PRINT_PRICES[sales]) {
        tell('Exact pips, please. Tap cards to change your offer.');
        return;
      }
      selected.forEach((i) => {
        tiles[i].disabled = true;
        tiles[i].setAttribute('aria-pressed', 'false');
      });
      selected.clear();
      sales++;
      if (sales === PRINT_PRICES.length) {
        finish();
        return;
      }
      tell('The bank printed another deck. Same cup, same beans. Six pips now.');
      draw();
    }),
  );
  draw();
}

/** The ATM's printed words; on the thermal slip of the bank's street ATM once it has loaded. */
function atmSlip(): HTMLElement {
  const slip = node('blockquote', 'Thank you for your donation to stability.');
  void withArt2d(ATM_SLIP_ART, (url) => {
    slip.style.setProperty('--slip', cssUrl(url));
    slip.classList.add('mission-atm-slip');
  });
  return slip;
}

/** The stamped withdrawal goes back to its owner. Each counter saves the next stop. */
function bankRun({ field, controls, tell, finish }: Stage) {
  const key = 'secsim.bank-run.counter.v1';
  const saved = Number(readStored(key));
  let step = saved === 1 || saved === 2 ? saved : 0;
  const desks = [
    {
      title: '1 · Plan the withdrawal',
      paper: 'ATM slip · No cash available.',
      brief: 'The crew can get you to the counter. Which paper proves how much the bank owes you?',
      options: ['Take the bank’s coupon', 'Bring your account statement'],
      correct: 1,
      retry: 'The coupon gets you a discount on shampoo. Bring the paper with your name and balance.',
    },
    {
      title: '2 · Buy the crew a moment',
      paper: 'Next customer · Barber chair',
      brief:
        'Sicher has opened the second counter. Keep him occupied while the crew presents the statement.',
      options: ['Take a seat for the haircut', 'Send the whole crew to the chair'],
      correct: 0,
      retry: 'Lovely haircuts. Nobody left to hand over the statement. Take the seat yourself.',
    },
    {
      title: '3 · Collect the payout',
      paper: 'Haircut receipt · 6.75%',
      brief:
        'Two envelopes slide under the glass. Collect the withdrawal against your stamped slip.',
      options: ['Take store credit', 'Collect your cash'],
      correct: 1,
      retry: 'With store credit the bank keeps your cash. Ask for the withdrawal.',
    },
  ];
  function draw() {
    const desk = desks[step];
    const receipt = node('p', desk.paper);
    receipt.className = 'mission-slip';
    const views = ['statement', 'barber', 'payout'] as const;
    const view = views[step];
    const art: PlateArtName = `bank-${view}`;
    const counter = usePlateArt(plate(bankPlate, view, desk.paper), art);
    field.replaceChildren(node('strong', desk.title), counter, receipt);
    tell(desk.brief);
    controls.replaceChildren(
      ...desk.options.map((label, i) =>
        button(label, () => {
          if (i !== desk.correct) {
            tell(desk.retry);
            return;
          }
          step++;
          if (step === desks.length) {
            finish();
            writeStored(key, '0');
          } else {
            writeStored(key, String(step));
            draw();
          }
        }),
      ),
    );
  }
  if (step > 0) {
    draw();
    return;
  }
  field.replaceChildren(
    usePlateArt(plate(bankPlate, 'atm', 'ATM dispensing an empty withdrawal slip.'), 'bank-atm'),
    atmSlip(),
  );
  tell('No cash available. The printer works beautifully.');
  const plan = button('Plan the withdrawal', draw);
  plan.disabled = true;
  controls.replaceChildren(plan);
  window.setTimeout(() => {
    plan.disabled = false;
  }, 3000);
}

/** Replay the same visible path as the hit test, including both reflections. */
function pool({ field, controls, tell, finish }: Stage) {
  const label = node('label'),
    angle = node('input'),
    setting = node('span');
  angle.type = 'range';
  angle.min = '40';
  angle.max = '100';
  angle.step = '2';
  angle.value = '50';
  angle.setAttribute('aria-label', 'Cue slope');
  label.append(setting, angle);
  field.replaceChildren(usePlateArt(plate(poolPlate), 'pool'));
  const path = field.querySelector<SVGPolylineElement>('[data-line]')!,
    ball = field.querySelector<SVGCircleElement>('[data-ball]')!;
  const aim = () => {
    const shot = bankShot(Number(angle.value));
    path.setAttribute('points', shot.points.map((p) => p.join(',')).join(' '));
    setting.textContent = `Cue slope: ${angle.value} / 100`;
    return shot;
  };
  angle.oninput = aim;
  aim();
  const shoot = button('Take shot', () => {
    const shot = aim(),
      end = shot.points[shot.points.length - 1];
    ball.replaceChildren();
    ball.setAttribute('cx', '0');
    ball.setAttribute('cy', '0');
    const motion = document.createElementNS('http://www.w3.org/2000/svg', 'animateMotion');
    motion.setAttribute('path', 'M' + shot.points.map((p) => p.join(' ')).join(' L'));
    motion.setAttribute('dur', '0.65s');
    motion.setAttribute('fill', 'freeze');
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      ball.append(motion);
      motion.beginElement();
    } else {
      ball.setAttribute('cx', String(end[0]));
      ball.setAttribute('cy', String(end[1]));
    }
    if (!shot.won) {
      const hits = shot.points.length - 2;
      if (hits < 2) tell('One bounce. Raise the slope until the dotted line hits both cushions.');
      else if (hits > 2) tell('Three bounces. Lower the slope to lose the extra one.');
      else tell('Two bounces. Now line up the end of the dotted line with the lit gate.');
      return;
    }
    tell('The cook sends the headcount back. Just enough plates. Time for a rematch?');
    controls.replaceChildren(
      button('Take the rematch shot', () => {
        field.replaceChildren(node('strong', 'Update · 80 GB'), node('p', '0% · 3 days remaining'));
        tell('Wallet assistant: enter your seed to recover the session.');
        controls.replaceChildren(
          button('Keep my words private', () => {
            tell('Great decision! 🙂');
            controls.replaceChildren(
              button('Throw the SicherPhone into the harbour', () => {
                field.replaceChildren(node('p', 'The cold blue screen sinks out of sight.'));
                tell('In Rudi’s box, a phone and a folded drone.');
                controls.replaceChildren(button('Take the GrapheneOS phone', finish));
              }),
            );
          }),
        );
      }),
    );
  });
  controls.append(label, shoot);
}

function unplug({ field, controls, tell, finish }: Stage) {
  let deliveries = 0;
  let aimed = 0;
  const counter = node('strong'),
    lanes = node('div');
  const bay = usePlateArt(plate(harbourPlate), 'harbour');
  const markers = bay.querySelector('[data-markers]')!;
  const stream = bay.querySelector<SVGPathElement>('.mission-stream')!;
  const markerX = [48, 148, 250];
  lanes.className = 'mission-buoys';
  const targets = BUOYS.map((name, index) => {
    const buoy = button(name, () => {
      aimed = index;
      draw();
    });
    lanes.append(buoy);
    return buoy;
  });
  function draw() {
    counter.textContent = `Ship acknowledgements: ${deliveries} / 3`;
    targets.forEach((target, i) => {
      const status = liveBuoy(deliveries,i) ? 'live' : 'offline';
      target.replaceChildren(node('span', BUOYS[i]),node('small',status));
      target.setAttribute('aria-label',`${BUOYS[i]} · ${status}`);
      target.setAttribute('aria-pressed', String(i === aimed));
      const light = markers.children[i];
      light.setAttribute('data-live', String(liveBuoy(deliveries,i)));
      light.setAttribute('data-aimed', String(i === aimed));
    });
    stream.setAttribute(
      'd',
      `M150 86Q${(150 + markerX[aimed]) / 2} 4 ${markerX[aimed]} ${48 - 10 * aimed}`,
    );
  }
  field.append(counter, bay, lanes);
  controls.append(
    button('Fire deck hose', () => {
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        stream.animate(
          [
            { strokeDasharray: '1 140', strokeDashoffset: 0 },
            { strokeDasharray: '140 0', strokeDashoffset: -4 },
          ],
          350,
        );
      }
      if (!liveBuoy(deliveries, aimed)) {
        tell('You’ve watered the Atlantic. Pick a buoy marked live.');
        return;
      }
      deliveries++;
      draw();
      if (deliveries === 3) finish();
      else if (deliveries === 1) tell('First message aboard. Pier went dark. Roof and Solar still work.');
      else tell('Second message aboard. Roof went dark. Solar has one last job.');
    }),
  );
  draw();
}

function parcel({ field, controls, tell, finish }: Stage) {
  field.append(
    node('strong', 'Wallet assistant'),
    plate(parcelPlate,'wallet','The wallet assistant is asking for seed words.'),
    node('p', '“Just your seed phrase, real quick.”'),
  );
  controls.append(
    button('Continue with assistant', () =>
      tell('This file needs a parcel key. Wallet words stay private.'),
    ),
    button('Refuse request', () => {
      field.replaceChildren(node('strong', 'Sealed firmware · crew workbench'),
        plate(parcelPlate,'sealed','A sealed firmware parcel beside its separate brass key.'));
      const decrypt = button('Use parcel key', async () => {
        decrypt.disabled = true;
        try {
          const hash = await openParcel();
          field.replaceChildren(
            node('strong', 'Shadrach’s signed copy'),
            plate(parcelPlate,'proof','A signed paper copy beside the firmware board.'),
            node('code', CREW_HASH),
            node('p', 'Pick the file whose complete fingerprint matches.'),
          );
          controls.replaceChildren();
          for (const candidate of [hash.slice(0, -4) + '7691', hash]) {
            const file = button(candidate, () => {
              if (candidate === CREW_HASH) finish();
              else tell('Checksum mismatch. Look at the last four characters. Check the other copy.');
            });
            file.classList.add('mission-digest');
            controls.append(file);
          }
          tell('The key opened it. Now check every character against the signed copy.');
        } catch {
          decrypt.disabled = false;
          tell('The browser could not open the parcel. Use HTTPS or localhost and retry.');
        }
      });
      controls.replaceChildren(decrypt);
      tell('Your wallet stays closed. The brass key beside the parcel fits this file.');
    }),
  );
}

export const GAMES = [water, relay, bankRun, pool, unplug, parcel] as const;
