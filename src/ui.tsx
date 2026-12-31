import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { subjectOf } from './logic';
import type { Day, Lesson } from './types';

export const C = {
  ground: '#F2F5F7', card: '#FFFFFF', ink: '#14202E', soft: '#526071', line: '#E6EBEF', idle: '#E9EEF2',
  green: '#0B6B62', deep: '#0B4F49', mint: '#BFE3DD', orange: '#9A4300', orangeBar: '#E07A1F',
  peach: '#FFE3C7', peachInk: '#7A3700', gold: '#FFC978', red: '#A32020',
};

const FONT = {
  400: 'Onest_400Regular', 500: 'Onest_500Medium', 600: 'Onest_600SemiBold', 700: 'Onest_700Bold', 800: 'Onest_800ExtraBold',
} as const;

export function T({ w = 500, s = 15, c = C.ink, style, ...rest }: React.ComponentProps<typeof Text> & {
  w?: keyof typeof FONT; s?: number; c?: string;
}) {
  // Telefonda shrift kattalashtirilgan bo'lsa ham ekran buzilmasin
  return <Text maxFontSizeMultiplier={1.25} {...rest} style={[{ fontFamily: FONT[w], fontSize: s, lineHeight: Math.round(s * 1.32), color: c }, style as TextStyle]} />;
}

export function Button({ title, onPress, bg = C.green, fg = '#FFFFFF', height = 52, size = 16, busy = false, style }: {
  title: string; onPress: () => void; bg?: string; fg?: string; height?: number; size?: number; busy?: boolean; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [{ minHeight: height, borderRadius: 16, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, opacity: pressed || busy ? 0.75 : 1 }, style]}
    >
      <T w={700} s={size} c={fg} style={{ textAlign: 'center' }}>{title}</T>
    </Pressable>
  );
}

export function Segments<K extends string>({ items, value, onChange }: { items: [K, string][]; value: K; onChange: (key: K) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 15, backgroundColor: '#DFE6EB' }}>
      {items.map(([key, title]) => (
        <Pressable
          key={key}
          accessibilityRole="tab"
          accessibilityState={{ selected: key === value }}
          onPress={() => onChange(key)}
          style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: key === value ? C.card : 'transparent' }}
        >
          <T w={700} s={14} style={{ textAlign: 'center' }}>{title}</T>
        </Pressable>
      ))}
    </View>
  );
}

export const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 18, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 52 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.line },
});

const PALETTE = [
  ['#D9E7FF', '#17397F'], ['#D5F0E0', '#125035'], ['#FFE3C7', '#7A3700'],
  ['#E8DDFA', '#4B2A8C'], ['#FADAE4', '#821B43'], ['#D3EEF3', '#0A4C59'],
] as const;

/** Har fanga doimiy rang: jadvaldagi fanlar alifbo tartibida ranglarga taqsimlanadi. */
export function subjectColors(days: Day[]) {
  const names = [...new Set(days.flatMap((day) => day.lessons.map(subjectOf)))].sort();
  return (lesson: Lesson) => PALETTE[Math.max(0, names.indexOf(subjectOf(lesson))) % PALETTE.length];
}

type IconName = 'today' | 'week' | 'results' | 'settings' | 'left' | 'right' | 'change' | 'close' | 'check' | 'minus' | 'alert'
  | 'bell' | 'sun' | 'lock' | 'star' | 'globe' | 'open' | 'list' | 'grid' | 'book' | 'letters' | 'scale' | 'pen' | 'cap' | 'video' | 'news' | 'chat' | 'send';

export function Icon({ name, color = C.ink, size = 24, width = 2 }: { name: IconName; color?: string; size?: number; width?: number }) {
  const p = { stroke: color, strokeWidth: width, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'today' && <><Circle cx={12} cy={12} r={9} {...p} /><Path d="M12 7v5l3 2" {...p} /></>}
      {name === 'week' && <><Rect x={3} y={5} width={18} height={16} rx={3} {...p} /><Path d="M3 10h18M8 3v4M16 3v4" {...p} /></>}
      {name === 'results' && <Path d="M5 20v-7M12 20V5M19 20v-10" {...p} />}
      {name === 'settings' && <><Path d="M4 7h9M17 7h3M4 17h3M11 17h9" {...p} /><Circle cx={15} cy={7} r={2} {...p} /><Circle cx={9} cy={17} r={2} {...p} /></>}
      {name === 'bell' && <><Path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16z" {...p} /><Path d="M10 21h4" {...p} /></>}
      {name === 'sun' && <><Circle cx={12} cy={12} r={4} {...p} /><Path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" {...p} /></>}
      {name === 'lock' && <><Rect x={5} y={11} width={14} height={9} rx={2.5} {...p} /><Path d="M8 11V8a4 4 0 0 1 8 0v3" {...p} /></>}
      {name === 'star' && <Path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8L12 3.5z" {...p} />}
      {name === 'globe' && <><Circle cx={12} cy={12} r={9} {...p} /><Path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" {...p} /></>}
      {name === 'open' && <Path d="M8 16L17 7M9.5 7H17v7.5" {...p} />}
      {name === 'list' && <Path d="M4 7h16M4 12h16M4 17h16" {...p} />}
      {name === 'grid' && <><Rect x={4} y={4} width={7} height={7} rx={1.5} {...p} /><Rect x={13} y={4} width={7} height={7} rx={1.5} {...p} /><Rect x={4} y={13} width={7} height={7} rx={1.5} {...p} /><Rect x={13} y={13} width={7} height={7} rx={1.5} {...p} /></>}
      {name === 'book' && <Path d="M12 7c-2-1.7-4.8-2-8-2v13c3.2 0 6 .3 8 2 2-1.7 4.8-2 8-2V5c-3.2 0-6 .3-8 2zM12 7v13" {...p} />}
      {name === 'letters' && <Path d="M3.5 18L8 6l4.5 12M5 14.2h6M20 10v8M20 14a3 3 0 1 0-5.6 1.5A3 3 0 0 0 20 14" {...p} />}
      {name === 'scale' && <Path d="M12 4v16M8 20h8M5 7h14M5 7l-2.5 6a2.7 2.7 0 0 0 5 0L5 7zM19 7l-2.5 6a2.7 2.7 0 0 0 5 0L19 7z" {...p} />}
      {name === 'pen' && <Path d="M5 19c1-7 5-13 14-14 0 7-4 11-11 11M5 19l7-8" {...p} />}
      {name === 'cap' && <Path d="M12 5L2.5 9.5 12 14l9.5-4.5L12 5zM6.5 11.6V16c1.5 1.6 9.5 1.6 11 0v-4.4M21.5 9.5V15" {...p} />}
      {name === 'video' && <><Rect x={3} y={6} width={12} height={12} rx={2.5} {...p} /><Path d="M15 11l6-3v8l-6-3" {...p} /></>}
      {name === 'news' && <><Path d="M4 10v4h3l8 4V6l-8 4H4z" {...p} /><Path d="M18.5 9.5a3.5 3.5 0 0 1 0 5" {...p} /></>}
      {name === 'chat' && <Path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8 9.5h8M8 12.7h5" {...p} />}
      {name === 'send' && <Path d="M4 12L20 4l-5 16-3.5-6.5L4 12zM11.5 13.5L20 4" {...p} />}
      {name === 'left' && <Path d="M15 5l-7 7 7 7" {...p} />}
      {name === 'right' && <Path d="M9 5l7 7-7 7" {...p} />}
      {name === 'change' && <Path d="M20 11a8 8 0 0 0-14-4.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.5L20 15M20 20v-5h-5" {...p} />}
      {name === 'close' && <Path d="M6 6l12 12M18 6L6 18" {...p} />}
      {name === 'check' && <Path d="M5 12.5l4.5 4.5L19 7.5" {...p} />}
      {name === 'minus' && <Path d="M7 12h10" {...p} />}
      {name === 'alert' && <><Path d="M12 4L2.8 19.5h18.4L12 4z" {...p} /><Path d="M12 10v4M12 17v.2" {...p} /></>}
    </Svg>
  );
}

/** Fan nomi bo'yicha belgi (o'zbekcha lotin/kirill va ruscha nomlar). */
export function subjectIcon(name: string): IconName {
  const text = name.toLowerCase();
  if (/tili|тили|язык|nahv|наҳв|нахв|sarf|сарф/.test(text)) return 'letters';
  if (/fiqh|фиқҳ|фикх|фикҳ|nurul|нурул/.test(text)) return 'scale';
  if (/hadis|ҳадис|хадис|riyoz|риёз|arba|siyrat|сийрат|сира/.test(text)) return 'pen';
  if (/aqi|aqo|ақи|ақо|акид|агид/.test(text)) return 'star';
  if (/tajvid|тажвид|таджвид|tahfiz|таҳфиз|тахфиз|qur|қур|коран|qiro|қиро|tafsir|тафсир/.test(text)) return 'book';
  return 'cap';
}

/** «Keyingi dars» kartasi bezagi: tungi osmon, yarim oy va gumbazlar. Aniq bir masjidning tasviri emas. */
export function NightScene() {
  const far = '#17695F', near = '#0A3F3A', light = '#E9C77B';
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: 'absolute', right: 0, bottom: 0, width: "47%", maxWidth: 156, height: 140 }}>
      <Svg width="100%" height="100%" preserveAspectRatio="xMaxYMax meet" viewBox="0 0 190 170">
        <Path d="M121 22a27 27 0 1 0 24 40 22 22 0 1 1-24-40z" fill={light} />
        <G fill={light}>
          <Path d="M160 26l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" /><Path d="M70 44l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" /><Circle cx={172} cy={62} r={1.8} /><Circle cx={92} cy={20} r={1.6} />
        </G>
        <Path d="M30 170v-34q0-20 20-28 20 8 20 28v34zM49 100h2v9h-2zM150 170v-36q0-20 20-28 20 8 20 28v36zM169 98h2v9h-2z" fill={far} />
        <Path d="M66 170v-32h6q0-32 34-46 34 14 34 46h6v32zM105 80h2v13h-2z" fill={near} />
        <Path d="M54 170V96h-3v-5h4l4-15 4 15h4v5h-3v74zM148 170V96h-3v-5h4l4-15 4 15h4v5h-3v74z" fill={near} />
        <G fill={light} opacity={0.85}>
          <Path d="M100 170v-14q0-7 6-10 6 3 6 10v14zM80 164v-8q0-5 4-7 4 2 4 7v8zM124 164v-8q0-5 4-7 4 2 4 7v8z" />
        </G>
      </Svg>
    </View>
  );
}
