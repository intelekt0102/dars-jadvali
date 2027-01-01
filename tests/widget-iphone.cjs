// iPhone vidjetining chizmasini uning haqiqiy ishga tushirgichida (ExpoWidgets.bundle) tekshiradi. GitHub'da Xcode yig'masidan keyin ishlaydi.
// Reliz yig'mada xato chizma jim bo'sh chiqadi, shuning uchun shu yerda ushlanadi.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const babel = require('@babel/core');
require('tsx/cjs');
const { demoState } = require('../src/demo');
const { TEXTS } = require('../src/texts');
const { trimFrames, widgetFrames } = require('../src/widgetData');

const file = path.join(__dirname, '../src/widgetIphone.tsx');
const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), {
  filename: file, presets: ['babel-preset-expo'], babelrc: false, configFile: false,
  caller: { name: 'metro', platform: 'ios', engine: 'hermes', isDev: false, bundler: 'metro' },
});
const layout = vm.runInNewContext(code.match(/KazanLessons\s*=\s*("(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`|'(?:[^'\\]|\\.)*')/)[1]);
const phone = vm.createContext({ console });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../node_modules/expo-widgets/bundle/build/ExpoWidgets.bundle'), 'utf8'), phone);
phone.__expoWidgetLayout = vm.runInContext(`(${layout})`, phone);

const VIEWS = ['VStackView', 'HStackView', 'TextView', 'SpacerView'];
const words = (node) => {
  if (Array.isArray(node)) return node.flatMap(words);
  if (!node || typeof node !== 'object') return [];
  assert.ok(VIEWS.includes(node.type), `noma'lum qism: ${node.type}`);
  for (const modifier of node.props.modifiers ?? []) assert.ok(modifier.$type);
  return node.type === 'TextView' ? [node.props.text] : words(node.props.children);
};

const now = Date.parse('2027-01-11T10:00:00+05:00');
let count = 0;

for (const lang of ['uz', 'ru']) {
  const open = { ...demoState(now, lang), premium: true, until: null };
  const partial = {...open, sites:open.sites.map(s => s.site === 'uz' ? {...s, updated:null} : s)};
  assert.ok(widgetFrames(partial, now, TEXTS[lang])[0].partial);
  for (const state of [open, partial, null, { ...open, premium: false }]) {
    for (const { at, ...props } of trimFrames(widgetFrames(state, now, TEXTS[lang]), TEXTS[lang])) {
      for (const widgetFamily of ['systemSmall', 'systemMedium', 'accessoryRectangular']) {
        for (const colorScheme of ['light', 'dark']) {
          const text = words(phone.__expoWidgetRender(JSON.parse(JSON.stringify(props)), { widgetFamily, colorScheme, timestamp: at || now }));
          assert.equal(text[0], props.title);
          const body = text.join(' ');
          if (props.rows.length) assert.ok(props.rows.some((row) => body.includes(row.time) && body.includes(row.text)), body);
          else assert.ok(body.includes(props.note), body);
          if (props.partial) assert.ok(text.includes(TEXTS[lang].widgetPartial('uz')), body);
          count++;
        }
      }
    }
  }
}

console.log(`PASS iPhone vidjeti: ${count} ta chizma`);
