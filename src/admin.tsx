// Ilovaning ichidagi admin panel. Tugmaning yashirilgani himoya emas: har bir so'rovda ruxsatni server tekshiradi.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Linking, Platform, Pressable, RefreshControl, ScrollView, Switch, TextInput, View } from 'react-native';

import { clock, dateText, dayKey } from './logic';
import { adminApi, ApiError } from './store';
import { TEXTS } from './texts';
import type { AdminCard, AdminStats, AdminUser, Prices } from './types';
import { Button, C, Icon, styles, T } from './ui';

const uz = TEXTS.uz;
const PAD = 16;
const KINDS: [string, string][] = [
  ['all', 'Hammasi'], ['waiting', 'Javob kutmoqda'], ['paid', 'Premium'], ['trial', 'Bepul hafta'], ['free', 'Premium’i yo‘q'], ['blocked', 'Yopilgan'],
];
const PERIODS: [string, string][] = [['1w', '1 hafta'], ['1m', '1 oy'], ['3m', '3 oy'], ['6m', '6 oy'], ['1y', '1 yil'], ['life', 'Umrbod']];
const AUDIENCES: [string, string][] = [['all', 'Hammaga'], ['paid', 'Premium'], ['trial', 'Bepul hafta'], ['free', 'Premium’i yo‘q']];
const PLANS: [keyof Prices, string][] = [['1m', '1 oy'], ['3m', '3 oy'], ['6m', '6 oy'], ['1y', '1 yil']];
const ERRORS: Record<string, string> = {
  bad_code: 'Kod noto‘g‘ri yoki muddati o‘tgan. Botdan yangi kod oling.', not_admin: 'Bu telefonda admin ruxsati yo‘q.',
  no_user: 'Bu talaba hisobini o‘chirgan.', duplicate: 'Shu xabar hozirgina yuborilgan.', bad_prices: 'Narx 1 000 dan 10 000 000 so‘mgacha bo‘lsin.',
  bad_request: 'Bu amalni bajarib bo‘lmadi.',
};

type Confirm = (title: string, text: string, action: () => void) => void;
type Page = { name: 'home' } | { name: 'list'; kind: string } | { name: 'card'; id: number } | { name: 'broadcast' } | { name: 'prices' };

const message = (error: unknown) => {
  const code = error instanceof ApiError ? error.code : 'other';
  return ERRORS[code] ?? uz.errors[code] ?? uz.errors.other;
};
const money = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const day = (iso: string) => dateText(dayKey(Date.parse(iso)), uz);
const moment = (iso: string) => `${day(iso)}, ${clock(iso)}`;
const term = (iso: string | null) => (!iso ? 'umrbod' : Date.parse(iso) - Date.now() > 3650 * 86_400_000 ? 'umrbod' : `${iso.slice(0, 4) === String(new Date().getFullYear()) ? '' : `${dayKey(Date.parse(iso)).slice(0, 4)}-yil `}${day(iso)} gacha`);
const site = (key: string) => (key === 'uz' ? uz.siteUz : uz.siteRu);

const LOOK = {
  paid: { text: 'Premium', bg: '#FFE9C2', fg: '#6B4300' }, trial: { text: 'Bepul hafta', bg: '#D3EEF3', fg: '#0A4C59' },
  free: { text: 'Premium yo‘q', bg: C.idle, fg: C.soft }, blocked: { text: 'Yopilgan', bg: '#FBE0DC', fg: '#7A1B12' },
};

function Badge({ user }: { user: AdminUser }) {
  const look = user.blocked ? LOOK.blocked : LOOK[user.status];
  return <View style={{ alignSelf: 'flex-start', borderRadius: 8, backgroundColor: look.bg, paddingHorizontal: 8, paddingVertical: 3 }}><T w={700} s={12} c={look.fg}>{look.text}</T></View>;
}

function Chips({ items, value, onChange, wrap = false }: { items: [string, string][]; value: string | null; onChange: (key: string) => void; wrap?: boolean }) {
  const chips = items.map(([key, title]) => {
    const on = key === value;
    return (
      <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(key)}
        style={{ minHeight: 44, borderRadius: 12, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.ink : C.card, borderWidth: 1, borderColor: on ? C.ink : C.line }}>
        <T w={700} s={14} c={on ? '#FFFFFF' : C.ink}>{title}</T>
      </Pressable>
    );
  });
  return wrap ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{chips}</View>
    : <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: PAD }}>{chips}</ScrollView>;
}

function Header({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={uz.back} onPress={onBack} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="left" width={2.4} /></Pressable>
      <T w={800} s={20} accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>{title}</T>
    </View>
  );
}

const Problem = ({ text }: { text: string | null }) => (text
  ? <View style={{ borderRadius: 14, backgroundColor: '#FBE0DC', padding: 14 }}><T w={600} s={14} c="#7A1B12" accessibilityLiveRegion="polite">{text}</T></View> : null);

const inputStyle = {
  minHeight: 48, borderWidth: 1.5, borderColor: '#8E9BA7', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11,
  fontFamily: 'Onest_500Medium', fontSize: 16, color: C.ink, backgroundColor: C.card,
} as const;

/** Bitta so'rov: band belgisi, xato matni; ekran yopilgan bo'lsa natija tashlanadi. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const running = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const run = useCallback(async <R,>(action: () => Promise<R>, done?: (result: R) => void) => {
    if (running.current) return;
    running.current = true;
    setBusy(true); setError(null);
    try {
      const result = await action();
      if (alive.current) done?.(result);
    } catch (problem) {
      if (alive.current) setError(message(problem));
    } finally {
      running.current = false;
      if (alive.current) setBusy(false);
    }
  }, []);

  return { busy, error, run };
}

// ---------- Kod kiritish ----------

export function AdminCodeScreen({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [code, setCode] = useState('');
  const { busy, error, run } = useAction();

  return (
    <View style={{ flex: 1, backgroundColor: C.ground }}>
      <Header title="Admin kodi" onBack={onClose} />
      <View style={{ padding: PAD, gap: 14 }}>
        <T s={15} c={C.soft}>Botda «🛠 Admin panel» → «📱 Ilova» → «🔑 Ilovadagi admin panel» → «Kod olish» ni bosing va kodni shu yerga yozing.</T>
        <TextInput accessibilityLabel="Kod" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={12} placeholder="8 xonali kod" placeholderTextColor="#66727F" autoFocus style={[inputStyle, { fontSize: 22, letterSpacing: 3 }]} />
        <Problem text={error} />
        <Button title="Tasdiqlash" busy={busy || !code.trim()} onPress={() => run(() => adminApi.activate(code.trim()), onDone)} />
      </View>
    </View>
  );
}

// ---------- Bosh sahifa ----------

function Home({ stats, busy, error, onRefresh, open, onLeave }: {
  stats: AdminStats | null; busy: boolean; error: string | null; onRefresh: () => void; open: (page: Page) => void; onLeave: () => void;
}) {
  const tile = (value: number, title: string, kind: string | null, accent = false) => (
    <Pressable accessibilityRole="button" disabled={!kind} onPress={() => kind && open({ name: 'list', kind })}
      style={{ flexGrow: 1, flexBasis: '30%', borderRadius: 16, padding: 12, backgroundColor: accent ? C.deep : C.card }}>
      <T w={800} s={24} c={accent ? '#FFFFFF' : C.ink}>{money(value)}</T><T w={600} s={13} c={accent ? '#D6EDE9' : C.soft}>{title}</T>
    </Pressable>
  );
  const row = (icon: 'chat' | 'list' | 'news' | 'star', title: string, hint: string, page: Page, last = false) => (
    <Pressable accessibilityRole="button" onPress={() => open(page)} style={[styles.row, { minHeight: 60 }, !last && styles.divider]}>
      <Icon name={icon} color={C.green} size={22} />
      <View style={{ flex: 1 }}><T w={600} s={15}>{title}</T><T s={13} c={C.soft}>{hint}</T></View>
      <Icon name="right" color={C.soft} size={20} width={2.4} />
    </Pressable>
  );
  const most = Math.max(1, ...(stats?.days ?? []).map((item) => item.count));

  return (
    <ScrollView contentContainerStyle={{ padding: PAD, paddingTop: 4, gap: 14 }} refreshControl={<RefreshControl refreshing={busy} onRefresh={onRefresh} />}>
      <Problem text={error} />
      {!stats ? (error ? <Button title="Qayta urinish" onPress={onRefresh} /> : <T s={15} c={C.soft}>{uz.loading}</T>) : <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {tile(stats.total, 'Jami', 'all', true)}{tile(stats.seen_today, 'Bugun kirgan', null)}{tile(stats.seen_week, '7 kunda kirgan', null)}
          {tile(stats.paid, 'Premium', 'paid')}{tile(stats.trial, 'Bepul hafta', 'trial')}{tile(stats.free, 'Premium’i yo‘q', 'free')}
        </View>

        <View style={styles.card}>
          {row('chat', 'Murojaatlar', stats.waiting ? `${stats.waiting} kishi javob kutmoqda` : 'Hammasiga javob berilgan', { name: 'list', kind: 'waiting' })}
          {row('list', 'Talabalar', 'Qidirish, Premium berish, bekor qilish', { name: 'list', kind: 'all' })}
          {row('news', 'Hammaga xabar', 'Telefonlarga bildirishnoma va ilovaga e’lon yuborish', { name: 'broadcast' })}
          {row('star', 'Narxlar', PLANS.map(([key]) => money(stats.prices[key])).join(' · '), { name: 'prices' }, true)}
        </View>

        <View style={[styles.card, { paddingVertical: 14, gap: 10 }]}>
          <T w={700} s={15}>{`Yangi talabalar, 7 kun: ${stats.days.reduce((sum, item) => sum + item.count, 0)}`}</T>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            {stats.days.map((item) => (
              <View key={item.day} accessible accessibilityLabel={`${dateText(item.day, uz)}: ${item.count}`} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                <T w={700} s={13}>{item.count}</T>
                <View style={{ alignSelf: 'stretch', height: Math.max(3, Math.round((item.count / most) * 64)), borderRadius: 5, backgroundColor: item.count ? C.green : C.idle }} />
                <T s={12} c={C.soft}>{`${Number(item.day.slice(8))}.${item.day.slice(5, 7)}`}</T>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          {stats.sites.map((item) => (
            <View key={item.site} style={[styles.row, styles.divider]}>
              <Icon name={item.down ? 'alert' : 'globe'} color={item.down ? C.red : C.green} size={22} />
              <View style={{ flex: 1, paddingVertical: 8 }}>
                <T w={600} s={15}>{`${site(item.site)}: ${item.users}`}</T>
                <T s={13} c={item.down ? C.red : C.soft}>{item.down ? 'Sayt hozir javob bermayapti' : item.read ? `Oxirgi marta o‘qilgan: ${moment(item.read)}` : 'Hali o‘qilmagan'}</T>
              </View>
            </View>
          ))}
          <View style={[styles.row, styles.divider]}><T s={14} style={{ flex: 1 }}>Saytdagi paroli o‘zgarganlar</T><T w={700}>{stats.broken}</T></View>
          <View style={[styles.row, styles.divider]}><T s={14} style={{ flex: 1 }}>Botda obunasi bor, ilovaga o‘tmaganlar</T><T w={700}>{stats.bot_only}</T></View>
          <Pressable accessibilityRole="button" onPress={() => open({ name: 'list', kind: 'blocked' })} style={styles.row}><T s={14} style={{ flex: 1 }}>Kirishi yopilganlar</T><T w={700}>{stats.blocked}</T></Pressable>
        </View>

        <Pressable accessibilityRole="button" onPress={onLeave} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><T w={700} s={14} c={C.red}>Bu telefondan admin ruxsatini olish</T></Pressable>
      </>}
    </ScrollView>
  );
}

// ---------- Talabalar ----------

function UserList({ kind: first, open }: { kind: string; open: (page: Page) => void }) {
  const [kind, setKind] = useState(first);
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const turn = useRef(0);          // eski so'rov javobi yangisini bosib ketmasin

  const load = useCallback(async (offset: number) => {
    const mine = ++turn.current;
    setBusy(true); setError(null);
    try {
      const answer = await adminApi.users(kind, query.trim(), offset);
      if (mine !== turn.current) return;
      setUsers((old) => (offset && old ? [...old, ...answer.users.filter((item) => !old.some((user) => user.id === item.id))] : answer.users));
      setTotal(answer.total);
    } catch (problem) {
      if (mine === turn.current) setError(message(problem));
    } finally {
      if (mine === turn.current) setBusy(false);
    }
  }, [kind, query]);

  useEffect(() => {
    const timer = setTimeout(() => load(0), query ? 400 : 0);
    return () => { clearTimeout(timer); turn.current += 1; };
  }, [load, query]);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: PAD, paddingBottom: 10 }}>
        <TextInput accessibilityLabel="Qidirish" value={query} onChangeText={setQuery} placeholder="Ism, login yoki raqam" placeholderTextColor="#66727F" autoCapitalize="none" autoCorrect={false} maxLength={100} style={inputStyle} />
      </View>
      {query.trim() ? null : <Chips items={KINDS} value={kind} onChange={(key) => { setUsers(null); setKind(key); }} />}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: PAD, gap: 8 }} refreshControl={<RefreshControl refreshing={busy && !!users} onRefresh={() => load(0)} />}>
        <Problem text={error} />
        {users ? <T w={600} s={13} c={C.soft}>{users.length ? `${query.trim() ? 'Topildi' : 'Jami'}: ${total}` : 'Hech kim yo‘q'}</T> : error ? null : <T s={14} c={C.soft}>{uz.loading}</T>}
        {users?.map((user) => (
          <Pressable key={user.id} accessibilityRole="button" onPress={() => open({ name: 'card', id: user.id })} style={[styles.card, styles.row, { minHeight: 68, paddingVertical: 10 }]}>
            <View style={{ flex: 1, gap: 4 }}>
              <T w={700} s={15} numberOfLines={1}>{user.name || `#${user.id}`}</T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Badge user={user} /><T s={12} c={C.soft} numberOfLines={1} style={{ flexShrink: 1 }}>{`${user.sites.map((key) => key.toUpperCase()).join(' + ') || 'sayt ulanmagan'} · ${day(user.created)}`}</T></View>
            </View>
            {user.waiting ? <Icon name="chat" color={C.orange} size={22} /> : null}
            <Icon name="right" color={C.soft} size={20} width={2.4} />
          </Pressable>
        ))}
        {users && !query.trim() && users.length < total ? <Button title="Yana ko‘rsatish" bg={C.idle} fg={C.ink} busy={busy} onPress={() => load(users.length)} /> : null}
      </ScrollView>
    </View>
  );
}

// ---------- Talaba kartochkasi ----------

function Card({ id, confirm }: { id: number; confirm: Confirm }) {
  const [card, setCard] = useState<AdminCard | null>(null);
  const [giving, setGiving] = useState(false);
  const [text, setText] = useState('');
  const { busy, error, run } = useAction();
  const load = useCallback(() => run(() => adminApi.user(id), setCard), [id, run]);
  useEffect(() => { load(); }, [load]);

  if (!card) return <View style={{ padding: PAD, gap: 12 }}><Problem text={error} />{error ? <Button title="Qayta urinish" onPress={load} /> : <T s={15} c={C.soft}>{uz.loading}</T>}</View>;

  const botTerm = card.telegram.find((person) => person.active);
  const send = () => { const body = text.trim(); if (body) run(() => adminApi.message(id, body), (next) => { setCard(next); setText(''); }); };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: PAD, paddingTop: 4, gap: 12 }} refreshControl={<RefreshControl refreshing={busy} onRefresh={load} />}>
        <Problem text={error} />
        <View style={[styles.card, { paddingVertical: 14, gap: 8 }]}>
          <T w={800} s={20} selectable>{card.name || `#${card.id}`}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Badge user={card} />{card.until ? <T w={600} s={14} style={{ flexShrink: 1 }}>{term(card.until)}</T> : null}</View>
          {card.accounts.map((account) => (
            <View key={account.site}>
              <T s={13} c={C.soft}>{site(account.site)}</T>
              <T w={600} s={15} selectable>{account.login}</T>
              {account.group ? <T s={13} c={C.soft}>{account.group}</T> : null}
              {account.broken ? <T w={600} s={13} c={C.red}>Paroli o‘zgargan, qayta kirishi kerak</T> : null}
            </View>
          ))}
          {card.accounts.length ? null : <T s={14} c={C.soft}>Hozir hech qaysi saytga ulanmagan</T>}
          {card.telegram.map((person) => (
            <Pressable key={person.id} accessibilityRole="link" disabled={!person.username} onPress={() => Linking.openURL(`https://t.me/${person.username}`).catch(() => {})}>
              <T s={13} c={C.soft}>Botda ham bor</T>
              <T w={600} s={15} c={person.username ? C.green : C.ink}>{`${person.name}${person.username ? ` · @${person.username}` : ''}`}</T>
              {person.active ? <T s={13} c={C.soft}>{`Botdagi obunasi: ${term(person.until)}`}</T> : null}
            </Pressable>
          ))}
          <T s={13} c={C.soft}>{`Qo‘shilgan: ${day(card.created)} · oxirgi kirgan: ${moment(card.seen)} · #${card.id}`}</T>
        </View>

        {giving ? (
          <View style={{ gap: 10 }}>
            <T w={700} s={15}>Qancha muddatga?</T>
            <Chips wrap items={PERIODS} value={null} onChange={(period) => { const title = PERIODS.find(([key]) => key === period)![1]; confirm(`${title} Premium berilsinmi?`, `${card.name || `#${card.id}`}. Qolgan kunlari bo‘lsa, ustiga qo‘shiladi. Obuna bitta: shu login bilan botda ham ishlaydi.`, () => run(() => adminApi.grant(id, period), (next) => { setCard(next); setGiving(false); })); }} />
          </View>
        ) : <Button title="Premium berish yoki uzaytirish" busy={busy} onPress={() => setGiving(true)} />}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {card.status === 'free' ? null : <Button style={{ flex: 1 }} height={48} size={14} bg={C.idle} fg={C.red} busy={busy} title="Premium’ni tugatish" onPress={() => confirm('Premium hozir tugatilsinmi?', `Qolgan kunlari o‘chadi, to‘lagan puli o‘zi qaytmaydi.${botTerm ? ' Botdagi obunasi ham tugatiladi.' : ''} Jadvali bepul ishlayveradi.`, () => run(() => adminApi.end(id), setCard))} />}
          <Button style={{ flex: 1 }} height={48} size={14} bg={C.idle} fg={card.blocked ? C.green : C.red} busy={busy} title={card.blocked ? 'Kirishini ochish' : 'Kirishini yopish'} onPress={() => (card.blocked
            ? run(() => adminApi.block(id, false), setCard)
            : confirm('Ilovaga kirishi yopilsinmi?', 'Talaba hisobidan chiqariladi va shu login bilan qayta kira olmaydi. Keyin ochishingiz mumkin.', () => run(() => adminApi.block(id, true), setCard)))} />
        </View>

        <T w={700} s={15}>Suhbat</T>
        {card.messages.length ? card.messages.map((item) => (
          <View key={item.id} accessible style={{ maxWidth: '86%', alignSelf: item.admin ? 'flex-end' : 'flex-start', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, backgroundColor: item.admin ? C.green : C.card, borderColor: item.admin ? C.green : C.line }}>
            {item.broadcast ? <T w={700} s={12} c="#D6EDE9">Hammaga xabar</T> : null}
            <T s={15} c={item.admin ? '#FFFFFF' : C.ink} selectable>{item.text}</T>
            <T s={12} c={item.admin ? '#D6EDE9' : C.soft} style={{ textAlign: 'right' }}>{`${moment(item.at)}${item.admin ? (item.seen ? ' · o‘qilgan' : ' · o‘qilmagan') : ''}`}</T>
          </View>
        )) : <T s={14} c={C.soft}>Hali xabar yo‘q</T>}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 14, paddingVertical: 10 }}>
        <TextInput accessibilityLabel="Javob" value={text} onChangeText={setText} placeholder="Talabaga yozing" placeholderTextColor="#66727F" multiline maxLength={2000} style={[inputStyle, { flex: 1, maxHeight: 130 }]} />
        <Pressable accessibilityRole="button" accessibilityLabel="Yuborish" disabled={busy || !text.trim()} onPress={send} style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.green, opacity: busy || !text.trim() ? 0.5 : 1 }}><Icon name="send" color="#FFFFFF" size={22} /></Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

// ---------- Hammaga xabar ----------

function Broadcast({ stats, confirm }: { stats: AdminStats; confirm: Confirm }) {
  const [kind, setKind] = useState('all');
  const [text, setText] = useState('');
  const [preview, setPreview] = useState(true);
  const [sent, setSent] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const count = stats.audience[kind] ?? 0;

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: PAD, paddingTop: 4, gap: 14 }}>
      <Chips wrap items={AUDIENCES} value={kind} onChange={(key) => { setKind(key); setSent(null); }} />
      <TextInput accessibilityLabel="Xabar matni" editable={!busy} value={text} onChangeText={(value) => { setText(value); setSent(null); }} placeholder="Xabar matni" placeholderTextColor="#66727F" multiline maxLength={2000} textAlignVertical="top" style={[inputStyle, { minHeight: 160 }]} />
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <T w={600} s={15}>Bildirishnomada e’lon matnini ko‘rsatish</T>
          <T s={13} c={C.soft}>{preview ? 'Matn qulflangan ekranda ham ko‘rinishi mumkin.' : 'Telefon ekranida faqat yangi e’lon haqida xabar chiqadi.'}</T>
        </View>
        <Switch accessibilityLabel="Bildirishnomada e’lon matnini ko‘rsatish" value={preview} disabled={busy} onValueChange={setPreview} />
      </View>
      <View style={[styles.card, { padding: 14, gap: 5 }]}>
        <T w={700} s={14}>{uz.nAnnouncement}</T>
        <T s={14}>{preview && text.trim() ? Array.from(text.trim()).slice(0, 180).join('') + (Array.from(text.trim()).length > 180 ? '…' : '') : uz.nReplyBody}</T>
      </View>
      <T s={13} c={C.soft}>To‘liq matn «Admin bilan aloqa»da saqlanadi. Bildirishnoma ruxsat berilgan telefonlarda chiqadi va kechikishi mumkin. E’lonni qaytarib bo‘lmaydi.</T>
      <Problem text={error} />
      {sent ? <View style={{ borderRadius: 14, backgroundColor: '#D5F0E0', padding: 14 }}><T w={700} s={15} c="#125035">{sent}</T></View> : null}
      <Button title={`Yuborish (${count} kishi)`} busy={busy || !count || !text.trim()} onPress={() => confirm(
        `${count} kishiga yuborilsinmi?`,
        `${preview ? 'E’lon matni telefon ekranida ko‘rinishi mumkin.' : 'E’lon matni bildirishnomada yashiriladi.'}\n\n${text.trim().slice(0, 300)}`,
        () => run(() => adminApi.broadcast(kind, text.trim(), preview), (answer) => {
          setSent(`E’lon ${answer.sent} ta hisobga yuborildi.${preview && !answer.preview ? ' Serverda matnli bildirishnoma hali yoqilmagan.' : ''}`);
          setText('');
        }),
      )} />
    </ScrollView>
  );
}

// ---------- Narxlar ----------

function PriceForm({ stats, onSaved }: { stats: AdminStats; onSaved: (stats: AdminStats) => void }) {
  const [values, setValues] = useState(() => Object.fromEntries(PLANS.map(([key]) => [key, String(stats.prices[key])])) as Record<keyof Prices, string>);
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();
  const save = () => run(
    () => adminApi.prices(Object.fromEntries(PLANS.map(([key]) => [key, Number(values[key].replace(/\D/g, ''))])) as Prices),
    (next) => { onSaved(next); setDone(true); },
  );

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: PAD, paddingTop: 4, gap: 12 }}>
      {PLANS.map(([key, title]) => (
        <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <T w={600} s={15} style={{ width: 56, flexShrink: 0 }}>{title}</T>
          <TextInput accessibilityLabel={title} value={values[key]} onChangeText={(value) => { setValues({ ...values, [key]: value.replace(/\D/g, '') }); setDone(false); }} keyboardType="number-pad" maxLength={8} style={[inputStyle, { flex: 1, minWidth: 0 }]} />
          <T s={14} c={C.soft}>so‘m</T>
        </View>
      ))}
      <T s={13} c={C.soft}>Yangi narx talabaga ilova keyingi yangilanganda ko‘rinadi. Botdagi xabarlarda yozilgan narx o‘zgarmaydi.</T>
      <Problem text={error} />
      {done ? <T w={700} s={15} c={C.green}>Saqlandi</T> : null}
      <Button title="Saqlash" busy={busy} onPress={save} />
    </ScrollView>
  );
}

// ---------- Hammasi ----------

export function AdminScreen({ onClose, confirm, onLeft }: { onClose: () => void; confirm: Confirm; onLeft: () => void }) {
  const [pages, setPages] = useState<Page[]>([{ name: 'home' }]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const { busy, error, run } = useAction();
  const load = useCallback(() => run(adminApi.stats, setStats), [run]);
  const page = pages[pages.length - 1];

  useEffect(() => { if (page.name === 'home') load(); }, [page.name, load]);

  const open = (next: Page) => setPages((old) => [...old, next]);
  const back = useCallback(() => { if (pages.length > 1) setPages((old) => old.slice(0, -1)); else onClose(); }, [pages.length, onClose]);

  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => handler.remove();
  }, [back]);

  const title = { home: 'Admin panel', list: 'Talabalar', card: 'Talaba', broadcast: 'Hammaga xabar', prices: 'Narxlar' }[page.name];
  const list = pages.find((item) => item.name === 'list');

  return (
    <View style={{ flex: 1, backgroundColor: C.ground }}>
      <Header title={title} onBack={back} />
      {page.name === 'home' ? <Home stats={stats} busy={busy} error={error} onRefresh={load} open={open} onLeave={() => confirm('Admin ruxsati olinsinmi?', 'Panel bu telefonda yopiladi. Qayta ochish uchun botdan yangi kod kerak bo‘ladi.', () => run(adminApi.leave, onLeft))} /> : null}
      {/* Kartochkadan qaytganda qidiruv va joy yo'qolmasin */}
      {list?.name === 'list' ? <View style={{ flex: 1, display: page.name === 'list' ? 'flex' : 'none' }}><UserList key={list.kind} kind={list.kind} open={open} /></View> : null}
      {page.name === 'card' ? <Card key={page.id} id={page.id} confirm={confirm} /> : null}
      {page.name === 'broadcast' && stats ? <Broadcast stats={stats} confirm={confirm} /> : null}
      {page.name === 'prices' && stats ? <PriceForm stats={stats} onSaved={setStats} /> : null}
    </View>
  );
}
