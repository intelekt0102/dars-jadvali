// Eslatmalar. Dars eslatmalari telefonning o'zida oldindan rejalashtiriladi, shuning uchun internetsiz ham keladi.
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { changeText, planReminders } from './logic';
import { api, ApiError, saved, token } from './store';
import { TEXTS } from './texts';
import type { State } from './types';

const CHANNEL = 'lessons';
const TASK = 'check-schedule';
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
    const t = TEXTS[await saved.lang()];
    await Notifications.cancelAllScheduledNotificationsAsync();

    if (!state || !(await hasPermission())) return;

    for (const item of planReminders(state, settings, Date.now(), t)) await show(item.title, item.body, item.at);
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

// Dastur yopiq turganda (Android buni 15 daqiqadan tez-tez ishlatmaydi va batareya tejashda kechiktirishi mumkin)
if (native) {
  TaskManager.defineTask(TASK, async () => {
    try {
      if ((await token.get()) && !(await saved.demo())) {
        const state = await api.state(false, await saved.lang(), 25);
        await saved.setState(state);
        await handleChanges(state, true);
        await reschedule(state);
      }
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (error) {
      if (error instanceof ApiError) return BackgroundTask.BackgroundTaskResult.Success; // internet yo'q: keyingi safar
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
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
