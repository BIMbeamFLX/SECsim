/** Room stops and optional dialogue for the shared flat and the story editor. */
export const stations = [
  { name: 'Courtyard', x: 0, z: 1.15, lines: [
    'FRANCHOVY   ·   I asked the clanker to put on a record.',
    'BRAINORB   ·   It published our address as a TXT record.',
    'FRANCHOVY   ·   Anyway, the neighbours brought wine.',
  ] },
  { name: 'Living room', x: 3.8, z: 2, lines: [
    'YOU   ·   Which laptop is playing the music?',
    'BRAINORB   ·   Unplug one. If the music stops, plug it back in.',
    'LGTM   ·   Balcony printer offline. Music unaffected.',
    'YOU   ·   Why was it printing the lyrics?',
    'LGTM   ·   You asked for karaoke. The neighbours are on verse two.',
  ] },
  { name: 'Your room', x: -3.8, z: 2, lines: [
    'YOU   ·   Someone left a towel and the Wi-Fi password on my pillow.',
    'FRANCHOVY   ·   The long one is the password.',
  ] },
  { name: 'Kitchen', x: 0, z: -2.3, lines: [
    'FRANCHOVY   ·   There were twelve pastéis. I left you two.',
    'LGTM   ·   I have accepted all cookies.',
    'YOU   ·   My phone says the kettle boiled. It’s still quiet.',
    'LGTM   ·   The kettle is 21 seconds late. I’ve marked it absent.',
  ] },
];
