// App Store'da yangi versiya chiqsa, kuniga bir marta taklif qilinadi (Apple'ning tayyor oynasi yo'q, ma'lumot ochiq katalogdan).
import Constants from 'expo-constants';
import { Alert, Linking } from 'react-native';

import { saved } from './store';
import { TEXTS } from './texts';
import { isNewer, mayOffer } from './updateRule';

let checking = false;

export async function checkUpdate() {
  if (checking) return;
  checking = true;

  try {
    if (!mayOffer(await saved.updateAsked(), Date.now())) return;
    const id = Constants.expoConfig?.ios?.bundleIdentifier;
    const response = await fetch(`https://itunes.apple.com/lookup?bundleId=${id}&country=uz&t=${Math.floor(Date.now() / 3_600_000)}`);
    const app = (await response.json())?.results?.[0];
    if (!isNewer(app?.version, Constants.expoConfig?.version) || !String(app.trackViewUrl).startsWith('https://apps.apple.com/')) return;

    const t = TEXTS[await saved.lang()];
    Alert.alert(t.updateTitle, t.updateText(app.version), [
      { text: t.widgetLater, style: 'cancel' },
      { text: t.updateNow, onPress: () => { Linking.openURL(app.trackViewUrl).catch(() => {}); } },
    ]);
    await saved.setUpdateAsked(Date.now());
  } catch {
    // internet yo'q yoki ilova hali App Store'da emas
  } finally {
    checking = false;
  }
}
