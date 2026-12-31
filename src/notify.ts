// Eslatmalar. Dars eslatmalari telefonning o'zida oldindan rejalashtiriladi, shuning uchun internetsiz ham keladi.
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { alerts } from './planner';
import { changeText, planReminders } from './logic';
import { api, ApiError, saved, token } from './store';
import { TEXTS } from './texts';
import type { State } from './types';

const CHANNEL = 'lessons';
const TASK = 'check-schedule';
const PUSH_TASK = 'push-sync';
const native = Platform.OS !== 'web';

if (native) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
    }),
  });
}

export async function askPermission(): Promise<boolean> {
  if (!native) return true;

  const lang = await saved.lang();

  if (Platform.OS === 'android') {
    // Android 13+: ruxsat oynasi chiqishi uchun avval kanal yaratilgan bo'lishi kerak
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: TEXTS[lang].channel,
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
    });
  }

  const current = await Notifications.getPermissionsAsync();
  return current.granted || (current.canAskAgain && (await Notifications.requestPermissionsAsync()).granted);
}

export async function hasPermission(): Promise<boolean> {
  return !native || (await Notifications.getPermissionsAsync()).granted;
}

async function show(title: string, body: string, at?: number) {
  await Notifications.scheduleNotificationAsync({
    content: { title, body, sound: true },
    trigger: at
      ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: CHANNEL }
      : Platform.OS === 'android' ? { channelId: CHANNEL } : null,
  });
}

export async function testReminder() {
  if (!native) return;
  const t = TEXTS[await saved.lang()];
  await show(t.nTest, t.nTestBody, Date.now() + 5000);
}

let planning: Promise<void> = Promise.resolve();

/** Eski rejani o'chirib, joriy jadval bo'yicha qaytadan tuzadi. Ketma-ket chaqiruvlar navbat bilan bajariladi. */
export function reschedule(state: State | null): Promise<void> {
  if (!native) return Promise.resolve();

  planning = planning.catch(() => {}).then(async () => {
    const settings = await saved.settings();
    const lang = await saved.lang();
    const t = TEXTS[lang];
    await Notifications.cancelAllScheduledNotificationsAsync();

    if (!state || !(await hasPermission())) return;

    const now = Date.now();
    const lessons = planReminders(state, settings, now, t);
    const tasks = alerts(await saved.tasks().catch(() => []), now, lang);
    for (const item of [...lessons, ...tasks].sort((a,b) => a.at-b.at).slice(0, 60)) await show(item.title, item.body, item.at);
  });

  return planning;
}

/** Yangi o'zgarishlarni bir marta xabar qiladi. notify=false — talaba dasturning o'zida ko'rib turibdi. */
export async function handleChanges(state: State, notify: boolean) {
  const last = await saved.lastChange();
  const newest = Math.max(last ?? 0, ...state.changes.map((change) => change.id));
  const fresh = last === null ? [] : state.changes.filter((change) => change.id > last);

  if (newest !== last) await saved.setLastChange(newest);

  if (!native || !notify || !fresh.length || !(await saved.settings()).changes) return;

  const t = TEXTS[await saved.lang()];
  const body = changeText([...fresh].reverse(), Date.now(), t);
  if (body) await show(t.nChanged, body);
}

/** Admin javobi haqida bir marta xabar beradi. */
export async function handleMessages(state: State, notify: boolean) {
  const { unread, last } = state.messages ?? { unread: 0, last: 0 };
  if (!unread || last <= (await saved.lastMessage())) return;

  await saved.setLastMessage(last);
  if (!native || !notify) return;

  const t = TEXTS[await saved.lang()];
  await show(t.nReply, t.nReplyBody);
}

/** Admin telefonida: talaba yangi savol yozgan bo'lsa, bir marta xabar beradi. */
export async function handleAdmin(state: State, notify: boolean) {
  const { waiting, last } = state.admin ?? { waiting: 0, last: 0 };
  if (!waiting || last <= (await saved.lastAdmin())) return;

  await saved.setLastAdmin(last);
  if (native && notify) await show('Talabadan yangi xabar', `Javob kutayotganlar: ${waiting}`);
}

let pulling: Promise<unknown> = Promise.resolve();
let onState: ((state: State, key: string) => void) | null = null;

/** Dastur ochiq turganda push kelsa, ekran ham yangilanadi. */
export function whenPulled(listener: typeof onState) {
  onState = listener;
}

/** Saytga bormaydi: serverdagi tayyor holatni oladi, xabarlarni ko'rsatadi va eslatmalarni qayta rejalashtiradi. */
function pull(): Promise<void> {
  // Navbat bilan: push va davriy tekshirish bir vaqtga to'g'ri kelsa, bitta xabar ikki marta chiqmasin
  const next = pulling.catch(() => {}).then(async () => {
    const key = await token.get();
    if (!key || (await saved.demo())) return;

    const state = await api.state(false, await saved.lang(), 25);
    if ((await token.get()) !== key) return; // shu orada hisobdan chiqildi

    await saved.setState(state);
    await handleChanges(state, true);
    await handleMessages(state, true);
    await handleAdmin(state, true);
    await reschedule(state);
    onState?.(state, key);
  });
  pulling = next;
  return next;
}

if (native) {
  // Dastur yopiq turganda (Android buni 15 daqiqadan tez-tez ishlatmaydi va batareya tejashda kechiktirishi mumkin)
  TaskManager.defineTask(TASK, async () => {
    try {
      await pull();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (error) {
      if (error instanceof ApiError) return BackgroundTask.BackgroundTaskResult.Success; // internet yo'q: keyingi safar
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });

  // Push: serverda yangilik bor. Xabarning o'zida matn yo'q
  TaskManager.defineTask(PUSH_TASK, async () => {
    try {
      await pull();
    } catch {
      // internet yo'q: davriy tekshirish keyinroq oladi
    }
  });
}

/** Shu telefonning Firebase manzilini serverga beradi. Firebase yoki Google xizmatlari bo'lmasa, dastur pushsiz ishlayveradi. */
export async function startPush() {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.registerTaskAsync(PUSH_TASK);
    const { data } = await Notifications.getDevicePushTokenAsync();
    if (typeof data === 'string' && (await token.get())) await api.push(data);
  } catch (error) {
    console.warn('Push yoqilmadi', error);
  }
}

/** Google manzilni almashtirsa, yangisi yuboriladi. */
export function watchPushToken(): () => void {
  if (Platform.OS !== 'android') return () => {};
  const subscription = Notifications.addPushTokenListener(({ data }) => {
    token.get().then((key) => (key && typeof data === 'string' ? api.push(data) : null)).catch(() => {});
  });
  return () => subscription.remove();
}

export async function startBackground() {
  if (!native) return;
  try {
    await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 30 });
  } catch (error) {
    console.warn('Fonda tekshirish yoqilmadi', error);
  }
}

export async function stopBackground() {
  if (!native) return;
  try {
    if (await TaskManager.isTaskRegisteredAsync(TASK)) await BackgroundTask.unregisterTaskAsync(TASK);
  } catch {
    // ro'yxatdan o'tmagan bo'lsa — muammo emas
  }
}
