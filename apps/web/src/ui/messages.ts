import { participantPortrait } from '../npc/participantPortraits';
import { scarf } from '../week1/evidenceArt';
import type { createInbox } from '../week1/inbox';
import './messages.css';

function add<K extends keyof HTMLElementTagNameMap>(
  host: HTMLElement, tag: K, cls: string, text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  host.append(node);
  return node;
}

/** Open the newest conversation first. Replies live in the phone, never on the network. */
export function createMessages(inbox: ReturnType<typeof createInbox>) {
  const page = document.createElement('section');
  page.className = 'menu-page messages';
  page.setAttribute('aria-label', 'Messages');

  function show(): void {
    page.replaceChildren();
    const mail = inbox.open();
    if (!mail.length) add(page, 'p', 'msg-empty', 'No messages yet.');
    let day = '';
    for (const item of mail) {
      if (day !== item.day) {
        day = item.day;
        add(page, 'h3', 'msg-day', day);
      }
      const chat = add(page, 'article', 'msg-chat');
      const portrait = item.from === 'Scarf' ? scarf : participantPortrait(item.from.toLowerCase());
      if (portrait) {
        const avatar = add(chat, 'img', 'msg-avatar');
        avatar.src = portrait;
        avatar.alt = '';
      }
      const thread = add(chat, 'div', 'msg-thread');
      const sender = add(thread, 'div', 'msg-from');
      add(sender, 'strong', '', item.from);
      const channel = item.note ? 'Nostr note · simulated' : item.from === 'Scarf'
        ? 'Direct' : 'Flat chat';
      add(sender, 'span', '', channel);
      if (item.note) chat.className += ' msg-note';
      if (item.status === 'new') add(sender, 'span', 'msg-new', 'New');
      add(thread, 'p', 'msg-bubble', item.text);
      if (!item.reply) continue;

      const [you, answer] = item.reply;
      const pair = add(thread, 'div', 'msg-pair');
      pair.setAttribute('aria-live', 'polite');
      const answered = (): void => {
        pair.replaceChildren();
        add(pair, 'p', 'msg-bubble msg-you', you);
        add(pair, 'p', 'msg-bubble', answer);
      };
      if (item.status === 'replied') answered();
      else {
        const send = add(pair, 'button', 'msg-reply', you);
        send.type = 'button';
        send.setAttribute('aria-label', `Reply to ${item.from}: ${you}`);
        send.onclick = () => {
          if (!inbox.reply(item.step)) return;
          answered();
          pair.scrollIntoView({ block: 'nearest' });
        };
      }
    }
  }
  return { page, show, unread: inbox.unread };
}
