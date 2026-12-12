/** The small part of NIP-07 used by the internal editor. */
interface RequestEvent {
  kind: number;
  created_at: number;
  content: string;
  tags: string[][];
}

interface Signer {
  getPublicKey(): Promise<string>;
  signEvent(event: RequestEvent): Promise<RequestEvent & {
    pubkey: string;
    id: string;
    sig: string;
  }>;
}

/** A changed or unavailable identity ends the editor's signed session. */
export class SignerUnavailable extends Error {}

/** Only call from an explicit connect or save action. */
export async function ownerSigner(owner: string): Promise<Signer> {
  const signer = (window as Window & { nostr?: Signer }).nostr;
  if (!signer?.getPublicKey || !signer.signEvent) {
    throw new SignerUnavailable('Enable a NIP-07 browser signer to connect.');
  }
  let key: string;
  try {
    key = await signer.getPublicKey();
  } catch {
    throw new SignerUnavailable('The signer did not share its public key.');
  }
  if (!/^[a-f0-9]{64}$/.test(owner) || key !== owner) {
    throw new SignerUnavailable('Choose the owner account in your signer.');
  }
  return signer;
}

/** Bind the signature to one same-origin POST and the exact bytes sent by fetch. */
export async function signChange(owner: string, body: string) {
  const url = new URL('./__cde/change', document.baseURI);
  if (url.origin !== location.origin || url.username || url.password) {
    throw new Error('The save endpoint must be on this origin.');
  }
  const signer = await ownerSigner(owner);
  const utf8 = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', utf8.encode(body));
  const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  const event: RequestEvent = {
    kind: 27235,
    created_at: Math.floor(Date.now() / 1000),
    content: '',
    tags: [
      ['u', url.href], ['method', 'POST'], ['payload', hash], ['nonce', crypto.randomUUID()],
    ],
  };
  let signed;
  try {
    signed = await signer.signEvent(structuredClone(event));
  } catch {
    throw new Error('Signing was cancelled. No change was sent.');
  }
  if (signed?.pubkey !== owner) {
    throw new SignerUnavailable('The signing account changed. Reconnect the owner account.');
  }
  if (signed.kind !== event.kind || signed.content !== '' || signed.created_at !== event.created_at
      || JSON.stringify(signed.tags) !== JSON.stringify(event.tags)
      || !/^[a-f0-9]{64}$/.test(signed.id) || !/^[a-f0-9]{128}$/.test(signed.sig)) {
    throw new Error('The signer returned an invalid request. No change was sent.');
  }
  // Only forward standard event fields. The server verifies the signature and replay window.
  const json = JSON.stringify({ ...event, pubkey: owner, id: signed.id, sig: signed.sig });
  const authorization = 'Nostr ' + btoa(String.fromCharCode(...utf8.encode(json)));
  return { url: url.href, authorization };
}
