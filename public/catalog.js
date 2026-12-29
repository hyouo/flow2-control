import { tr } from './locale.js';
import { english } from './messages.js';
import { hexCode, keyCatalog, withModifiers } from './keycodes.js';

const commonActions = new Set(['Enter', 'Esc', 'Backspace', 'Tab', 'Space', 'Insert', 'Home', 'Page Up', 'Delete', 'End', 'Page Down', '复制', '粘贴']);
export const shortFaces = {
  'Caps Lock': 'Caps', 'Scroll Lock': 'ScrLk', Backspace: 'Bksp', Insert: 'Ins', Delete: 'Del', 'Page Up': 'PgUp', 'Page Down': 'PgDn',
  Ctrl: 'LCtrl', Shift: 'LShift', Alt: 'LAlt', Win: 'LWin',
};
export const macModifiers = ['Control', 'Shift', 'Option', 'Command'];
const aliases = { '屏幕亮度 +': 'Display brightness +', '屏幕亮度 −': 'Display brightness −', '←': 'ArrowLeft', '↑': 'ArrowUp', '→': 'ArrowRight', '↓': 'ArrowDown', PrtSc: 'PrintScreen', Esc: 'Escape', Enter: 'Return' };
const normalize = (text) => text.toLowerCase().replace(/\s+/g, '');

export function assignmentChoices({ layerCount, macroCount, system, macroNames, kind, group, selected, query, mask, side }, describe) {
  const needle = normalize(query);
  const chords = kind === 'chord';
  const macroSlots = kind === 'macro';
  const common = kind === 'key' && !needle && group === '常用';
  let currentKey;
  const exact = [], matches = [];
  for (const key of keyCatalog(layerCount, macroCount, system, macroNames)) {
    if (macroSlots !== (key.group === '宏')) continue;
    const basic = key.code >= 4 && key.code <= 0x73;
    const preset = key.group === '快捷键';
    if (chords && !basic && !preset) continue;
    if (chords && preset && mask) {
      if (!needle || withModifiers(key.code & 255, mask, side) !== key.code) continue;
      if (exact.some(item => item.code === key.code) || matches.some(item => item.code === key.code)) continue;
    }
    if (kind === 'key' && !needle && group !== '全部') {
      const inCategory = common ? commonActions.has(key.label) || key.code === selected : key.group === group;
      if (!inCategory) continue;
    }
    const code = chords && basic ? withModifiers(key.code, mask, side) : key.code;
    const name = macroSlots ? key.label : tr(key.label);
    const mapped = describe(code);
    const slot = macroSlots ? 'M' + (code - 0x7700 + 1) : '';
    const modifier = key.group === '修饰键';
    let label = (chords && basic) || modifier ? mapped : name;
    const macName = modifier && system === 'mac' ? macModifiers[code & 3] : '';
    const hint = slot || (preset ? mapped : tr(key.hint));
    let detail = hint !== label && (needle || macroSlots || preset || key.group === '层切换') ? hint : '';
    if (macName && (needle || group === '修饰键')) detail = code < 0xe4 ? tr`左 ${macName}` : tr`右 ${macName}`;
    const layer = code - 0x5220;
    if (layerCount === 6 && layer >= 0 && layer < 6) {
      label = ['macOS · ' + tr('基础'), 'macOS · Fn', 'Windows · ' + tr('基础'), 'Windows · Fn', tr('服务层 4'), tr('服务层 5')][layer];
      detail = tr`按住切换 · 层 ${layer}`;
    }
    const choice = { code, label, detail };
    if (chords && basic && mask && !needle) choice.baseLabel = name;
    if (!needle) {
      if (common && !commonActions.has(key.label)) {
        currentKey = key.group === '层切换' ? { code, label, baseLabel: key.hint } : choice;
      } else matches.push(choice);
      continue;
    }
    const terms = [name, key.label, key.hint, tr(key.hint), slot, mapped, label, detail];
    if (macName) terms.push(macName, detail);
    if (system === 'mac' && preset) terms.push(key.hint.replace('Cmd', 'Command'));
    if (!macroSlots) terms.push(english[key.label], shortFaces[key.label], shortFaces[mapped], aliases[key.label]);
    if (needle.startsWith('0x')) terms.push(hexCode(code));
    const words = terms.filter(Boolean).map(normalize);
    if (words.includes(needle)) exact.push(choice);
    else if (words.some(word => word.includes(needle))) matches.push(choice);
  }
  if (currentKey) matches.push(currentKey);
  const results = exact.concat(matches);
  if (layerCount === 6 && kind === 'key' && needle === 'fn') {
    const layers = system === 'mac' ? [1, 0, 3, 2, 4, 5] : [3, 2, 1, 0, 4, 5];
    const rank = layers.map(layer => 0x5220 + layer);
    const priority = code => rank.includes(code) ? rank.indexOf(code) : rank.length;
    results.sort((a, b) => priority(a.code) - priority(b.code));
  }
  return results;
}
