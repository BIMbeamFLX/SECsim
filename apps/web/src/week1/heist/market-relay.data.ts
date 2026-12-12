/** Tuesday's two-hop message after the coffee order. The cargo box decides the recipient. */
export const RELAY = {
  title: 'Market mesh',
  boxed: '“Coffee on the way. Wake the clankers.”',
  nephew: '“One kilo for the flat. Can you pick it up?”',
  hint: 'No direct signal. Pass the message along.',
  send: 'Relay message',
  flatReply: 'Clanker awake. It brewed the receipt.',
  nephewReply: 'Nephew on foot. Proof of walk.',
  delivered: 'Delivered in 2 hops',
} as const;
