import type { Day, Site, State } from './types';
import type { Texts } from './texts';
import { mondayOf } from './logic';

export function platformNotes(state: State, day: Day | undefined, t: Texts, filter: Site | 'all' = 'all') {
  const notes: string[] = [];
  // Older servers encode a UZ holiday alongside RU lessons as a calendar mark.
  const legacy = day?.marks.find(mark => mark.startsWith('UZ · '));
  const holiday = day?.holiday ?? legacy?.slice(5);
  for (const { site, updated, problem } of state.sites) {
    if (filter !== 'all' && filter !== site) continue;
    const name = site === 'uz' ? t.siteUz : t.siteRu;
    const source = day?.perSite?.[site];
    const parts = (source?.marks ?? []).map(m => m.trim()).filter(Boolean);
    if (site === 'uz' && holiday != null) parts.unshift(t.changeHoliday(holiday));
    else if (!day?.lessons.some(l => l.site === site)) {
      // Old snapshots only prove coverage if this is the sole site or it supplied this week.
      const known = day && (day.perSite ? source && !source.stale :
        state.sites.length === 1 || state.days.some(d => mondayOf(d.date) === mondayOf(day.date)
          && d.lessons.some(l => l.site === site)));
      if (!known || !updated || problem || state.pending) parts.push(t.noData);
      else if (!parts.length) parts.push(t.noLessons);
    }
    if (parts.length) notes.push([name, ...new Set(parts)].join(' · '));
  }
  if (!day?.perSite && filter === 'all') {
    for (const mark of day?.marks ?? []) if (mark !== legacy) notes.push(mark);
  }
  return notes;
}
