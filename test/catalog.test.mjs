import test from 'node:test';
import assert from 'node:assert/strict';
import { assignmentChoices } from '../public/catalog.js';
import { formatKeycode } from '../public/keycodes.js';
import { setLanguage } from '../public/locale.js';

function find(query, options = {}) {
  const params = { query, group: '常用', layerCount: 6, macroCount: 16, kind: 'key', system: 'windows', ...options };
  return assignmentChoices(params, code => formatKeycode(code, params.system)).map(item => item.code);
}

test('Fn searches put the matching momentary layer first and identify the target system', () => {
  assert.deepEqual(find('Fn').slice(0, 6), [3, 2, 1, 0, 4, 5].map(i => 0x5220 + i));
  assert.equal(find('fn', { system: 'mac' })[0], 0x5221);
  assert.equal(find('Fn', { layerCount: 4 })[0], 0x5220);
  const [first] = assignmentChoices({ layerCount: 6, query: 'Fn', system: 'windows', kind: 'key' }, formatKeycode);
  assert.equal(first.label, 'Windows · Fn');
  assert.equal(first.detail, '按住切换 · 层 3');
});

test('common actions keep their positions as the physical key changes', () => {
  const common = find('');
  assert.ok(common.includes(0x4a));
  assert.deepEqual(find('', { selected: 0x4a }), common);
  assert.deepEqual(find('', { selected: 0x04 }), [...common, 0x04]);
});

test('both Fn layers keep inheritance available after assigning an ordinary key', () => {
  for (const layer of [1, 3]) {
    const inherited = find('', { layer, selected: 1 });
    assert.ok(inherited.includes(0x4a));
    assert.deepEqual(inherited, find('', { layer, selected: 0x4a }));
    assert.equal(inherited.filter(code => code === 1).length, 1);
    assert.deepEqual(find('沿用基础层', { layer }), [1]);
  }
  assert.ok(!find('', { layer: 2 }).includes(1));
  assert.ok(!find('', { layer: 1, layerCount: 4 }).includes(1));
});

test('arrow names and fullwidth or ordinary minus signs resolve to the intended action', () => {
  for (const query of ['向上', '上箭头', 'Up Arrow', '↑']) assert.equal(find(query)[0], 0x52);
  assert.equal(find('向上翻页')[0], 0x4b);
  assert.equal(find('向下')[0], 0x51);
  for (const query of ['音量-', '音量−', '音量－', '调低音量', 'Volume Down']) assert.equal(find(query)[0], 0xaa);
  assert.equal(find('背光-')[0], 0x7803);
  assert.equal(find('－')[0], 0x2d);
});

test('search across categories ranks full labels before partial matches and accepts key legends', () => {
  assert.equal(find('F1', { group: '媒体灯光' })[0], 0x3a);
  assert.equal(find('Bksp')[0], 0x2a);
  assert.equal(find('ScrLk')[0], 0x47);
  assert.equal(find('PgUp', { kind: 'chord', side: 'right', mask: 3 })[0], 0x134b);
  assert.equal(find('Arrow Down')[0], 0x51);
  assert.equal(find('0x004E')[0], 0x4e);
  assert.equal(find('Copy')[0], 0x0106);
  assert.equal(find('Cmd + C', { system: 'mac' })[0], 0x0806);
  setLanguage('en');
  assert.equal(find('复制', { system: 'mac' })[0], 0x0806);
});

test('Mac search accepts modifier names, sides, shortcuts and Return', () => {
  const mac = { system: 'mac' };
  setLanguage('en');
  assert.deepEqual(find('Command', mac).slice(0, 2), [0xe3, 0xe7]);
  assert.equal(find('Right Option', mac)[0], 0xe6);
  assert.equal(find('Command+C', mac)[0], 0x0806);
  assert.equal(find('Return', mac)[0], 0x28);
  setLanguage('zh-CN');
  assert.equal(find('左 Control', mac)[0], 0xe0);
  assert.equal(find('右 Command', mac)[0], 0xe7);
});

test('modifier choices list each shortcut once and keep preset names searchable', () => {
  const ctrl = { kind: 'chord', side: 'left', mask: 1 };
  assert.deepEqual(find('C', ctrl), [0x0106]);
  assert.deepEqual(find('Ｓ', { ...ctrl, side: 'right', mask: 3 }), [0x1316]);
  assert.deepEqual(find('⌘C', { ...ctrl, system: 'mac', mask: 8 }), [0x0806]);
  assert.equal(find('', ctrl).filter(code => code === 0x0106).length, 1);
  assert.deepEqual(find('Ctrl+C', ctrl).filter(code => code === 0x0106), [0x0106]);
  assert.deepEqual(find('复制', ctrl), [0x0106]);
  assert.deepEqual(find('复制', { ...ctrl, side: 'right' }), []);
});

test('macro search keeps names distinct from shortcuts and finds numbered slots', () => {
  const options = { kind: 'macro', macroNames: ['Print', 'Copy'] };
  assert.deepEqual(find('Copy', options), [0x7701]);
  assert.equal(find('M1', options)[0], 0x7700);
  assert.deepEqual(find('M16', options), [0x770f]);
  assert.deepEqual(find('M16'), []);
});
