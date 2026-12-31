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

export type Day = { date: string; perSite?: Partial<Record<Site, { marks: string[]; stale: boolean }>>; lessons: Lesson[]; holiday: string | null; marks: string[] };

export type Brief = { time: string; title: string };

export type Change = {
  id: number;
  day: string;
  at: string;
  removed: Brief[];
  added: Brief[];
  moved: (Brief & { from: string })[];
  changed?: (Brief & { from: string; teacher?: string })[];   // shu vaqtda boshqa dars; teacher bor bo'lsa — ustoz almashgan
  holiday: string | null;
};

export type SiteInfo = { site: Site; updated: string | null; problem: 'password' | 'site_down' | null; group: string; link?: string };

export type State = {
  now: string;
  lang: Lang;
  premium: boolean;
  trial: boolean;
  until: string | null;
  sites: SiteInfo[];
  days: Day[];
  changes: Change[];
  messages?: { unread: number; last: number; announcement?: number; reply?: number; preview?: string };   // admin javoblari (eski saqlangan holatda bo'lmasligi mumkin)
  prices?: Prices;
  admin?: { waiting: number; last: number };     // faqat admin telefonida
  pending?: boolean;                             // sayt hali javob bermadi: bu saqlangan jadval, birozdan keyin qayta so'raladi
};

export type Prices = { '1m': number; '3m': number; '6m': number; '1y': number };

export type AdminUser = {
  id: number; name: string; status: 'paid' | 'trial' | 'free'; until: string | null; waiting: boolean; blocked: boolean;
  sites: Site[]; created: string; seen: string;
};

export type AdminCard = AdminUser & {
  accounts: { site: Site; login: string; name: string; group: string; broken: boolean; updated: string | null }[];
  telegram: { id: number; name: string; username: string; active: boolean; until: string | null }[];
  messages: { id: number; admin: boolean; text: string; at: string; seen: boolean; broadcast: boolean }[];
};

export type AdminStats = {
  total: number; new_today: number; seen_today: number; seen_week: number; paid: number; trial: number; free: number;
  waiting: number; broken: number; blocked: number; bot_only: number;
  days: { day: string; count: number }[];
  sites: { site: Site; users: number; read: string | null; down: boolean }[];
  prices: Prices;
  audience: Record<string, number>;
};

export type ChatMessage = { id: number; admin: boolean; text: string; at: string };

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
