// Telefon ekranidagi vidjet (hozircha Android). Undagi xato dasturga ta'sir qilmaydi.
import { requireOptionalNativeModule } from 'expo';

import { TEXTS } from './texts';
import type { Lang, State } from './types';
import { widgetFrames } from './widgetData';

type Native = { setFrames(json: string): void; canPin(): boolean; pin(): boolean; count(): number };

const native = requireOptionalNativeModule<Native>('KazanWidget');

export function updateWidget(state: State | null, lang: Lang) {
  try {
    native?.setFrames(JSON.stringify(widgetFrames(state, Date.now(), TEXTS[lang])));
  } catch (error) {
    console.warn('Vidjet yangilanmadi', error);
  }
}

export const hasWidget = !!native;

/** Ekranga hali qo'yilmagan va telefon buni taklif qilishga ruxsat beradi. */
export function canOfferWidget(): boolean {
  try {
    return !!native && native.canPin() && native.count() === 0;
  } catch {
    return false;
  }
}

/** Telefonning o'zi «qo'shilsinmi?» deb so'raydi. false — bu telefonda faqat qo'lda qo'shiladi. */
export function addWidget(): boolean {
  try {
    return !!native && native.pin();
  } catch {
    return false;
  }
}
