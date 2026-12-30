export type Lang = 'uz' | 'ru';
export type Site = 'uz' | 'ru';

export type Lesson = {
  id: string;
  site: Site;
  time: string;
  start: string | null;
  end: string | null;
  title: string;
  course: string;
  teacher: string;
  status: string;
};

export type Day = { date: string; lessons: Lesson[]; holiday: string | null; marks: string[] };

export type Brief = { time: string; title: string };

export type Change = {
  id: number;
  day: string;
  at: string;
  removed: Brief[];
  added: Brief[];
  moved: (Brief & { from: string })[];
  holiday: string | null;
};

export type SiteInfo = { site: Site; updated: string | null; problem: 'password' | 'site_down' | null; group: string };

export type State = {
  now: string;
  lang: Lang;
  premium: boolean;
  trial: boolean;
  until: string | null;
  sites: SiteInfo[];
  days: Day[];
  changes: Change[];
};

export type Subject = { name: string; target: number; done: number; need: number; left: number; next: string };

export type Results = {
  practical: { period: string; attendance: string | null; subjects: Subject[] } | null;
  exams: { name: string; items: { name: string; score: string; need: string; date: string; state: string }[] }[] | null;
  deadlines: { control: string; kind: 'test' | 'oral' | 'retake'; from: string; to: string }[] | null;
  updated: string;
  problem: string | null;
};

export type Settings = {
  started: boolean;
  before: boolean;
  changes: boolean;
  morning: boolean;
  minutes: number;
};
