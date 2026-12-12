import type { BoardItem, Change } from '../../scripts/cde';

/** Invalid entries in an old browser queue must not prevent the CDE from opening. */
export function isChange(value: unknown): value is Change {
  if (!value || typeof value !== 'object') return false;
  const c = value as Record<string, unknown> & { item?: Partial<BoardItem> };
  if (c.type === 'board') {
    const item = c.item;
    return (c.op === 'put' || c.op === 'remove') && !!item && typeof item.id === 'string'
      && typeof item.text === 'string' && typeof item.at === 'string' && typeof item.by === 'string'
      && ['todo', 'discuss', 'note'].includes(item.kind ?? '') && ['open', 'done'].includes(item.status ?? '')
      && (item.ref === undefined || typeof item.ref === 'string');
  }
  if (c.type !== 'doc' && c.type !== 'string') return false;
  if (typeof c.file !== 'string' || typeof c.text !== 'string') return false;
  return c.type === 'doc' ? typeof c.base === 'string'
    : Number.isInteger(c.line) && typeof c.old === 'string'
      && (c.base === undefined || typeof c.base === 'string');
}

export interface Snapshot {
  version: 1;
  queue: readonly Change[];
  drafts: Record<string, unknown>;
}

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function snapshotValid(value: unknown): value is Snapshot {
  return record(value) && Object.keys(value).length === 3
    && value.version === 1 && record(value.drafts)
    && Object.values(value.drafts).every(record)
    && Array.isArray(value.queue) && value.queue.every(isChange);
}
