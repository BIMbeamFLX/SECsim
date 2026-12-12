/** Room stops and optional dialogue for the shared flat and the story editor. */
export const stations = [
  { name: 'Courtyard', x: 0, z: 1.15, lines: [
    'FRANCHOVY   ·   I asked the clanker to put on a record.',
    'BRAINORB   ·   It published our address as a TXT record.',
    'FRANCHOVY   ·   Anyway, the neighbours brought wine.',
    'YOU   ·   That woman has the same doorbell as us.',
    'BRAINORB   ·   She has our actual doorbell. We owe her a screwdriver.',
    'LGTM   ·   I gave her five stars. She always answers.',
  ] },
  { name: 'Living room', x: 3.8, z: 2, lines: [
    'YOU   ·   Which laptop is playing the music?',
    'BRAINORB   ·   Unplug one. If the music stops, plug it back in.',
    'LGTM   ·   Balcony printer offline. Music unaffected.',
    'YOU   ·   Why was it printing the lyrics?',
    'LGTM   ·   You asked for karaoke. The neighbours are on verse two.',
    'YOU   ·   This laptop’s still in a meeting.',
    'BRAINORB   ·   Just two bots taking minutes. Everyone else left in March.',
    'YOU   ·   I’m closing the lid.',
    'LGTM   ·   Meeting adjourned. Duration, 94 days. Action items, open lid.',
  ] },
  { name: 'Your room', x: -3.8, z: 2, lines: [
    'YOU   ·   Someone left a towel and the Wi-Fi password on my pillow.',
    'FRANCHOVY   ·   The long one is the password.',
    'YOU   ·   There’s a mug on the other pillow.',
    'BRAINORB   ·   You mentioned a friend back home. We saved them a seat.',
    'YOU   ·   I only mentioned that once.',
    'BRAINORB   ·   Yeah. We were listening.',
  ] },
  { name: 'Kitchen', x: 0, z: -2.3, lines: [
    'FRANCHOVY   ·   There were twelve pastéis. I left you two.',
    'LGTM   ·   I have accepted all cookies.',
    'YOU   ·   My phone says the kettle boiled. It’s still quiet.',
    'LGTM   ·   The kettle is 21 seconds late. I’ve marked it absent.',
    'FRANCHOVY   ·   We share a kettle. Why does it have a calendar?',
    'BRAINORB   ·   You asked for a tea break. I invited the kettle.',
    'LGTM   ·   The kettle declined. It’s letting off steam.',
  ] },
];
