# Kazan Schedule (Android, keyin iPhone)

Qozon Islom universiteti talabalari uchun **norasmiy** jadval dasturi. Sinov versiyasi 0.1.

## APK olish
1. Shu papkadagi fayllarni GitHub'dagi YANGI repository'ga yuklang (bot repository'siga emas!).
2. `Settings → Secrets and variables → Actions → Variables → New variable`: nomi `API_URL`, qiymati — Railway bergan manzil (`https://...up.railway.app`). Bu qadamsiz dastur faqat «namuna» rejimida ishlaydi.
3. `Actions → Android APK` tugashini kuting, pastdagi `dars-jadvali-apk` ni yuklab oling. Ichidagi `app-release.apk` ni telefonga o'rnating.

API_URL keyin qo'shilsa: `Actions → Android APK → Run workflow`.

## Tuzilishi
- `App.tsx` — holat, yangilash, ekranlar orasida yurish
- `src/screens.tsx` — ekranlar; `src/ui.tsx` — umumiy bo'laklar; `src/texts.ts` — o'zbekcha va ruscha matnlar
- `src/logic.ts` — vaqt, keyingi dars, eslatmalar rejasi (`tests/` da sinaladi)
- `src/notify.ts` — eslatmalar va fonda tekshirish; `src/store.ts` — telefon xotirasi va server
- `src/demo.ts` — hisobsiz ko'rish uchun namuna
- Server — botdagi `mobile_api.py`

Tekshirish: `npm ci && npm run check`. Hozir APK sinov kaliti bilan imzolanadi; Google Play uchun alohida kalit kerak bo'ladi.
