# Kazan Schedule (Android va iPhone)

Qozon Islom universiteti talabalari uchun dars jadvali va eslatmalar ilovasi.

## Reja

«Reja» bo‘limida test, topshiriq va imtihonlar qo‘lda kiritiladi. Muddatlar Toshkent vaqti bo‘yicha hisoblanadi.
Shaxsiy vazifalar shu qurilmada saqlanadi. Hisobdan chiqishda vazifalarni saqlash yoki o‘chirish mumkin. Namuna rejimidagi vazifalar undan chiqishda o‘chadi.

## Sinovlar

- `npm ci` va `npm run check` TypeScript, jadval, Reja va ikki platformadagi bildirishnomalarni soxta qurilmalar bilan tekshiradi.
- `chatgpt-dev` va `claude-dev` tarmoqlarida odatiy dastur o‘zgarishlari uchun Linux tekshiruvi yetarli. iPhone simulyatori zarur bo‘lsa, ilova yoki iOS sinov fayllari o‘zgargan pushning oxirgi commit xabariga `[ios-test]` qo‘shing. `testing`da bunday o‘zgarishlar simulyatorni avtomatik ishga tushiradi.
- iPhone vidjetini Xcode’siz tekshirish uchun loyiha ildizida `node node_modules/expo-widgets/scripts/build-bundle.mjs` va `node tests/widget-iphone.cjs` buyruqlarini bajaring. Haqiqiy Apple va Firebase xabarlari hamda bosh ekrandagi vidjet alohida qurilmada tekshiriladi.

## APK yig‘ish

1. GitHub Actions uchun API_URL o‘zgaruvchisiga serverning HTTPS manzilini kiriting. Usiz faqat namuna rejimi ishlaydi.
2. Firebase talab qilinsa, GOOGLE_SERVICES_JSON nomli GitHub Actions secret qiymatiga Android ilovasining google-services.json matnini joylang. Serverning FIREBASE_KEY kalitini bu yerga qo‘ymang.
3. Actions → Android APK → Run workflow orqali sinov branch’ini tanlang. Push kerak bo‘lsa require_push parametrini yoqing. Bu holda konfiguratsiyasiz yig‘ish xato bilan to‘xtaydi.
4. Ish tugagach dars-jadvali-apk artefaktini oching. APK imzolash kaliti eski nusxadan farq qilsa, yangilab o‘rnatish ishlamasligi mumkin. O‘chirishdan avval shaxsiy vazifalarni saqlang.

## Tuzilishi
- `App.tsx` — holat, yangilash, ekranlar orasida yurish
- `src/screens.tsx` — ekranlar; `src/ui.tsx` — umumiy bo'laklar; `src/texts.ts` — o'zbekcha va ruscha matnlar
- `src/logic.ts` — vaqt, keyingi dars, eslatmalar rejasi (`tests/` da sinaladi)
- `src/notify.ts` — eslatmalar va fonda tekshirish; `src/store.ts` — telefon xotirasi va server
- `src/demo.ts` — hisobsiz ko'rish uchun namuna
- Server — botdagi `mobile_api.py`

Tekshirish: `npm ci && npm run check`. Hozir APK sinov kaliti bilan imzolanadi; Google Play uchun alohida kalit kerak bo'ladi.

Push (Firebase): `google-services.json` ni loyiha ildiziga qo'ying (repozitoriyga yuklanmaydi). U bo'lmasa ham ilova yig'iladi, faqat push ishlamaydi.

## Vidjet (Android)

`src/widgetData.ts` vidjet ko'rinishlarini oldindan, vaqti bilan tuzadi; `modules/kazan-widget` (Kotlin) vaqtiga mosini chizadi va keyingisiga budilnik qo'yadi (telefonni uyg'otmaydi). Shuning uchun internetsiz va ilova yopiq bo'lsa ham ishlaydi. Premium bilan ochiladi. Android vidjetni o'zi qo'ydirmaydi: hisobga kirilgach bir marta taklif qilinadi, keyin Sozlamalardan.

## Yangilanish haqida xabar (Android)

Play Market'da yangi versiya chiqsa, ilova ochilganda Google'ning «Update available» oynasi chiqadi (`modules/kazan-update`, In-App Updates, IMMEDIATE). Yopilsa, bir kundan keyin yana so'raladi. Faqat Play Market'dan o'rnatilgan ilovada ishlaydi. Har yangi versiyada `app.json` dagi `versionCode` oshirilishi shart.
