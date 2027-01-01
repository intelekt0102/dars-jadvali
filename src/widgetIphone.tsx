// iPhone vidjeti (WidgetKit). Kadrlar Android'dagidek oldindan tuziladi, vaqtida iPhone'ning o'zi almashtiradi.
import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { background, clipShape, containerBackground, font, foregroundStyle, frame, layoutPriority, lineLimit, padding } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { TEXTS } from './texts';
import type { Lang, State } from './types';
import { trimFrames, widgetFrames, type Frame } from './widgetData';

type Props = Omit<Frame, 'at'>;

// Alohida jarayonda ishlaydi: tashqaridagi o'zgaruvchi va hook'lar bu yerda yo'q, hammasi ichida
const KazanLessons = (props: Props, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const ink = dark ? '#F2F6F9' : '#16202B', soft = dark ? '#9AA9B6' : '#5B6875', green = dark ? '#7FD8CB' : '#0B6B62';
  const orange = dark ? '#FFD9B0' : '#6B3A00', peach = dark ? '#5A3300' : '#FFE3C7', card = dark ? '#17212B' : '#FFFFFF';
  const lock = env.widgetFamily === 'accessoryRectangular', small = env.widgetFamily === 'systemSmall';
  const all = props.rows ?? [];
  const compactWarning = props.partial && (lock || small);
  const cap = (lock ? 2 : 4) - (compactWarning ? 1 : 0);
  const left = all.length > cap ? all.filter((row) => row.kind !== 'past') : all;
  const rows = left.slice(0, cap);

  if (lock) {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[containerBackground('clear', 'widget'), frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), lineLimit(1)]}>{props.title}</Text>
        {compactWarning ? <Text modifiers={[font({ size: 11, weight: 'bold' }), lineLimit(1)]}>{props.side}</Text> : null}
        {rows.length ? rows.map((row, index) => (
          <Text key={index} modifiers={[font({ size: 14, weight: row.kind === 'now' ? 'bold' : 'regular' }), lineLimit(1)]}>{`${row.time} ${row.text}`}</Text>
        )) : <Text modifiers={[font({ size: 12 }), lineLimit(2)]}>{props.note}</Text>}
      </VStack>
    );
  }

  return (
    <VStack alignment="leading" spacing={3} modifiers={[containerBackground(card, 'widget'), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' })]}>
      <HStack spacing={6}>
        <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle(green), lineLimit(1), layoutPriority(1)]}>{props.title}</Text>
        <Spacer />
        {small || !props.side ? null : <Text modifiers={[font({ size: 12 }), foregroundStyle(soft), lineLimit(1)]}>{props.side}</Text>}
      </HStack>
      {compactWarning ? <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(orange), lineLimit(1)]}>{props.side}</Text> : null}
      {rows.length ? rows.map((row, index) => (
        <HStack key={index} spacing={7} modifiers={row.kind === 'now'
          ? [padding({ horizontal: 6, vertical: 3 }), background(peach), clipShape('roundedRectangle', 8)] : [padding({ horizontal: 6, vertical: 3 })]}>
          <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle(row.kind === 'now' ? orange : row.kind === 'past' ? soft : ink), lineLimit(1), layoutPriority(1)]}>{row.time}</Text>
          <Text modifiers={[font({ size: 14 }), foregroundStyle(row.kind === 'now' ? orange : row.kind === 'past' ? soft : ink), lineLimit(1)]}>{row.text}</Text>
          <Spacer />
        </HStack>
      )) : <Text modifiers={[font({ size: 14 }), foregroundStyle(ink), lineLimit(4)]}>{props.note}</Text>}
    </VStack>
  );
};

const widget = createWidget<Props>('KazanLessons', KazanLessons, { title: 'Kazan Schedule', side: '', rows: [], note: TEXTS.uz.widgetSignIn });

export function updateWidget(state: State | null, lang: Lang) {
  try {
    const now = Date.now(), t = TEXTS[lang];
    widget.updateTimeline(trimFrames(widgetFrames(state, now, t), t).map(({ at, ...props }) => ({ date: new Date(at || now), props })));
  } catch (error) {
    console.warn('Vidjet yangilanmadi', error);
  }
}

export const hasWidget = true;

/** iPhone dasturga vidjet taklif qilishga ruxsat bermaydi: talaba o'zi qo'shadi, dastur yo'lini ko'rsatadi. */
export const canOfferWidget = () => false;
export const addWidget = () => false;
