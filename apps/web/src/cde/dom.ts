/** Small DOM helpers of the CDE page; no framework. */

/** A child of `h`: text, a node, a list of children, or a falsy value that is skipped. */
export type Child = string | number | Node | null | undefined | false | readonly Child[];

/**
 * Props of `h`. `class`, `text`, `title`, `href`, `dataset`, `style` (CSS text) and
 * `on<event>` handlers are handled; any other key is set as a property when the element has it,
 * else as an attribute. `null`, `undefined` and `false` values are skipped.
 */
export interface Props {
  class?: string;
  text?: string;
  title?: string;
  href?: string;
  style?: string;
  dataset?: Record<string, string>;
  onclick?: (event: MouseEvent) => void;
  [key: string]: unknown;
}

function append(el: Node, child: Child): void {
  if (child === null || child === undefined || child === false || child === '') return;
  if (Array.isArray(child)) for (const c of child as readonly Child[]) append(el, c);
  else if (child instanceof Node) el.appendChild(child);
  else el.appendChild(document.createTextNode(String(child)));
}

/** Create an element with props and children, e.g. `h('a', { href, text: 'Game' })`. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: Props | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') el.className = String(value);
    else if (key === 'text') el.textContent = String(value);
    else if (key === 'style') el.style.cssText = String(value);
    else if (key === 'dataset') Object.assign(el.dataset, value as Record<string, string>);
    else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2), value as EventListener);
    } else if (key in el) (el as unknown as Record<string, unknown>)[key] = value;
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children) append(el, child);
  return el;
}

/** Remove every child of `el`. */
export function clear(el: Element): void {
  el.replaceChildren();
}

/** Bytes in SI units: '812 B', '1.4 kB', '12.3 MB'. */
export function fmtBytes(n: number): string {
  if (n < 1000) return `${n} B`;
  const units = ['kB', 'MB', 'GB', 'TB'];
  let v = n / 1000;
  let i = 0;
  while (v >= 1000 && i < units.length - 1) {
    v /= 1000;
    i++;
  }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}

/** Integer with thousands separators: '12,345'. */
export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}
