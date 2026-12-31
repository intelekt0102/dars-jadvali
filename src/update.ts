// Play Market'da yangi versiya chiqsa, Google'ning «Update available» oynasi (Android). Undagi xato dasturga ta'sir qilmaydi.
import { requireOptionalNativeModule } from 'expo';

import { saved } from './store';
import { mayOffer } from './updateRule';

type Native = { check(offer: boolean): Promise<'shown' | 'none' | 'error'> };

const native = requireOptionalNativeModule<Native>('KazanUpdate');
let checking = false;

/** Dastur ochilganda va unga qaytilganda: yangi versiya kuniga bir marta taklif qilinadi, boshlangani davom ettiriladi. */
export async function checkUpdate() {
  if (!native || checking) return;
  checking = true;

  try {
    const offer = mayOffer(await saved.updateAsked(), Date.now());
    if ((await native.check(offer)) === 'shown' && offer) await saved.setUpdateAsked(Date.now());
  } catch (error) {
    console.warn('Yangilanish tekshirilmadi', error);
  } finally {
    checking = false;
  }
}
