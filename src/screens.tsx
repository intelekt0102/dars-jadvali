import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';

import {
  selectedLesson, changeLines, clock, dateText, dayKey, dayTitle, daysBetween, focusLesson, mondayOf, rangeText, shiftDay, siteLink, STARTED_MINUTES, weekday,
} from './logic';
import { platformNotes } from './platformNotes';
import type { Texts } from './texts';
import type { ChatMessage, Lang, Lesson, Results, Settings, Site, State } from './types';
import { hasWidget } from './widget';
import { Button, C, Icon, NightScene, Segments, styles, subjectColors, subjectIcon, T } from './ui';

const PAD = 20;

function Title({ over, title, right }: { over?: string; title: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, paddingHorizontal: PAD, paddingTop: 14 }}>
      <View style={{ flexShrink: 1 }}>
        {over ? <T s={14} c={C.soft}>{over}</T> : null}
        <T w={800} s={31} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{ letterSpacing: -0.6 }}>{title}</T>
      </View>
      {right}
    </View>
  );
}

const siteName = (site: Site, t: Texts) => (site === 'uz' ? t.siteUz : t.siteRu);

function openSite(state: State, lesson: Lesson, lang: Lang) {
  Linking.openURL(siteLink(state, lesson.site, lang)).catch(() => {});
}

function Notes({ lines }: { lines: string[] }) {
  if (!lines.length) return null;
  return (
    <View style={{ borderRadius: 14, backgroundColor: '#FFF3D1', paddingHorizontal: 14, paddingVertical: 11, gap: 6 }}>
      {lines.map((line, i) => <T key={i} w={600} s={14} c="#5C4300">{line}</T>)}
    </View>
  );
}

/** Bitta dars: vaqti, fan belgisi va rangi, ustoz, qaysi platforma. */
function LessonCard({ lesson, colors, showSite, past }: { lesson: Lesson; colors: readonly [string, string]; showSite: boolean; past: boolean }) {
  return (
    <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, borderRadius: 18, backgroundColor: past ? '#F8FAFB' : C.card, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, paddingVertical: 11 }}>
      <View style={{ width: 47 }}>
        <T w={700} s={16} c={past ? C.soft : C.ink}>{lesson.time}</T>
        {lesson.end ? <T s={13} c={C.soft}>{clock(lesson.end)}</T> : null}
      </View>
      <View style={{ width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors[0] }}>
        <Icon name={subjectIcon(lesson.course || lesson.title)} color={colors[1]} size={22} />
      </View>
      <View style={{ flex: 1 }}>
        <T w={700} s={16} c={past ? C.soft : C.ink}>{lesson.title}</T>
        {lesson.teacher ? <T s={13} c={C.soft}>{lesson.teacher}</T> : null}
      </View>
      {showSite ? <View style={{ borderRadius: 9, backgroundColor: C.idle, paddingHorizontal: 8, paddingVertical: 4 }}><T w={700} s={12} c={C.soft}>{lesson.site.toUpperCase()}</T></View> : null}
    </View>
  );
}

// ---------- 1. Kirish ----------

export function LoginScreen({ t, adding, relogin, busy, error, clearError, onLogin, onDemo, onBack, onLang }: {
  t: Texts; adding: Site | null; relogin: boolean; busy: boolean; error: string | null;
  clearError: () => void; onLogin: (site: Site, username: string, password: string) => void; onDemo: () => void; onBack: () => void; onLang: () => void;
}) {
  const [chosen, setChosen] = useState<Site>('uz');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const site = adding ?? chosen;
  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    if (error) clearError();
  };
  const input = { height: 52, borderWidth: 1.5, borderColor: '#8E9BA7', borderRadius: 14, paddingHorizontal: 16, fontFamily: 'Onest_500Medium', fontSize: 16, color: C.ink, backgroundColor: '#FFFFFF' } as const;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#FFFFFF' }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: 24, paddingTop: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 44 }}>
          {adding ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t.back} onPress={onBack} style={{ width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' }}><Icon name="left" width={2.4} /></Pressable>
          ) : <View />}
          <Pressable accessibilityRole="button" onPress={onLang} style={{ minHeight: 44, justifyContent: 'center' }}>
            <T w={700} s={14} c={C.green}>{t.languageName === 'Русский' ? 'O‘zbekcha' : 'Русский'}</T>
          </Pressable>
        </View>
        <T w={800} s={32} accessibilityRole="header" style={{ letterSpacing: -0.7, marginTop: 8 }}>{!adding ? t.loginTitle : relogin ? t.reloginTitle : t.addSiteTitle}</T>
        {adding ? null : <T s={16} c="#435163" style={{ marginTop: 10 }}>{t.loginText}</T>}
        <View style={{ marginTop: 22 }}>
          {adding ? <T w={700} s={16}>{siteName(adding, t)}</T>
            : <Segments<Site> items={[['uz', t.siteUz], ['ru', t.siteRu]]} value={chosen} onChange={(next) => {
                if (next === chosen || busy) return;
                setChosen(next);
                setUsername('');
                setPassword('');
                setVisible(false);
                clearError();
              }} />}
          <T s={14} c={C.soft} style={{ marginTop: 8 }}>{site === 'uz' ? 'uz.do-kazankiu.ru' : 'do-kazankiu.ru'}</T>
        </View>

        <T w={600} s={14} style={{ marginTop: 18, marginBottom: 7 }}>{site === 'uz' ? t.email : t.login}</T>
        <TextInput
          accessibilityLabel={site === 'uz' ? t.email : t.login}
          key={site + '-user'} editable={!busy} value={username} onChangeText={edit(setUsername)} placeholder={site === 'uz' ? 'email@gmail.com' : t.loginHint} placeholderTextColor="#66727F"
          autoCapitalize="none" autoCorrect={false} autoComplete="username" keyboardType={site === 'uz' ? 'email-address' : 'default'} style={input}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <T w={600} s={14}>{t.password}</T>
          <Pressable accessibilityRole="button" onPress={() => setVisible(!visible)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <T w={600} s={14} c={C.green}>{visible ? t.hidePassword : t.showPassword}</T>
          </Pressable>
        </View>
        <TextInput
          accessibilityLabel={t.password}
          key={site + '-password'} editable={!busy} value={password} onChangeText={edit(setPassword)} placeholder={t.passwordHint} placeholderTextColor="#66727F" secureTextEntry={!visible}
          autoCapitalize="none" autoCorrect={false} autoComplete="current-password" style={input} onSubmitEditing={() => onLogin(site, username, password)}
        />
        {error ? <T w={600} s={14} c={C.red} accessibilityLiveRegion="polite" style={{ marginTop: 12 }}>{t.errors[error] ?? t.errors.other}</T> : null}
        <Button title={busy ? t.loginBusy : t.loginButton} busy={busy} onPress={() => onLogin(site, username, password)} style={{ marginTop: 18 }} />
        {adding ? null : <>
          <T w={600} s={14} c={C.green} style={{ textAlign: 'center', marginTop: 12 }}>{t.loginTrial}</T>
          <Button title={t.demoButton} bg="transparent" fg={C.ink} height={48} size={15} onPress={onDemo} />
        </>}
        <View style={{ flex: 1, minHeight: 14 }} />
        <View style={{ backgroundColor: C.ground, borderRadius: 16, padding: 16 }}><T s={13} c="#435163">{t.loginNote}</T></View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ---------- 2. Bugun ----------

type Common = { t: Texts; lang: Lang; state: State; now: number; refreshing: boolean; onRefresh: () => void };

export function TodayScreen({ summary, t, lang, state, now, refreshing, offline, demo, onRefresh, onExitDemo, onRelogin }: Common & {
  summary: React.ReactNode; offline: boolean; demo: boolean; onExitDemo: () => void; onRelogin: (site: Site) => void;
}) {
  const today = dayKey(now);
  const [picked, setPicked] = useState<string | null>(null);
  const strip = Array.from({ length: 7 }, (_, index) => shiftDay(mondayOf(picked ?? today), index));
  const selected = picked ?? today;
  const colors = useMemo(() => subjectColors(state.days), [state.days]);
  const byDate = new Map(state.days.map((day) => [day.date, day]));
  const day = byDate.get(selected);
  const focus = focusLesson(state.days, now);
  const oldest = state.sites.map((site) => site.updated).filter((x): x is string => !!x).sort()[0];
  // «Bugun» ochiq bo'lsa — yaqin kunlardagi hamma o'zgarishlar, boshqa kun tanlansa — faqat o'sha kunniki
  const changes = state.changes.filter((change) => (picked ? change.day === selected : change.day >= today)).slice(0, 3);

  let count: { big: string; small: string } | null = null;
  let focusDay = '';

  if (focus) {
    const minutes = Math.abs(Date.parse(focus.lesson.start) - now) / 60_000;
    const date = dayKey(Date.parse(focus.lesson.start));
    focusDay = date === today ? '' : `${dayTitle(date, today, t)}, `;
    if (focus.started) count = t.ago(Math.floor(minutes));
    else if (date === today) count = t.left(Math.floor(Math.ceil(minutes) / 60), Math.ceil(minutes) % 60);
  }

  return (
    <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.green]} tintColor={C.green} />} contentContainerStyle={{ paddingBottom: 24 }}>
      <Title
        over={`${t.days[weekday(selected)]}, ${dateText(selected, t)}`}
        title={selected === today ? t.today : selected === shiftDay(today, 1) ? t.tomorrow : t.days[weekday(selected)]}
        right={<T s={13} c={C.soft} style={{ paddingBottom: 5, flexShrink: 1, textAlign: 'right' }}>{refreshing ? t.updating : offline ? t.offlineSaved : oldest && !demo ? t.updatedAt(clock(oldest)) : ''}</T>}
      />

      {demo ? (
        <Pressable accessibilityRole="button" onPress={onExitDemo} style={{ marginHorizontal: PAD, marginTop: 12, borderRadius: 14, backgroundColor: '#DDE6F5', paddingHorizontal: 14, minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <T s={14} c="#17397F" style={{ flexShrink: 1 }}>{t.demo}</T><T w={700} s={14} c="#17397F">{t.demoExit}</T>
        </Pressable>
      ) : null}
      {state.sites.filter((site) => site.problem).map((site) => (
        <Pressable
          key={site.site} disabled={site.problem !== 'password'} accessibilityRole={site.problem === 'password' ? 'button' : undefined} onPress={() => onRelogin(site.site)}
          style={{ marginHorizontal: PAD, marginTop: 12, borderRadius: 14, backgroundColor: '#FBE0DC', padding: 14, flexDirection: 'row', gap: 10, alignItems: 'center' }}
        >
          <Icon name="alert" color="#7A1B12" size={20} width={2.2} />
          <T w={600} s={14} c="#7A1B12" style={{ flex: 1 }}>
            {site.problem === 'password' ? t.problemPassword(siteName(site.site, t))
              : t.problemDown(siteName(site.site, t), site.updated ? `${dateText(dayKey(Date.parse(site.updated)), t)}, ${clock(site.updated)}` : '—')}
          </T>
        </Pressable>
      ))}

      {selected === today ? <View style={{ marginHorizontal: PAD, marginTop: 14, borderRadius: 22, backgroundColor: C.deep, padding: 18, overflow: 'hidden', minHeight: focus ? 170 : 0 }}>
        {focus ? <>
          <NightScene />
          <View style={{ marginHorizontal: -18, marginTop: -18, marginBottom: 10, paddingHorizontal: 16, paddingVertical: 10,
            flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: focus.started ? '#FFCB66' : '#B5F2E1' }}>
            <Icon name={focus.started ? 'video' : 'today'} size={23} width={2.4} color={focus.started ? '#482700' : C.deep} />
            <T w={800} s={18} c={focus.started ? '#482700' : C.deep} accessibilityRole="header" accessibilityLiveRegion="polite"
              style={{ flexShrink: 1, letterSpacing: 0.4, textTransform: 'uppercase' }}>
              {focus.started ? t.nowLesson : t.nextLesson}
            </T>
          </View>
          <View style={{ width: '66%', flexGrow: 1 }}>
            <T w={700} s={21} c="#FFFFFF" numberOfLines={2} style={{ marginTop: 2 }}>{focus.lesson.title}</T>
            <T s={14} c="#D6EDE9" style={{ marginTop: 2 }}>{`${focusDay}${focus.lesson.time}${focus.lesson.teacher ? `, ${focus.lesson.teacher}` : ''}`}</T>
            {count ? <T w={700} s={16} c={C.gold} style={{ marginTop: 4 }}>{`${count.big} ${count.small}`}</T> : null}
          </View>
          <Button title={t.openSite} bg={focus.started ? '#FFCB66' : '#FFFFFF'} fg={focus.started ? '#482700' : C.deep} height={44} size={14} style={{ alignSelf: 'flex-start', marginTop: 12 }} onPress={() => openSite(state, focus.lesson, lang)} />
        </> : <T w={600} s={16} c="#FFFFFF">{t.noNext}</T>}
      </View> : null}

      {summary}
      <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 16, paddingTop: 16 }}>
        {strip.map((key, index) => {
          const on = key === selected;
          return (
            <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${t.days[index]}, ${dateText(key, t)}`} onPress={() => setPicked(key === today ? null : key)}
              style={{ flex: 1, minHeight: 62, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.ink : 'transparent' }}>
              <T s={12} c={on ? '#FFFFFF' : key === today ? C.green : C.ink}>{t.daysShort[index]}</T>
              <T w={700} s={17} c={on ? '#FFFFFF' : key === today ? C.green : C.ink}>{Number(key.slice(8))}</T>
              <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: byDate.get(key)?.lessons.length ? (on ? '#FFFFFF' : C.green) : 'transparent' }} />
            </Pressable>
          );
        })}
      </View>

      <View style={{ paddingHorizontal: PAD, paddingTop: 12, gap: 10 }}>
        {changes.flatMap((change) => changeLines(change, t).map((line, index) => (
          <View key={`${change.id}-${index}`} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', borderRadius: 14, backgroundColor: '#FFE9C7', paddingHorizontal: 14, paddingVertical: 11 }}>
            <Icon name="change" color="#6B3A00" size={18} width={2.2} /><T w={600} s={14} c="#6B3A00" style={{ flex: 1 }}>{change.day === selected ? line : `${dayTitle(change.day, today, t)}: ${line}`}</T>
          </View>
        )))}
        <Notes lines={platformNotes(state, day, t)} />
        {day?.lessons.length ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <T w={700} s={16}>{dayTitle(selected, today, t)}</T><T s={13} c={C.soft}>{t.lessonCount(day.lessons.length)}</T>
          </View>
        ) : null}
        {day?.lessons.map((lesson) => (
          <LessonCard key={lesson.id} lesson={lesson} colors={colors(lesson)} showSite={state.sites.length > 1}
            past={!!lesson.start && Date.parse(lesson.start) <= now && focus?.lesson.id !== lesson.id} />
        ))}
        {!demo && !day?.lessons.length ? (
          <View style={{ alignItems: 'center', paddingHorizontal: 8 }}>
            <T s={14} c={C.soft} style={{ textAlign: 'center', marginTop: 2 }}>{t.noLessonsText}</T>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

// ---------- 3. Hafta ----------

export function WeekScreen({ t, state, now, refreshing, onRefresh }: Common) {
  const [offset, setOffset] = useState(0);
  const [selection, setChosen] = useState<{ id: string; date: string } | null>(null);
  const [view, setView] = useState<'list' | 'grid'>('list');
  const [filter, setFilter] = useState<'all' | Site>('all');
  const both = state.sites.length > 1;
  const today = dayKey(now);
  const monday = shiftDay(mondayOf(today), offset * 7);
  const colors = useMemo(() => subjectColors(state.days), [state.days]);
  const all = Array.from({ length: 7 }, (_, index) => {
    const date = shiftDay(monday, index);
    const found = state.days.find((day) => day.date === date);
    return { date, notes: platformNotes(state, found, t, both ? filter : 'all'), lessons: (found?.lessons ?? []).filter((lesson) => !both || filter === 'all' || lesson.site === filter) };
  });
  const chosen = selectedLesson(all, selection);
  const days = all[6].lessons.length ? all : all.slice(0, 6);
  // Ro'yxat bugundan boshlanadi, o'tgan kunlar oxirida
  const busy = all.filter(day => day.lessons.length || day.notes.length);
  const grouped = new Map<string, string[]>();
  for (const day of all) for (const note of day.notes) {
    const dates = grouped.get(note) ?? [];
    dates.push(dateText(day.date, t));
    grouped.set(note, dates);
  }
  const summary = Array.from(grouped, ([note, dates]) => dates.length === 7
    ? note.replace(t.noLessons, t.weekEmpty).replace(t.noData, t.weekNoData) : dates.join(', ') + ' — ' + note);
  const emptyWeek = !all.some(day => day.lessons.length);
  const listed = [...busy.filter((day) => day.date >= today), ...busy.filter((day) => day.date < today)];
  const times = [...new Set(days.flatMap((day) => day.lessons.map((lesson) => lesson.time)))].sort();

  const arrow = (name: 'left' | 'right', label: string, value: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={offset === value} onPress={() => { setOffset(value); setChosen(null); }}
      style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', opacity: offset === value ? 0.4 : 1 }}><Icon name={name} size={20} width={2.4} /></Pressable>
  );

  return (
    <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.green]} tintColor={C.green} />} contentContainerStyle={{ flexGrow: 1, paddingBottom: 18 }}>
      <Title over={rangeText(monday, shiftDay(monday, 6), t)} title={offset ? t.nextWeek : t.thisWeek}
        right={<View style={{ flexDirection: 'row', gap: 8 }}>{arrow('left', t.prev, 0)}{arrow('right', t.next, 1)}</View>} />
      <View style={{ paddingHorizontal: PAD, paddingTop: 14, gap: 8, flexDirection: 'row' }}>
        <View style={{ flex: 1 }}>
          {both ? <Segments<'all' | Site> items={[['all', t.all], ['uz', 'UZ'], ['ru', 'RU']]} value={filter} onChange={(value) => { setFilter(value); setChosen(null); }} />
            : <Segments<'list' | 'grid'> items={[['list', t.viewList], ['grid', t.viewGrid]]} value={view} onChange={setView} />}
        </View>
        {both ? (
          <Pressable accessibilityRole="button" accessibilityLabel={view === 'list' ? t.viewGrid : t.viewList} onPress={() => setView(view === 'list' ? 'grid' : 'list')}
            style={{ width: 52, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card }}><Icon name={view === 'list' ? 'grid' : 'list'} size={22} /></Pressable>
        ) : null}
      </View>
      {emptyWeek ? (
        <View style={{ paddingHorizontal: PAD, paddingTop: 14 }}><Notes lines={summary} /></View>
      ) : view === 'list' ? (
        <View style={{ paddingHorizontal: PAD, paddingTop: 6 }}>
          {listed.map((day, index) => (
            <View key={day.date} style={{ gap: 8, paddingTop: 14 }}>
              {day.date < today && (index === 0 || listed[index - 1].date >= today) ? <T w={700} s={13} c={C.soft} style={{ borderTopWidth: 1, borderTopColor: '#D5DDE3', paddingTop: 12 }}>{t.pastDays}</T> : null}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
                <T w={700} s={16} c={day.date === today ? C.green : C.ink} style={{ flexShrink: 1 }}>{day.date === today ? `${t.today}, ${dateText(day.date, t)}` : `${t.days[weekday(day.date)]}, ${dateText(day.date, t)}`}</T>
                {day.lessons.length ? <T s={13} c={C.soft}>{t.lessonCount(day.lessons.length)}</T> : null}
              </View>
              <Notes lines={day.notes} />
              {day.lessons.map((lesson) => (
                <LessonCard key={lesson.id} lesson={lesson} colors={colors(lesson)} showSite={both}
                  past={!!lesson.start && (lesson.end ? Date.parse(lesson.end) : Date.parse(lesson.start) + STARTED_MINUTES * 60_000) <= now} />
              ))}
            </View>
          ))}
        </View>
      ) : <>
      {chosen ? (
        <View style={{ marginHorizontal: PAD, marginTop: 10, borderRadius: 16, padding: 14, backgroundColor: colors(chosen.lesson)[0] }}>
          <T s={13} c={colors(chosen.lesson)[1]}>{`${t.days[weekday(chosen.date)]}, ${dateText(chosen.date, t)}, ${chosen.lesson.time}`}</T>
          <T w={700} s={17} c={colors(chosen.lesson)[1]}>{chosen.lesson.title}</T>
          <T s={14} c={colors(chosen.lesson)[1]}>{[chosen.lesson.teacher, siteName(chosen.lesson.site, t)].filter(Boolean).join(', ')}</T>
        </View>
      ) : times.length ? <T s={13} c={C.soft} style={{ paddingHorizontal: PAD, paddingTop: 10 }}>{t.weekHint}</T> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator style={{ margin: 10, marginTop: 14, borderRadius: 20, backgroundColor: C.card }}
        contentContainerStyle={{ flexGrow: 1 }}>
      <View style={{ flexGrow: 1, minWidth: 58 + days.length * 60, padding: 8, paddingTop: 12 }}>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          <View style={{ width: 38 }} />
          {days.map((day, index) => {
            const on = day.date === today;
            return (
              <View key={day.date} style={{ flex: 1, alignItems: 'center', borderRadius: 11, paddingVertical: 4, backgroundColor: on ? C.ink : 'transparent' }}>
                <T s={12} c={on ? '#FFFFFF' : C.ink}>{t.daysShort[index]}</T><T w={700} s={15} c={on ? '#FFFFFF' : C.ink}>{Number(day.date.slice(8))}</T>
              </View>
            );
          })}
        </View>
        {times.map((time) => (
          <View key={time} style={{ flexGrow: 1, flexDirection: 'row', gap: 4, minHeight: 62, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 5, marginTop: 5 }}>
            <T w={600} s={12} c={C.soft} style={{ width: 38 }}>{time}</T>
            {days.map((day) => (
              <View key={day.date} style={{ flex: 1, gap: 3 }}>
                {day.lessons.filter((lesson) => lesson.time === time).map((lesson) => {
                  const [bg, fg] = colors(lesson);
                  return (
                    <Pressable key={lesson.id} accessibilityRole="button" accessibilityState={{ selected: chosen?.lesson.id === lesson.id }} accessibilityLabel={`${t.days[weekday(day.date)]}, ${time}, ${lesson.title}, ${siteName(lesson.site, t)}`} onPress={() => setChosen({ id: lesson.id, date: day.date })}
                      style={{ flex: 1, borderRadius: 9, backgroundColor: bg, paddingHorizontal: 2, paddingVertical: 5, borderWidth: 1.5, borderColor: chosen?.lesson.id === lesson.id ? fg : bg }}>
                      <T s={11} c={fg}>{time}</T>
                      <T w={700} s={11} c={fg} numberOfLines={3}>{lesson.course || lesson.title}</T>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        ))}
      </View>
      </ScrollView>
      <View style={{ paddingHorizontal: PAD, paddingTop: 10 }}><Notes lines={summary} /></View>
      </>}
    </ScrollView>
  );
}

// ---------- 4. Natijalar ----------

export function ResultsScreen({ demo, t, lang, state, now, results, busy, error, onRefresh, onPremium }: {
  demo: boolean; t: Texts; lang: Lang; state: State; now: number; results: Results | null; busy: boolean; error: string | null; onRefresh: () => void; onPremium: () => void;
}) {
  const [tab, setTab] = useState<'practical' | 'exams'>('practical');
  const today = dayKey(now);

  const message = (title: string, text?: string, button?: React.ReactNode) => (
    <View style={[styles.card, { padding: 22, gap: 8 }]}><T w={700} s={17}>{title}</T>{text ? <T s={14} c={C.soft}>{text}</T> : null}{button}</View>
  );

  const hasUz = state.sites.some(site => site.site === 'uz');
  const showUpdate = hasUz && state.premium && results;
  let body: React.ReactNode;

  if (!hasUz) body = message(t.resultsNoUz);
  else if (!state.premium) body = message(t.lockedTitle, t.lockedText, <Button title={t.lockedButton} onPress={onPremium} height={48} size={15} />);
  else if (!results) body = busy ? message(t.loading) : message(t.errors[error ?? 'other'] ?? t.errors.other, undefined, <Button title={t.retry} onPress={onRefresh} height={48} size={15} />);
  else if (tab === 'practical') {
    const data = results.practical;
    const need = data?.subjects.reduce((sum, subject) => sum + subject.need, 0) ?? 0;
    const end = data?.period.match(/(\d{2})\.(\d{2})\.(\d{4})\s*$/);

    body = !data ? message(t.resultsMissing, undefined, <Button title={t.retry} onPress={onRefresh} height={48} size={15} />) : !data.subjects.length && !data.attendance ? message(t.practicalNone) : <>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {data.attendance ? <View style={[styles.card, { flex: 1, paddingVertical: 14 }]}><T w={800} s={32}>{data.attendance.endsWith('%') ? data.attendance : `${data.attendance}%`}</T><T s={13} c={C.soft}>{t.attendance}</T></View> : null}
        <View style={{ flex: 1, borderRadius: 18, backgroundColor: need ? C.peach : '#D5F0E0', paddingHorizontal: 16, paddingVertical: 14 }}><T w={800} s={32} c={need ? C.peachInk : '#125035'}>{need}</T><T w={600} s={13} c={need ? C.peachInk : '#125035'}>{t.toPass}</T></View>
      </View>
      {end && need ? <T w={600} s={14}>{t.until(dateText(`${end[3]}-${end[2]}-${end[1]}`, t))}</T> : null}
      <View style={styles.card}>
        {data.subjects.map((subject, index) => (
          <View key={index} style={[{ paddingVertical: 12 }, index < data.subjects.length - 1 && styles.divider]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <T w={700} s={15} style={{ flex: 1 }}>{subject.name}</T><T w={600} s={14} c={subject.need ? C.orange : C.green}>{subject.need ? t.needMore(subject.need) : t.done}</T>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: C.line, marginTop: 7, overflow: 'hidden' }}>
              <View style={{ height: 8, borderRadius: 4, width: `${subject.target ? Math.min(100, Math.round((subject.done / subject.target) * 100)) : 100}%`, backgroundColor: subject.need ? C.orangeBar : C.green }} />
            </View>
            <T s={13} c={C.soft} style={{ marginTop: 5 }}>{t.doneOf(subject.target, subject.done)}{subject.need && subject.next ? `. ${t.nextPractical(subject.next)}` : ''}</T>
          </View>
        ))}
      </View>
    </>;
  } else {
    const next = results.deadlines?.filter((item) => item.to >= today).sort((a, b) => a.from.localeCompare(b.from))[0];
    const sections = results.exams?.filter((section) => section.items.length) ?? [];

    body = <>
      {next ? (
        <View style={{ borderRadius: 18, backgroundColor: C.deep, padding: 16 }}>
          <T s={13} c={C.mint}>{`${t.control(next.control)}, ${t.kinds[next.kind]}`}</T>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <T w={700} s={19} c="#FFFFFF">{rangeText(next.from, next.to, t)}</T><T w={600} s={15} c="#FFFFFF">{t.daysLeft(daysBetween(today, next.from))}</T>
          </View>
        </View>
      ) : null}
      {results.exams === null ? message(t.resultsMissing, undefined, <Button title={t.retry} onPress={onRefresh} height={48} size={15} />) : sections.length ? sections.map((section, index) => (
        <View key={index} style={{ gap: 8 }}>
          <T w={700} s={15}>{section.name}</T>
          <View style={styles.card}>
            {section.items.map((item, row) => (
              <View key={row} style={[styles.row, { paddingVertical: 10 }, row < section.items.length - 1 && styles.divider]}>
                <View style={{ flex: 1 }}><T w={700} s={15}>{item.name}</T><T s={13} c={C.soft}>{[item.need && t.needScore(item.need), item.state].filter(Boolean).join(', ')}</T></View>
                <T w={800} s={17} c={C.green}>{item.score}</T>
              </View>
            ))}
          </View>
        </View>
      )) : message(t.noExams)}
    </>;
  }

  return (
    <ScrollView refreshControl={hasUz && state.premium ? <RefreshControl refreshing={busy} onRefresh={onRefresh} colors={[C.green]} tintColor={C.green} /> : undefined} contentContainerStyle={{ paddingBottom: 24 }}>
      <Title title={t.resultsTitle} />
      <View style={{ paddingHorizontal: PAD, paddingTop: 8, gap: 12 }}>
        {hasUz ? <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 6,
              backgroundColor: '#D5F3EB', borderRadius: 16, maxWidth: '100%' }}>
              <Icon name="globe" color={C.deep} size={17} />
              <T w={700} s={14} c={C.deep} style={{ flexShrink: 1 }}>{t.siteUz}</T>
            </View>
            {demo ? <T w={700} s={13} c={C.green}>{t.sample}</T> : showUpdate ? <T s={13} c={C.soft}>{busy ? t.updating : t.updatedAt(clock(showUpdate.updated))}</T> : null}
          </View>
          <Segments<'practical' | 'exams'> items={[['practical', t.tabPractical], ['exams', t.tabExams]]} value={tab} onChange={setTab} />
        </> : null}
        {hasUz && results && state.premium && (results.problem || error) ? <T s={14} c="#795200">{t.resultsStale}</T> : null}
        {body}
        {hasUz ? <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 6 }}><T w={700} s={15}>{t.pagesTitle}</T><T s={13} c={C.soft}>{t.pagesNote}</T></View>
          <View style={[styles.card, { marginTop: -4 }]}>
            {t.pages.map(([path, title, icon], index) => (
              <Pressable key={path} accessibilityRole="link" onPress={() => Linking.openURL(`${siteLink(state, 'uz', lang).split('/').slice(0, 3).join('/')}/${lang}/profile/${path}`).catch(() => {})} style={[styles.row, index < t.pages.length - 1 && styles.divider]}>
                <Icon name={icon} color={C.green} size={22} /><T w={600} s={15} style={{ flex: 1 }}>{title}</T><Icon name="open" color={C.green} size={20} />
              </Pressable>
            ))}
          </View>
        </> : null}
      </View>
    </ScrollView>
  );
}

// ---------- 5. Sozlamalar ----------

function Switch({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress} style={{ paddingVertical: 6 }}>
      <View style={{ width: 52, height: 32, borderRadius: 16, padding: 3, backgroundColor: on ? C.green : '#7C8995', alignItems: on ? 'flex-end' : 'flex-start' }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF' }} />
      </View>
    </Pressable>
  );
}

export function premiumLine(state: State, now: number, t: Texts) {
  if (!state.premium || !state.until) return t.premiumOff;
  const days = Math.ceil((Date.parse(state.until) - now) / 86_400_000);
  return state.trial ? t.premiumTrial(Math.max(1, days)) : days > 3650 ? t.premiumForever : t.premiumUntil(dateText(dayKey(Date.parse(state.until)), t));
}

export function SettingsScreen({ t, state, now, settings, allowed, demo, onSettings, onAllow, onTest, onWidget, onPremium, onSupport, onAdmin, onAdminCode, onConnect, onDisconnect, onLang, onLogout, onDelete }: {
  t: Texts; state: State; now: number; settings: Settings; allowed: boolean; demo: boolean;
  onSettings: (value: Settings) => void; onAllow: () => void; onTest: () => void; onWidget: (() => void) | null; onPremium: () => void; onSupport: () => void; onAdmin: () => void; onAdminCode: () => void;
  onConnect: (site: Site) => void; onDisconnect: (site: Site) => void; onLang: () => void; onLogout: () => void; onDelete: () => void;
}) {
  const rows: ['started' | 'before' | 'changes' | 'morning', string, string, 'bell' | 'today' | 'change' | 'sun', boolean][] = [
    ['started', t.setStarted, t.hintStarted, 'bell', false], ['before', t.setBefore, t.hintBefore(settings.minutes), 'today', true],
    ['changes', t.setChanges, t.hintChanges, 'change', true], ['morning', t.setMorning, t.hintMorning, 'sun', true],
  ];
  const unread = state.messages?.unread ?? 0;
  const taps = useRef(0);
  const link = (title: string, onPress: () => void, color: string = C.green) => (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 44, justifyContent: 'center' }}><T w={700} s={14} c={color}>{title}</T></Pressable>
  );

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
      {/* Five taps open the existing admin code prompt. Demo has no admin entry. */}
      <Pressable accessible={false} disabled={demo} onPress={() => {
        if (!demo && ++taps.current >= 5) {
          taps.current = 0;
          onAdminCode();
        }
      }}>
        <Title title={t.settingsTitle} />
      </Pressable>
      <View style={{ paddingHorizontal: PAD, paddingTop: 14, gap: 14 }}>
        <Pressable accessibilityRole="button" onPress={onPremium} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderRadius: 18, backgroundColor: C.deep, paddingHorizontal: 18, paddingVertical: 14 }}>
          <Icon name="star" color={C.gold} size={24} />
          <View style={{ flex: 1, marginHorizontal: 14 }}><T w={700} s={17} c="#FFFFFF">{t.premium}</T><T s={13} c="#D6EDE9">{premiumLine(state, now, t)}</T></View><Icon name="right" color="#FFFFFF" size={20} width={2.4} />
        </Pressable>
        {state.admin && !demo ? (
          <Pressable accessibilityRole="button" onPress={onAdmin} style={[styles.card, styles.row, { minHeight: 64 }]}>
            <Icon name="grid" color={C.green} size={22} />
            <View style={{ flex: 1 }}><T w={700} s={16}>Admin panel</T><T s={13} w={state.admin.waiting ? 700 : 500} c={state.admin.waiting ? C.orange : C.soft}>{state.admin.waiting ? `${state.admin.waiting} kishi javob kutmoqda` : 'Talabalar, Premium, xabarlar'}</T></View>
            <Icon name="right" color={C.soft} size={20} width={2.4} />
          </Pressable>
        ) : null}
        {allowed ? null : (
          <Pressable accessibilityRole="button" onPress={onAllow} style={{ borderRadius: 14, backgroundColor: '#FBE0DC', padding: 14 }}><T w={600} s={14} c="#7A1B12">{t.noPermission}</T></Pressable>
        )}

        <T w={700} s={15}>{t.reminders}</T>
        <View style={[styles.card, { marginTop: -6 }]}>
          {rows.map(([key, title, hint, icon, paid]) => {
            const locked = paid && !state.premium;
            return (
              <View key={key} style={[styles.row, styles.divider]}>
                <Icon name={icon} color={C.green} size={22} />
                <View style={{ flex: 1, paddingVertical: 8 }}><T w={600} s={15}>{title}</T><T s={13} c={C.soft}>{locked ? t.premium : hint}</T></View>
                {locked ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`${title}: ${t.premium}`} onPress={onPremium} style={{ width: 52, height: 44, alignItems: 'flex-end', justifyContent: 'center' }}><Icon name="lock" color={C.green} size={22} /></Pressable>
                ) : <Switch on={settings[key]} label={title} onPress={() => onSettings({ ...settings, [key]: !settings[key] })} />}
              </View>
            );
          })}
          {state.premium && settings.before ? (
            <View style={[{ paddingVertical: 12 }, styles.divider]}>
              <T s={14} c={C.soft}>{t.minutesBefore}</T>
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                {[5, 10, 15, 30].map((minutes) => {
                  const on = settings.minutes === minutes;
                  return (
                    <Pressable key={minutes} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onSettings({ ...settings, minutes })} style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.ink : C.idle }}>
                      <T w={700} s={15} c={on ? '#FFFFFF' : C.ink}>{minutes}</T>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
          {link(t.testReminder, onTest)}
        </View>

        {onWidget ? (
          <Pressable accessibilityRole="button" onPress={state.premium ? onWidget : onPremium} style={[styles.card, styles.row, { minHeight: 64 }]}>
            <Icon name="grid" color={C.green} size={22} />
            <View style={{ flex: 1, paddingVertical: 10 }}><T w={600} s={15}>{t.widgetAdd}</T><T s={13} c={C.soft}>{state.premium ? `${t.widgetHint}. ${Platform.OS === 'ios' ? t.widgetHowIphone : t.widgetHow}` : t.premium}</T></View>
            <Icon name={state.premium ? 'right' : 'lock'} color={state.premium ? C.soft : C.green} size={20} width={2.4} />
          </Pressable>
        ) : null}

        {demo ? null : (
          <Pressable accessibilityRole="button" onPress={onSupport} style={[styles.card, styles.row, { minHeight: 64 }]}>
            <Icon name="chat" color={C.green} size={22} />
            <View style={{ flex: 1 }}><T w={600} s={15}>{t.support}</T><T s={13} w={unread ? 700 : 500} c={unread ? C.green : C.soft}>{unread ? t.supportNew(unread) : t.supportHint}</T></View>
            <Icon name="right" color={C.soft} size={20} width={2.4} />
          </Pressable>
        )}

        <T w={700} s={15}>{t.accounts}</T>
        <View style={[styles.card, { marginTop: -6 }]}>
          {(['uz', 'ru'] as Site[]).map((site) => {
            const info = state.sites.find((item) => item.site === site);
            return (
              <View key={site} style={[styles.row, styles.divider]}>
                <Icon name="globe" color={C.green} size={22} />
                <View style={{ flex: 1, paddingVertical: 8 }}><T w={600} s={15}>{siteName(site, t)}</T>{info ? <T s={13} c={C.soft}>{demo ? t.sample : info.group || t.connected}</T> : null}</View>
                {demo ? null : info ? (state.sites.length > 1 ? link(t.disconnect, () => onDisconnect(site), C.soft) : null) : link(t.connect, () => onConnect(site))}
              </View>
            );
          })}
          <View style={[styles.row, styles.divider]}><Icon name="letters" color={C.green} size={22} /><T w={600} s={15} style={{ flex: 1 }}>{t.language}</T>{link(t.languageName, onLang)}</View>
          {demo ? link(t.demoExit, onLogout) : <>
            <View style={styles.divider}>{link(state.sites.length > 1 ? t.logoutAll : t.logout, onLogout, C.ink)}</View>
            {link(t.deleteAccount, onDelete, C.red)}
          </>}
        </View>
      </View>
    </ScrollView>
  );
}

// ---------- 6. Admin bilan aloqa ----------

const CHAT_SECONDS = 10;

export function SupportScreen({ t, load, send, onClose, errorCode }: {
  t: Texts; load: () => Promise<ChatMessage[]>; send: (text: string) => Promise<ChatMessage[]>; onClose: () => void; errorCode: (error: unknown) => string;
}) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const alive = useRef(true);
  const sending = useRef(false);

  const refresh = useCallback(async (quiet: boolean) => {
    try {
      const next = await load();
      if (!alive.current || sending.current) return;
      setMessages(next); setError(null);
    } catch (problem) {
      if (alive.current && !quiet) setError(errorCode(problem));
    }
  }, [load, errorCode]);

  useEffect(() => {
    alive.current = true;
    refresh(false);
    const timer = setInterval(() => refresh(true), CHAT_SECONDS * 1000);
    return () => { alive.current = false; clearInterval(timer); };
  }, [refresh]);

  const submit = async () => {
    const body = text.trim();
    if (!body || sending.current) return;
    sending.current = true;
    setBusy(true); setError(null);
    try {
      const next = await send(body);
      if (alive.current) { setMessages(next); setText(''); }
    } catch (problem) {
      if (alive.current) setError(errorCode(problem));   // yozilgan matn joyida qoladi
    } finally {
      sending.current = false;
      if (alive.current) setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.ground }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.back} onPress={onClose} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="left" width={2.4} /></Pressable>
        <T w={800} s={20} accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>{t.support}</T>
      </View>
      <ScrollView ref={list} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', padding: PAD, gap: 8 }} onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}>
        {messages === null ? (error ? null : <T s={14} c={C.soft} style={{ textAlign: 'center' }}>{t.loading}</T>)
          : messages.length ? messages.map((message) => {
            const at = Date.parse(message.at);
            return (
              <View key={message.id} accessible style={{ maxWidth: '84%', alignSelf: message.admin ? 'flex-start' : 'flex-end', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: message.admin ? C.card : C.green, borderWidth: 1, borderColor: message.admin ? C.line : C.green }}>
                {message.admin ? <T w={700} s={13} c={C.green}>{t.supportAdmin}</T> : null}
                <T s={15} c={message.admin ? C.ink : '#FFFFFF'} selectable>{message.text}</T>
                <T s={12} c={message.admin ? C.soft : '#D6EDE9'} style={{ marginTop: 3, textAlign: 'right' }}>{`${dateText(dayKey(at), t)}, ${clock(message.at)}`}</T>
              </View>
            );
          }) : <T s={15} c={C.soft} style={{ textAlign: 'center', paddingVertical: 24 }}>{t.supportEmpty}</T>}
      </ScrollView>
      <View style={{ backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 14, paddingVertical: 10, gap: 6 }}>
        {error ? <T w={600} s={14} c={C.red} accessibilityLiveRegion="polite">{t.errors[error] ?? t.errors.other}</T> : null}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
          <TextInput
            accessibilityLabel={t.supportInput} value={text} onChangeText={setText} placeholder={t.supportInput} placeholderTextColor="#66727F" multiline maxLength={2000}
            style={{ flex: 1, minHeight: 48, maxHeight: 130, borderWidth: 1.5, borderColor: '#8E9BA7', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontFamily: 'Onest_500Medium', fontSize: 16, color: C.ink }}
          />
          <Pressable accessibilityRole="button" accessibilityLabel={t.supportSend} accessibilityState={{ disabled: busy || !text.trim() }} disabled={busy || !text.trim()} onPress={submit}
            style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.green, opacity: busy || !text.trim() ? 0.5 : 1 }}><Icon name="send" color="#FFFFFF" size={22} /></Pressable>
        </View>
        <T s={12} c={C.soft}>{t.supportNoPassword}</T>
      </View>
    </KeyboardAvoidingView>
  );
}

// ---------- 7. Premium ----------

const DEFAULT_PRICES = { '1m': 15000, '3m': 39000, '6m': 69000, '1y': 119000 };
const spaced = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

// App Store: ilova ichidagi obuna faqat Apple to'lovi (IAP) orqali sotiladi, boshqa to'lov yo'liga ishora ham mumkin emas.
// IAP qo'shilguncha iPhone'da narx va to'lov tugmasi ko'rsatilmaydi; berilgan Premium esa ishlayveradi.
const SELLS = Platform.OS !== 'ios';

export function PremiumScreen({ t, state, now, onClose, onPay }: { t: Texts; state: State; now: number; onClose: () => void; onPay: () => void }) {
  const [plan, setPlan] = useState(3);
  const prices = { ...DEFAULT_PRICES, ...state.prices };
  const plans: [number, number][] = [[1, prices['1m']], [3, prices['3m']], [6, prices['6m']], [12, prices['1y']]];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.deep }} contentContainerStyle={{ flexGrow: 1, padding: 20, paddingTop: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t.close} onPress={onClose} style={{ width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" color="#FFFFFF" width={2.4} /></Pressable>
      <T w={800} s={28} c="#FFFFFF" accessibilityRole="header" style={{ letterSpacing: -0.5 }}>{t.payTitle}</T>
      <T w={600} s={14} c={C.gold} style={{ marginTop: 4 }}>{premiumLine(state, now, t)}</T>
      {SELLS && state.premium && !state.trial ? <T s={14} c="#D6EDE9">{t.alsoBot}</T> : null}
      <View style={{ flexDirection: 'row', marginTop: 14, paddingBottom: 4 }}>
        <View style={{ flex: 1 }} /><T w={600} s={13} c={C.mint} style={{ width: 58, textAlign: 'center' }}>{t.free}</T><T w={600} s={13} c={C.mint} style={{ width: 70, textAlign: 'center' }}>{t.premium}</T>
      </View>
      {[...t.features, ...(hasWidget ? [[t.widgetFeature, false] as [string, boolean]] : [])].map(([name, free]) => (
        <View key={name} accessible accessibilityLabel={`${name}: ${free ? `${t.free}, ` : ''}${t.premium}`} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 37, borderTopWidth: 1, borderTopColor: '#2C6B65' }}>
          <T s={14} c="#FFFFFF" style={{ flex: 1 }}>{name}</T>
          <View style={{ width: 58, alignItems: 'center' }}><Icon name={free ? 'check' : 'minus'} color={free ? '#FFFFFF' : '#8FBDB7'} size={20} width={2.6} /></View>
          <View style={{ width: 70, alignItems: 'center' }}><Icon name="check" color={C.gold} size={20} width={2.8} /></View>
        </View>
      ))}
      {SELLS ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
        {t.plans.map((name, index) => {
          const [months, value] = plans[index];
          const price = spaced(value), per = t.perMonth(spaced(Math.round(value / months / 100) * 100));
          const on = index === plan;
          return (
            <Pressable key={name} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setPlan(index)}
              style={{ flexGrow: 1, flexBasis: '46%', borderWidth: 2, borderRadius: 16, paddingHorizontal: 13, paddingVertical: 9, borderColor: on ? C.gold : '#2C6B65', backgroundColor: on ? '#FFFFFF' : 'transparent' }}>
              <T w={600} s={14} c={on ? C.ink : '#FFFFFF'}>{name}</T><T w={800} s={17} c={on ? C.ink : '#FFFFFF'}>{`${price} ${t.currency}`}</T><T s={12} c={on ? C.ink : '#FFFFFF'}>{per}</T>
            </Pressable>
          );
        })}
      </View> : null}
      <View style={{ flex: 1, minHeight: 14 }} />
      {SELLS ? <Button title={t.payButton} bg={C.gold} fg="#3D2400" onPress={onPay} /> : null}
    </ScrollView>
  );
}
