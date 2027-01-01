import { normalizeSchedule, usableState } from './snapshot';
import { sessionPlans } from './planStorage';
// Telefonda saqlash (token — himoyalangan xotirada) va server bilan aloqa.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { AdminCard, AdminStats, AdminUser, ChatMessage, Lang, Prices, Results, Settings, Site, State } from './types';

export const SERVER = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');

export const DEFAULT_SETTINGS: Settings = { started: true, before: true, changes: true, morning: false, minutes: 10 };

const KEYS = { state: 'state', results: 'results', settings: 'settings', lang: 'lang', lastChange: 'lastChange', lastMessage: 'lastMessage', lastAdmin: 'lastAdmin', demo: 'demo', widgetAsked: 'widgetAsked', updateAsked: 'updateAsked' };

async function read<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

const write = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value));

const plans = sessionPlans(AsyncStorage);

export const saved = {
  tasks: plans.tasks,
  setTasks: plans.setTasks,
  selectPlan: plans.select,
  linkPlan: plans.link,
  unlinkPlan: plans.unlink,
  startDemoPlan: plans.startDemo,
  state: async () => {
    const snapshot = await read<unknown>(KEYS.state, null);
    return usableState(snapshot) ? normalizeSchedule(snapshot) : null;
  },
  setState: (value: State) => write(KEYS.state, value),
  results: () => read<Results | null>(KEYS.results, null),
  setResults: (value: Results) => write(KEYS.results, value),
  clearResults: () => AsyncStorage.removeItem(KEYS.results),
  settings: async () => ({ ...DEFAULT_SETTINGS, ...(await read<Partial<Settings>>(KEYS.settings, {})) }),
  setSettings: (value: Settings) => write(KEYS.settings, value),
  lang: () => read<Lang>(KEYS.lang, 'uz'),
  setLang: (value: Lang) => write(KEYS.lang, value),
  lastChange: () => read<number | null>(KEYS.lastChange, null),
  setLastChange: (value: number) => write(KEYS.lastChange, value),
  lastMessage: () => read<number>(KEYS.lastMessage, 0),
  setLastMessage: (value: number) => write(KEYS.lastMessage, value),
  lastAdmin: () => read<number>(KEYS.lastAdmin, 0),
  setLastAdmin: (value: number) => write(KEYS.lastAdmin, value),
  demo: () => plans.demo().catch(() => false),
  widgetAsked: () => read<boolean>(KEYS.widgetAsked, false),
  setWidgetAsked: () => write(KEYS.widgetAsked, true),
  updateAsked: () => read<number>(KEYS.updateAsked, 0),
  setUpdateAsked: (value: number) => write(KEYS.updateAsked, value),
  /** Hisobdan chiqish: til va eslatma sozlamalari qoladi. */
  clear: async (erasePlan = false) => {
    await token.set(null);
    const released = await plans.release(erasePlan);
    await AsyncStorage.multiRemove([KEYS.state, KEYS.results, KEYS.lastChange, KEYS.lastMessage, KEYS.lastAdmin, KEYS.demo]);
    return released;
  },
};

const TOKEN = 'token';

export const token = {
  get: async (): Promise<string | null> => {
    try {
      return Platform.OS === 'web' ? await AsyncStorage.getItem(TOKEN) : await SecureStore.getItemAsync(TOKEN);
    } catch {
      return null;
    }
  },
  set: async (value: string | null) => {
    if (Platform.OS === 'web') return value ? AsyncStorage.setItem(TOKEN, value) : AsyncStorage.removeItem(TOKEN);
    // Telefon qulflangan bo'lsa ham fonda o'qiladi (jadval o'zgarishini tekshirish uchun)
    return value
      ? SecureStore.setItemAsync(TOKEN, value, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY })
      : SecureStore.deleteItemAsync(TOKEN);
  },
};

export class ApiError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

async function call<T>(method: string, path: string, body?: unknown, seconds = 90, authenticated = true): Promise<T> {
  if (!SERVER) throw new ApiError('no_server');

  const key = authenticated ? await token.get() : null;
  if (authenticated && !key) throw new ApiError('offline');
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), seconds * 1000);

  try {
    const schedule = path === '/app/login' || path.startsWith('/app/state?') || path.startsWith('/app/site/');
    const query = schedule ? (path.includes('?') ? '&changes=2' : '?changes=2') : '';
    const response = await fetch(SERVER + path + query, {
      method,
      signal: abort.signal,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json();

    if (!response.ok) throw new ApiError(data?.error ?? 'other');
    if (path === '/app/login') {
      if (!usableState(data?.state) || typeof data?.token !== 'string' || !data.token) throw new ApiError('server');
      data.state = normalizeSchedule(data.state);
    }
    if (path.startsWith('/app/state?') || path.startsWith('/app/site/')) {
      if (!usableState(data)) throw new ApiError('server');
      return normalizeSchedule(data) as T;
    }
    return data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(error instanceof SyntaxError ? 'other' : 'offline');
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  login: (site: Site, username: string, password: string, lang: Lang, connect: boolean) =>
    call<{ token: string; state: State }>('POST', '/app/login', { site, username, password, lang }, 90, connect),
  state: (refresh: boolean, lang: Lang, seconds?: number) =>
    call<State>('GET', `/app/state?lang=${lang}${refresh ? '&refresh=1' : ''}`, undefined, seconds),
  results: (refresh: boolean) => call<Results>('GET', `/app/results${refresh ? '?refresh=1' : ''}`),
  messages: () => call<{ messages: ChatMessage[] }>('GET', '/app/messages', undefined, 20),
  sendMessage: (text: string) => call<{ messages: ChatMessage[] }>('POST', '/app/messages', { text }, 30),
  push: (value: string) => call('POST', '/app/push', { token: value }, 20),
  logout: () => call('POST', '/app/logout', undefined, 10),
  removeSite: (site: Site) => call<State>('DELETE', `/app/site/${site}`),
  removeAccount: () => call('DELETE', '/app/account'),
};

export const adminApi = {
  activate: (code: string) => call<AdminStats>('POST', '/app/admin/activate', { code }, 20),
  leave: () => call('POST', '/app/admin/leave', undefined, 20),
  stats: () => call<AdminStats>('GET', '/app/admin/stats', undefined, 30),
  users: (kind: string, query: string, offset: number) =>
    call<{ users: AdminUser[]; total: number }>('GET', `/app/admin/users?kind=${kind}&offset=${offset}&q=${encodeURIComponent(query)}`, undefined, 30),
  user: (id: number) => call<AdminCard>('GET', `/app/admin/users/${id}`, undefined, 30),
  grant: (id: number, period: string) => call<AdminCard>('POST', `/app/admin/users/${id}/grant`, { period }, 30),
  end: (id: number) => call<AdminCard>('POST', `/app/admin/users/${id}/end`, undefined, 30),
  message: (id: number, text: string) => call<AdminCard>('POST', `/app/admin/users/${id}/message`, { text }, 30),
  block: (id: number, blocked: boolean) => call<AdminCard>('POST', `/app/admin/users/${id}/block`, { blocked }, 30),
  broadcast: (kind: string, text: string, preview: boolean) => call<{ sent: number; preview?: boolean }>('POST', '/app/admin/broadcast', { kind, text, preview }, 60),
  prices: (prices: Prices) => call<AdminStats>('POST', '/app/admin/prices', { prices }, 30),
};
