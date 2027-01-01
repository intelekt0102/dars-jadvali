import { Onest_400Regular } from '@expo-google-fonts/onest/400Regular';
import { Onest_500Medium } from '@expo-google-fonts/onest/500Medium';
import { Onest_600SemiBold } from '@expo-google-fonts/onest/600SemiBold';
import { Onest_700Bold } from '@expo-google-fonts/onest/700Bold';
import { Onest_800ExtraBold } from '@expo-google-fonts/onest/800ExtraBold';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, Linking, Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { writes } from './src/session';
import { AdminCodeScreen, AdminScreen } from './src/admin';
import { Planner, Summary } from './src/PlannerScreen';
import type { Task } from './src/planner';
import { demoResults, demoState } from './src/demo';
import { askPermission, handleAdmin, handleChanges, handleMessages, hasPermission, reschedule, rescheduleCurrent, startBackground, startPush, stopBackground, testReminder, watchInbox, watchPushToken, whenPulled } from './src/notify';
import { LoginScreen, PremiumScreen, ResultsScreen, SettingsScreen, SupportScreen, TodayScreen, WeekScreen } from './src/screens';
import { api, ApiError, DEFAULT_SETTINGS, saved, token } from './src/store';
import { TEXTS } from './src/texts';
import { checkUpdate } from './src/update';
import type { ChatMessage, Lang, Results, Settings, Site, State } from './src/types';
import { C, Icon, T } from './src/ui';
import { addWidget, canOfferWidget, hasWidget } from './src/widget';

type Tab = 'list' | 'today' | 'week' | 'results' | 'settings';

const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : 'other');

export default function App() {
  const [fonts, fontError] = useFonts({ Onest_400Regular, Onest_500Medium, Onest_600SemiBold, Onest_700Bold, Onest_800ExtraBold });
  const [ready, setReady] = useState(false);
  const [lang, setLangState] = useState<Lang>('uz');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [state, setState] = useState<State | null>(null);
  const [results, setResults] = useState<Results | null>(null);
  const [demo, setDemo] = useState(false);
  const [tab, setTab] = useState<Tab>('today');
  const [premiumOpen, setPremiumOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [admin, setAdmin] = useState<'code' | 'panel' | null>(null);
  const [adding, setAdding] = useState<Site | null>(null);
  const [busy, setBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [resultsBusy, setResultsBusy] = useState(false);
  const [resultsError, setResultsError] = useState<string | null>(null);
  const [allowed, setAllowed] = useState(true);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [storageError, setStorageError] = useState(false);
  const [now, setNow] = useState(Date.now());

  const t = TEXTS[lang];
  const { width } = useWindowDimensions();
  const compact = width < 380;
  const live = useRef({ demo, lang, signedIn: false, syncing: false, last: 0, closing: false, loggingIn: false, resultId: 0, get session() { return writes.current; } });
  live.current.demo = demo;
  live.current.lang = lang;
  live.current.signedIn = !!state;

  const confirm = (title: string, text: string, action: () => void) => {
    if (Platform.OS === 'web') { if (window.confirm(`${title}\n${text}`)) action(); return; }
    Alert.alert(title, text, [{ text: t.no, style: 'cancel' }, { text: t.yes, style: 'destructive', onPress: action }]);
  };
  const info = (text: string) => (Platform.OS === 'web' ? window.alert(text) : Alert.alert('', text, [{ text: t.ok }]));

  const leave = useCallback(async (error: string | null, erasePlan = false) => {
    const ref = live.current;
    if (ref.closing) return;
    ref.closing = true;
    ref.last = 0;
    ref.resultId++;
    ref.syncing = false;
    setRefreshing(false); setResultsBusy(false); setResultsError(null);
    try {
      await writes.reset(async () => {
        const released = await saved.clear(erasePlan);
        if (erasePlan && !released) {
          const warning = ref.lang === 'uz' ? 'Telefondagi Reja o‘chirilganini tasdiqlab bo‘lmadi.'
            : 'Не удалось подтвердить удаление плана с телефона.';
          if (Platform.OS === 'web') window.alert(warning);
          else Alert.alert(warning);
        }
      });
    } catch {
      ref.closing = false;
      Alert.alert(TEXTS[ref.lang].errors.other);
      return;
    }
    await reschedule(null).catch(() => {});
    await stopBackground();
    setState(null); setResults(null); setDemo(false); setAdding(null); setPremiumOpen(false); setSupportOpen(false); setAdmin(null); setTab('today'); setOffline(false);
    setTasks([]); setStorageError(false);
    setLoginError(error);
    ref.closing = false;
  }, []);

  const accept = useCallback((next: State) => writes.run(async () => {
    setState(next);
    await saved.setState(next);
    await handleChanges(next, false);
    await handleMessages(next, false).catch(() => {});
    await handleAdmin(next, false);
    await reschedule(next).catch(() => {});
  }), []);

  /** Ochilganda, dasturga qaytilganda va pastga tortilganda: saytni qayta tekshiradi. */
  const sync = useCallback(async (force: boolean) => {
    const ref = live.current;
    if (ref.syncing || ref.closing || ref.loggingIn || !ref.signedIn) return;
    if (!force && Date.now() - ref.last < 60_000) return;

    if (ref.demo) {
      const next = demoState(Date.now(), ref.lang);
      setState(next);
      await reschedule(next).catch(() => {});
      return;
    }

    ref.syncing = true;
    const session = ref.session;
    setRefreshing(true);

    try {
      // Sayt band bo'lsa, server saqlangan jadvalni darhol beradi; yangisi tayyor bo'lguncha qayta so'raymiz
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const next = await api.state(true, ref.lang);
        if (session !== ref.session) return;   // shu orada hisobdan chiqildi
        ref.last = Date.now();
        setOffline(false);
        await accept(next);
        if (!next.pending) break;
        await new Promise((resolve) => setTimeout(resolve, 2000));
        if (session !== ref.session) return;
      }
    } catch (error) {
      if (session !== ref.session) return;
      if (codeOf(error) === 'signed_out') await leave('signed_out');
      else setOffline(codeOf(error) === 'offline');
    } finally {
      if (ref.session === session) { ref.syncing = false; setRefreshing(false); }
    }
  }, [accept, leave]);

  const loadResults = useCallback(async (force: boolean) => {
    if (live.current.demo) { setResults(demoResults(Date.now(), live.current.lang)); return; }

    if (live.current.closing) return;
    const session = live.current.session;
    const id = ++live.current.resultId;
    setResultsBusy(true); setResultsError(null);

    try {
      const next = await api.results(force);
      await writes.run(async () => {
        if (id !== live.current.resultId) return;
        setResults(next);
        await saved.setResults(next);
      }, session);
    } catch (error) {
      if (session !== live.current.session || id !== live.current.resultId) return;
      if (codeOf(error) === 'signed_out') await leave('signed_out');
      else setResultsError(codeOf(error));
    } finally {
      if (id === live.current.resultId) setResultsBusy(false);
    }
  }, [leave]);

  // Birinchi ochilish: avval saqlangan jadval ko'rinadi
  useEffect(() => {
    (async () => {
      const [language, options, isDemo, key, old, oldResults] = await Promise.all([
        saved.lang(), saved.settings(), saved.demo(), token.get(), saved.state(), saved.results(),
      ]);
      if (isDemo || (key && old)) {
        try { setTasks(await saved.tasks()); } catch { setStorageError(true); }
      }
      setLangState(language); setSettings(options); setDemo(isDemo);
      if (isDemo) setState(demoState(Date.now(), language));
      else if (key && old) { setState(old); if (old.sites.some(s => s.site === 'uz')) setResults(oldResults); }
      setAllowed(await hasPermission());
      setReady(true);
    })().catch(() => setReady(true));
  }, []);

  useEffect(() => { if (ready) checkUpdate(); }, [ready]);

  const signedIn = !!state;
  const full = !state || !!adding;

  useEffect(() => {
    if (!ready || !signedIn) return;
    sync(false);
    if (!live.current.demo) { startBackground(); startPush(); }
  }, [ready, signedIn, sync]);

  useEffect(() => {
    if (!ready) return;
    return watchInbox(() => {
      const ref = live.current;
      if (!ref.signedIn || ref.closing || ref.demo || ref.loggingIn) return;
      setAdding(null);
      setPremiumOpen(false);
      setAdmin(null);
      setSupportOpen(true);
    });
  }, [ready]);

  // Android vidjetni o'zi qo'ydirmaydi: hisobga kirilgach bir marta taklif qilamiz, qolganini telefonning o'zi so'raydi
  const paid = !!state?.premium;
  useEffect(() => {
    if (!ready || !signedIn || !paid || demo || full || !canOfferWidget()) return;
    let cancelled = false;
    const session = live.current.session;
    const outdated = () => cancelled || live.current.closing || live.current.session !== session;
    const timer = setTimeout(async () => {
      if (await saved.widgetAsked().catch(() => true) || outdated()) return;
      if (!canOfferWidget()) return;
      Alert.alert(t.widgetAdd, t.widgetAsk, [
        { text: t.widgetLater, style: 'cancel' },
        { text: t.yes, onPress: () => { if (!outdated() && !addWidget()) info(Platform.OS === 'ios' ? t.widgetHowIphone : t.widgetHow); } },
      ]);
      await saved.setWidgetAsked().catch(() => undefined);
    }, 2500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [ready, signedIn, paid, demo, full, t]);

  useEffect(() => {
    whenPulled((next) => { if (live.current.signedIn && !live.current.demo && !live.current.closing) setState(next); });
    const stop = watchPushToken();
    return () => { whenPulled(null); stop(); };
  }, []);

  useEffect(() => {
    // Align ticks to the clock so a lesson at 17:30 switches status at 17:30:00.
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      timer = setTimeout(tick, 15_000 - time % 15_000);
    };
    tick();
    const subscription = AppState.addEventListener('change', (status) => {
      if (status !== 'active') return;
      setNow(Date.now());
      hasPermission().then(setAllowed);
      checkUpdate();
      sync(false);
      if (live.current.signedIn && !live.current.demo) startPush();   // oldin ulana olmagan bo'lsa
    });
    return () => { clearTimeout(timer); subscription.remove(); };
  }, [sync]);

  const premium = !!state?.premium;
  const hasUz = !!state?.sites.some((site) => site.site === 'uz');

  useEffect(() => {
    if (tab === 'results' && premium && hasUz) loadResults(false);
  }, [tab, premium, hasUz, demo, loadResults]);

  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (live.current.loggingIn || live.current.closing) return true;
      if (admin === 'panel') return false;      // panel ichida o'zi orqaga qaytadi
      if (admin) setAdmin(null);
      else if (premiumOpen) setPremiumOpen(false);
      else if (supportOpen) setSupportOpen(false);
      else if (adding) setAdding(null);
      else if (state && tab !== 'today') setTab('today');
      else return false;
      return true;
    });
    return () => handler.remove();
  }, [admin, premiumOpen, supportOpen, adding, state, tab]);

  /** Suhbat ochilganda javoblar o'qilgan bo'ladi: belgi ham o'chadi. */
  const chat = useCallback(async (request: Promise<{ messages: ChatMessage[] }>) => {
    const session = live.current.session;
    try {
      const { messages } = await request;
      if (session === live.current.session) {
        const last = Math.max(0, ...messages.map((message) => message.id));
        if (last) await writes.run(() => saved.setLastMessage(last), session);
        if (live.current.session !== session) return [];
        setState((old) => (old?.messages?.unread ? { ...old, messages: { unread: 0, last } } : old));
      }
      return messages;
    } catch (error) {
      if (session === live.current.session && codeOf(error) === 'signed_out') await leave('signed_out');
      throw error;
    }
  }, [leave]);
  const loadChat = useCallback(() => chat(api.messages()), [chat]);
  const sendChat = useCallback((text: string) => chat(api.sendMessage(text)), [chat]);

  const login = async (site: Site, username: string, password: string) => {
    if (busy || live.current.loggingIn || live.current.closing) return;
    if (!username.trim() || !password) { setLoginError('empty'); return; }
    const ref = live.current;
    const session = ref.session;
    ref.loggingIn = true;
    setBusy(true); setLoginError(null);

    try {
      // A login from the initial screen must not attach to an orphaned session.
      const answer = await api.login(site, username.trim(), password, lang, !!adding);
      if (session !== ref.session || ref.closing) return;
      const loginWrite = writes.reset(async () => {
        if (!adding) {
          await saved.clear();
          const items = await saved.selectPlan(site, username);
          setTasks(items ?? []);
          setStorageError(items === null);
        } else if (!(await saved.linkPlan(site, username))) {
          setTasks([]);
          setStorageError(true);
        }
        ref.resultId++;
        setResults(null); setResultsBusy(false); setResultsError(null);
        await saved.clearResults();
        await token.set(answer.token);
      });
      const loggedIn = ref.session;
      await loginWrite;
      if (loggedIn !== ref.session || ref.closing) return;
      ref.syncing = false; setRefreshing(false);
      live.current.last = Date.now();
      setDemo(false);
      setAllowed(await askPermission().catch(() => false));
      if (loggedIn !== ref.session || ref.closing) return;
      await accept(answer.state);
      setAdding(null);
      if (adding) startPush();   // ikkinchi sayt ulansa ham kirish kaliti yangilanadi
    } catch (error) {
      if (codeOf(error) === 'signed_out') await leave('signed_out');
      else setLoginError(codeOf(error));
    } finally {
      ref.loggingIn = false; setBusy(false);
    }
  };

  const startDemo = async () => {
    const ref = live.current;
    if (ref.loggingIn || ref.closing || ref.signedIn) return;
    ref.loggingIn = true;
    try {
      await writes.reset(async () => {
        await saved.clear();
        const items = await saved.startDemoPlan();
        setTasks(items ?? []);
        setStorageError(items === null);
      });
      setLoginError(null); setDemo(true);
      setAllowed(await askPermission().catch(() => false));
      const next = demoState(Date.now(), lang);
      setState(next);
      await reschedule(next).catch(() => {});
    } catch (error) { console.warn('Namuna ochilmadi', error); setLoginError('other'); }
    finally { ref.loggingIn = false; }
  };

  const screenSession = writes.current;
  const replan = () => rescheduleCurrent(screenSession, demo ? state : null);

  const toggleLang = async () => {
    const next: Lang = lang === 'uz' ? 'ru' : 'uz';
    setLangState(next);
    await saved.setLang(next);
    if (state) await replan().catch(() => {});
  };

  const changeSettings = async (next: Settings) => {
    setSettings(next);
    await saved.setSettings(next);
    await replan().catch(() => {});
  };

  const allow = async () => {
    const granted = await askPermission();
    if (screenSession !== writes.current || live.current.closing) return;
    setAllowed(granted);
    if (granted) await replan().catch(() => {});
    else Linking.openSettings().catch(() => {});
  };

  if (!ready || (!fonts && !fontError)) return <View style={{ flex: 1, backgroundColor: C.ground }} />;

  const saveTasks = async (next: Task[]) => {
    const session = live.current.session;
    if (live.current.closing || storageError) return;
    await writes.run(() => saved.setTasks(next), session);
    if (session !== live.current.session) return;
    setTasks(next);
    await replan().catch(() => info(lang === 'uz' ? 'Eslatma rejalashtirilmadi' : 'Не удалось настроить напоминание'));
  };
  const exitDemo = () => tasks.length ? confirm(t.demoExit, t.demoExitText, () => leave(null)) : leave(null);
  const logout = () => {
    const session = live.current.session;
    const finish = async (erase: boolean) => {
      if (session !== live.current.session) return;
      await api.logout().catch(() => {});
      if (session === live.current.session) await leave(null, erase);
    };
    if (Platform.OS === 'web') {
      if (window.confirm(t.logoutText)) void finish(window.confirm(t.erasePlan));
      return;
    }
    Alert.alert(state && state.sites.length > 1 ? t.logoutAll : t.logout, t.logoutText, [
      { text: t.no, style: 'cancel' },
      { text: t.erasePlan, style: 'destructive', onPress: () => finish(true) },
      { text: t.logout, onPress: () => finish(false) },
    ]);
  };
  const tabs: [Tab, string][] = [['today', t.tabToday], ['week', t.tabWeek], ['list', lang === 'uz' ? 'Reja' : 'План'], ['results', t.tabResults], ['settings', t.tabSettings]];
  const common = state && { t, lang, state, now, refreshing, onRefresh: () => sync(true) };

  return (
    <SafeAreaProvider>
      <StatusBar style={premiumOpen ? 'light' : 'dark'} />
      <SafeAreaView style={{ flex: 1, backgroundColor: premiumOpen ? C.deep : full ? '#FFFFFF' : C.ground }} edges={['top', 'left', 'right']}>
        {full ? (
          <SafeAreaView edges={['bottom']} style={{ flex: 1 }}>
            <LoginScreen key={adding ?? 'first'} t={t} adding={adding} relogin={!!state?.sites.some((site) => site.site === adding)} busy={busy} error={loginError} clearError={() => setLoginError(null)} onLogin={login} onDemo={startDemo} onBack={() => { if (live.current.loggingIn) return; setAdding(null); setLoginError(null); }} onLang={toggleLang} />
          </SafeAreaView>
        ) : premiumOpen ? (
          <SafeAreaView edges={['bottom']} style={{ flex: 1 }}>
            <PremiumScreen t={t} state={state} now={now} onClose={() => setPremiumOpen(false)} onPay={() => info(t.paymentUnavailable)} />
          </SafeAreaView>
        ) : admin ? (
          <SafeAreaView edges={['bottom']} style={{ flex: 1 }}>
            {admin === 'code' ? <AdminCodeScreen onClose={() => setAdmin(null)} onDone={() => { setAdmin('panel'); sync(true); }} />
              : <AdminScreen confirm={confirm} onClose={() => { setAdmin(null); sync(true); }} onLeft={() => { setAdmin(null); sync(true); }} />}
          </SafeAreaView>
        ) : supportOpen ? (
          <SafeAreaView edges={['bottom']} style={{ flex: 1 }}>
            <SupportScreen t={t} load={loadChat} send={sendChat} errorCode={codeOf} onClose={() => setSupportOpen(false)} />
          </SafeAreaView>
        ) : (
          <>
            <View style={{ flex: 1 }}>
              {tab === 'today' && common ? <TodayScreen {...common} summary={<Summary {...{tasks, now, lang}} open={() => setTab('list')} />} offline={offline} demo={demo} onExitDemo={exitDemo} onRelogin={(site) => { setLoginError(null); setAdding(site); }} /> : null}
              {tab === 'list' ? <Planner {...{tasks, now, lang, state, allowed, storageError, demo}} save={saveTasks} allow={allow} /> : null}
              {tab === 'week' && common ? <WeekScreen {...common} /> : null}
              {tab === 'results' ? <ResultsScreen demo={demo} t={t} lang={lang} state={state} now={now} results={results} busy={resultsBusy} error={resultsError} onRefresh={() => loadResults(true)} onPremium={() => setPremiumOpen(true)} /> : null}
              {tab === 'settings' ? (
                <SettingsScreen
                  t={t} state={state} now={now} settings={settings} allowed={allowed} demo={demo}
                  onSettings={changeSettings} onAllow={allow}
                  onTest={async () => { if (!(await askPermission())) { setAllowed(false); return; } await testReminder(); info(t.testSent); }}
                  onWidget={hasWidget ? () => { if (!addWidget()) info(Platform.OS === 'ios' ? t.widgetHowIphone : t.widgetHow); } : null}
                  onPremium={() => setPremiumOpen(true)}
                  onSupport={() => setSupportOpen(true)}
                  onAdmin={() => setAdmin('panel')}
                  onAdminCode={() => setAdmin(state.admin ? 'panel' : 'code')}
                  onConnect={(site) => { setLoginError(null); setAdding(site); }}
                  onDisconnect={(site) => confirm(t.disconnect, t.disconnectText, async () => {
                    const ref = live.current;
                    const session = ref.session;
                    try {
                      const next = await api.removeSite(site);
                      if (session !== ref.session || ref.closing) return;
                      await writes.reset(async () => {
                        if (!(await saved.unlinkPlan(site))) {
                          setTasks([]);
                          setStorageError(true);
                        }
                        if (site === 'uz') {
                          ref.resultId++;
                          setResults(null); setResultsBusy(false); setResultsError(null);
                          await saved.clearResults();
                        }
                      });
                      ref.syncing = false; setRefreshing(false);
                      if (!ref.closing) await accept(next);
                    } catch (error) { info(t.errors[codeOf(error)] ?? t.errors.other); }
                  })}
                  onLang={toggleLang}
                  onLogout={demo ? exitDemo : logout}
                  onDelete={() => confirm(t.deleteAccount, t.deleteText, async () => {
                    // Serverda o'chmagan bo'lsa, «o'chirildi» deb ko'rsatilmaydi
                    try { await api.removeAccount(); await leave(null, true); } catch (error) { info(t.errors[codeOf(error)] ?? t.errors.other); }
                  })}
                />
              ) : null}
            </View>
            <SafeAreaView edges={['bottom']} style={{ backgroundColor: C.card, borderTopWidth: 1, borderTopColor: '#DEE4E9' }}>
              <View accessibilityRole="tablist" style={{ flexDirection: 'row', paddingHorizontal: compact ? 2 : 8, paddingVertical: 6 }}>
                {tabs.map(([key, title]) => {
                  const on = key === tab;
                  return (
                    <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={title} onPress={() => setTab(key)} style={{ flex: compact && (key === 'settings' || key === 'results') ? 1.45 : 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                      {key === 'settings' && (state.messages?.unread || state.admin?.waiting) ? <View style={{ position: 'absolute', top: 5, right: '30%', width: 9, height: 9, borderRadius: 5, backgroundColor: C.red }} /> : null}
                      <Icon name={key} color={on ? C.green : C.soft} width={on ? 2.3 : 2} />
                      <T w={on ? 700 : 600} s={compact ? 11 : 12} adjustsFontSizeToFit c={on ? C.green : C.soft} numberOfLines={1}>{title}</T>
                    </Pressable>
                  );
                })}
              </View>
            </SafeAreaView>
          </>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
