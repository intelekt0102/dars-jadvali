import { writes } from './session';
// Eslatmalar. Dars eslatmalari telefonning o'zida oldindan rejalashtiriladi, shuning uchun internetsiz ham keladi.
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { alerts } from './planner';
import { changeText, nearest, planDiff, planReminders, planSince, TEST_ID } from './logic';
import { api, ApiError, saved, token } from './store';
import { TEXTS } from './texts';
import type { State } from './types';
import { updateWidget } from './widget';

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

/** id bir xil bo'lsa, xabar takrorlanmaydi: Android eskisining o'rniga qo'yadi. */
async function show(id: string, title: string, body: string, at?: number) {
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title, body, sound: true },
    trigger: at
      ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: CHANNEL }
      : Platform.OS === 'android' ? { channelId: CHANNEL } : null,
  });
}

export async function testReminder() {
  if (!native) return;
  const t = TEXTS[await saved.lang()];
  await show(TEST_ID, t.nTest, t.nTestBody, Date.now() + 5000);
}

// Ruxsat oynasi yoki sozlamani saqlash tugaguncha hisob va jadval almashishi mumkin.
export function rescheduleCurrent(session: number, demo: State | null) {
  return writes.run(async () => {
    const latest = demo ?? await saved.state();
    if (latest && session === writes.current) await reschedule(latest);
  }, session);
}

let planning: Promise<void> = Promise.resolve();

/** Telefondagi rejani joriy jadvalga moslaydi (faqat farqini). Ketma-ket chaqiruvlar navbat bilan bajariladi. */
export function reschedule(state: State | null): Promise<void> {
  if (!native) return Promise.resolve();

  planning = planning.catch(() => {}).then(async () => {
    const settings = await saved.settings();
    const lang = await saved.lang();
    const t = TEXTS[lang];
    updateWidget(state, lang); // bildirishnomaga ruxsat bo'lmasa ham

    if (!state || !(await hasPermission())) {
      await Notifications.cancelAllScheduledNotificationsAsync();
      return;
    }

    const now = Date.now();
    const lessons = planReminders(state, settings, now, t, planSince(now));
    let readable = true;
    const tasks = alerts(await saved.tasks().catch(() => { readable = false; return []; }), planSince(now), lang)
      .map((item) => ({ ...item, task: true }));
    const planned = nearest([...lessons, ...tasks], now, 60);
    const existing = (await Notifications.getAllScheduledNotificationsAsync()).map((item) => item.identifier);
    const { add, cancel } = planDiff(existing, planned, now, !readable);
    for (const item of add) await show(item.id, item.title, item.body, item.at);
    for (const id of cancel) await Notifications.cancelScheduledNotificationAsync(id);
  });

  return planning;
}

/** Yangi o'zgarishlarni bir marta xabar qiladi. notify=false — talaba dasturning o'zida ko'rib turibdi. */
export async function handleChanges(state: State, notify: boolean) {
  const last = await saved.lastChange();
  const newest = Math.max(last ?? 0, ...state.changes.map((change) => change.id));
  const fresh = last === null ? [] : state.changes.filter((change) => change.id > last);

  if (newest === last) return;

  if (native && notify && fresh.length && (await saved.settings()).changes) {
    const t = TEXTS[await saved.lang()];
    const body = changeText([...fresh].reverse(), Date.now(), t);
    if (body) await show(`change:${newest}`, t.nChanged, body);
  }

  // Ko'rsatilgandan KEYIN belgilanadi: Android ishni to'xtatib qo'ysa, xabar yo'qolmaydi, keyingi safar chiqadi
  await saved.setLastChange(newest);
}

/** Admin javobi haqida bir marta xabar beradi. */
export async function handleMessages(state: State, notify: boolean) {
  const inbox = state.messages;
  if (!inbox?.unread) return;
  const previous = await saved.lastMessage();
  if (inbox.last <= previous) return;

  const announcement = inbox.announcement ?? 0;
  if (native && (notify || announcement > previous) && await hasPermission()) {
    const t = TEXTS[await saved.lang()];
    if (announcement > previous) {
      const body = typeof inbox.preview === 'string' ? inbox.preview.trim() : '';
      await show('announcement', t.nAnnouncement, body || t.nReplyBody);
    }
    // Older servers only report last. Private replies always use generic text.
    if (notify && (inbox.reply ?? (announcement ? 0 : inbox.last)) > previous) {
      await show('reply', t.nReply, t.nReplyBody);
    }
  }

  await saved.setLastMessage(inbox.last);
}

export function watchInbox(open: () => void) {
  if (!native) return () => {};
  const receive = (response: Notifications.NotificationResponse | null) => {
    const id = response?.notification.request.identifier;
    if (id !== 'announcement' && id !== 'reply') return;
    Notifications.clearLastNotificationResponse();
    open();
  };
  const subscription = Notifications.addNotificationResponseReceivedListener(receive);
  receive(Notifications.getLastNotificationResponse());
  return () => subscription.remove();
}

/** Admin telefonida: talaba yangi savol yozgan bo'lsa, bir marta xabar beradi. */
export async function handleAdmin(state: State, notify: boolean) {
  const { waiting, last } = state.admin ?? { waiting: 0, last: 0 };
  if (!waiting || last <= (await saved.lastAdmin())) return;

  if (native && notify) await show('waiting', 'Talabadan yangi xabar', `Javob kutayotganlar: ${waiting}`);
  await saved.setLastAdmin(last);
}

let pulling: Promise<unknown> = Promise.resolve();
let sending: Promise<unknown> = Promise.resolve();
let pushKey: string | null = null; // manzil serverga muvaffaqiyatli berilgan kirish
let onState: ((state: State, key: string) => void) | null = null;

/** Dastur ochiq turganda push kelsa, ekran ham yangilanadi. */
export function whenPulled(listener: typeof onState) {
  onState = listener;
}

/** Saytga bormaydi: serverdagi tayyor holatni oladi, xabarlarni ko'rsatadi va eslatmalarni qayta rejalashtiradi. */
function pull(deadline?: number): Promise<void> {
  // Navbat bilan: push va davriy tekshirish bir vaqtga to'g'ri kelsa, bitta xabar ikki marta chiqmasin
  const epoch = writes.current;
  const next = pulling.catch(() => {}).then(async () => {
    const key = await token.get();
    if (!key || (await saved.demo())) return;

    const lang = await saved.lang();
    // Queueing behind another refresh also spends the iOS background budget.
    const seconds = deadline === undefined ? 25 : Math.min(8, Math.floor((deadline - Date.now()) / 1000));
    if (seconds < 1 || epoch !== writes.current) return;
    const state = await api.state(false, lang, seconds);
    await writes.run(async () => {
      if ((await token.get()) !== key || await saved.demo()) return;
      await saved.setState(state);
      onState?.(state, key);
      const errors: unknown[] = [];
      for (const step of [() => reschedule(state), () => handleChanges(state, true),
        () => handleMessages(state, true), () => handleAdmin(state, true)]) {
        if (epoch !== writes.current) return;
        await step().catch((error) => errors.push(error));
      }
      if (errors.length) throw errors[0];
    }, epoch);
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
    // Telefon endigina uyg'ongan yoki server yangilanayotgan bo'lishi mumkin: ikki marta qayta uriniladi
    const deadline = Platform.OS === 'ios' ? Date.now() + 24_000 : undefined;
    for (const wait of deadline ? [1000, 2000, 0] : [3000, 8000, 0]) {
      try {
        await pull(deadline);
        return;
      } catch (error) {
        if (!wait || (deadline && Date.now() + wait + 1000 > deadline) || (error instanceof ApiError && error.code === 'signed_out')) return; // davriy tekshirish keyinroq oladi
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
  });
}

/** Navbat bilan: Google manzilni almashtirgan paytda eskisi kechikib kelib, yangisini bosib ketmasin. */
function sendPush(value: string) {
  // Server iPhone manzilini shu belgidan taniydi va Apple orqali yuboradi
  const next = sending.catch(() => {}).then(() => api.push(Platform.OS === 'ios' ? `ios:${value}` : value));
  sending = next;
  return next;
}

/** Shu telefonning push manzilini (Android — Firebase, iPhone — Apple) serverga beradi. Bo'lmasa, dastur pushsiz ishlayveradi. */
export async function startPush() {
  const key = native && !(await saved.demo()) ? await token.get() : null;
  if (!key || key === pushKey) return; // shu kirish uchun manzil allaqachon berilgan
  try {
    await Notifications.registerTaskAsync(PUSH_TASK);
    const { data } = await Notifications.getDevicePushTokenAsync();
    if (typeof data !== 'string' || (await token.get()) !== key) return;
    await sendPush(data);
    pushKey = key;
  } catch {
    console.warn('Push yoqilmadi'); // dasturga qaytilganda yana uriniladi
  }
}

/** Google manzilni almashtirsa, yangisi yuboriladi. */
export function watchPushToken(): () => void {
  if (!native) return () => {};
  const subscription = Notifications.addPushTokenListener(({ data }) => {
    pushKey = null;
    void (async () => {
      const key = await token.get();
      if (!key || typeof data !== 'string' || await saved.demo()) return;
      await sendPush(data);
      if (await token.get() === key) pushKey = key;
    })().catch(() => { pushKey = null; });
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
  pushKey = null;
  if (!native) return;
  try {
    if (await TaskManager.isTaskRegisteredAsync(TASK)) await BackgroundTask.unregisterTaskAsync(TASK);
  } catch {
    // ro'yxatdan o'tmagan bo'lsa — muammo emas
  }
}
