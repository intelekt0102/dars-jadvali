import { dayKey } from './logic';
import type { Lang } from './types';

export type Task = {
  id: string; title: string; subject: string; kind: 'work' | 'test' | 'exam';
  date: string; time: string; done: boolean; lead: number | null;
};

export function due(task: Task) {
  if (!/^\d{4}-\d\d-\d\d$/.test(task.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(task.time)) return NaN;
  const at = Date.parse(task.date + 'T' + task.time + ':00+05:00');
  return Number.isFinite(at) && dayKey(at) === task.date ? at : NaN;
}

export function agenda(tasks: Task[], now: number) {
  const open = tasks.filter(x => !x.done).sort((a,b) => due(a)-due(b));
  const late = open.filter(x => due(x) < now);
  const today = open.filter(x => due(x) >= now && x.date === dayKey(now));
  const done = tasks.filter(x => x.done).sort((a,b) => due(b)-due(a));
  return {open, late, today, done};
}

export function alerts(tasks: Task[], now: number, lang: Lang) {
  return tasks.flatMap(x => {
    if (x.done || x.lead === null) return [];
    const at = due(x) - x.lead * 60000;
    return at > now ? [{at, title: x.subject || (lang === 'uz' ? 'Vazifa' : 'Задача'),
      body: x.title + ' · ' + x.date.split('-').reverse().join('.') + ' ' + x.time}] : [];
  }).sort((a,b) => a.at-b.at);
}

// Reject unexpected storage formats without overwriting a recoverable copy.
export function parseTasks(raw: string | null): Task[] {
  if (raw === null) return [];
  const items: unknown = JSON.parse(raw);
  const ids = new Set<string>();
  if (!Array.isArray(items)) throw new Error('Invalid planner data');
  for (const item of items) {
    if (!item || typeof item !== 'object' ||
        typeof item.id !== 'string' || !item.id || ids.has(item.id) ||
        typeof item.title !== 'string' || !item.title.trim() ||
        typeof item.subject !== 'string' || !['work', 'test', 'exam'].includes(item.kind) ||
        typeof item.done !== 'boolean' || ![null, 60, 1440].includes(item.lead) ||
        typeof item.date !== 'string' || typeof item.time !== 'string' || !Number.isFinite(due(item))) {
      throw new Error('Invalid planner entry');
    }
    ids.add(item.id);
  }
  return items;
}
