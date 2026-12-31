import type { State } from './types';

const stamp = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value));
const optionalTime = (value: unknown) => value == null || stamp(value);
const day = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && stamp(value) && new Date(value).toISOString().startsWith(value);
const site = (value: unknown) => value === 'uz' || value === 'ru';
const string = (value: unknown) => typeof value === 'string';

// Screen rendering and reminders rely on these fields even when the cache is offline.
export function usableState(value: unknown): value is State {
  if (!value || typeof value !== 'object') return false;
  const state = value as Partial<State>;
  return stamp(state.now) && optionalTime(state.until) && typeof state.premium === 'boolean'
    && Array.isArray(state.sites) && state.sites.every(s => s && site(s.site) && optionalTime(s.updated))
    && Array.isArray(state.days) && state.days.every(d => d && day(d.date)
      && Array.isArray(d.marks) && d.marks.every(string)
      && Array.isArray(d.lessons) && d.lessons.every(l => l && site(l.site)
        && [l.id, l.title, l.time, l.course, l.teacher].every(string)
        && optionalTime(l.start) && optionalTime(l.end)))
    && Array.isArray(state.changes) && state.changes.every(c => c && day(c.day)
      && Number.isSafeInteger(c.id) && [c.added, c.moved, c.removed].every(items =>
        Array.isArray(items) && items.every(item => item && string(item.title) && string(item.time)))
      && (c.changed == null || (Array.isArray(c.changed) && c.changed.every(item =>
        item && string(item.title) && string(item.time) && string(item.from)))));
}
