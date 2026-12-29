import { tr } from './locale.js';
import { english } from './messages.js';
import { hexCode, keyCatalog, withModifiers } from './keycodes.js';

const commonActions = new Set(['Enter', 'Esc', 'Backspace', 'Tab', 'Space', 'Insert', 'Home', 'Page Up', 'Delete', 'End', 'Page Down', '复制', '粘贴']);
export const shortFaces = {
  'Caps Lock': 'Caps', 'Scroll Lock': 'ScrLk', Backspace: 'Bksp', Insert: 'Ins', Delete: 'Del', 'Page Up': 'PgUp', 'Page Down': 'PgDn',
  Ctrl: 'LCtrl', Shift: 'LShift', Alt: 'LAlt', Win: 'LWin',
};
export const macModifiers = ['Control', 'Shift', 'Option', 'Command'];
const aliases = {
  '屏幕亮度 +': ['Display brightness +', '调高屏幕亮度'], '屏幕亮度 −': ['Display brightness −', '调低屏幕亮度'],
  '音量 +': ['调高音量', '增大音量', 'Volume Up'], '音量 −': ['调低音量', '减小音量', 'Volume Down'],
  '←': ['ArrowLeft', 'Left Arrow', '向左', '左箭头', '左方向键'], '→': ['ArrowRight', 'Right Arrow', '向右', '右箭头', '右方向键'],
  '↑': ['ArrowUp', 'Up Arrow', '向上', '上箭头', '上方向键'], '↓': ['ArrowDown', 'Down Arrow', '向下', '下箭头', '下方向键'],
  PrtSc: ['PrintScreen'], Esc: ['Escape'], Enter: ['Return'],
};
const normalize = (text) => text.normalize('NFKC').toLowerCase().replace(/\s+/g, '').replaceAll('−', '-');

export function assignmentChoices({ layerCount, layer, macroCount, system, macroNames, kind, group, selected, query, mask, side }, describe) {
  const needle = normalize(query);
  const fn = layerCount === 6 && (layer === 1 || layer === 3);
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
    // A single letter names the base key. Don't match the C in every Ctrl chord.
    if (chords && mask && /^[a-z0-9]$/.test(needle) && normalize(key.label) !== needle) continue;
    if (chords && preset && mask) {
      if (!needle || withModifiers(key.code & 255, mask, side) !== key.code) continue;
      if (exact.some(item => item.code === key.code) || matches.some(item => item.code === key.code)) continue;
    }
    if (kind === 'key' && !needle && group !== '全部') {
      const inCategory = common ? commonActions.has(key.label) || key.code === selected || (fn && key.code === 1) : key.group === group;
      if (!inCategory) continue;
    }
    const code = chords && basic ? withModifiers(key.code, mask, side) : key.code;
    const name = macroSlots ? key.label : tr(key.label);
    const mapped = describe(code);
    const slot = macroSlots ? 'M' + (code - 0x7700 + 1) : '';
    const modifier = key.group === '修饰键';
    let label = (chords && basic) || modifier ? mapped : name;
    if (fn && code === 1) label = tr('沿用基础层');
    const macName = modifier && system === 'mac' ? macModifiers[code & 3] : '';
    const hint = slot || (preset ? mapped : tr(key.hint));
    let detail = hint !== label && (needle || macroSlots || preset || key.group === '层切换') ? hint : '';
    if (macName && (needle || group === '修饰键')) detail = code < 0xe4 ? tr`左 ${macName}` : tr`右 ${macName}`;
    const target = code - 0x5220;
    if (layerCount === 6 && target >= 0 && target < 6) {
      label = ['macOS · ' + tr('基础'), 'macOS · Fn', 'Windows · ' + tr('基础'), 'Windows · Fn', tr('服务层 4'), tr('服务层 5')][target];
      detail = tr`按住切换 · 层 ${target}`;
    }
    const choice = { code, label, detail };
    if (chords && basic && mask && !needle) choice.baseLabel = name;
    if (!needle) {
      if (common && !commonActions.has(key.label) && !(fn && code === 1)) {
        currentKey = key.group === '层切换' ? { code, label, baseLabel: key.hint } : choice;
      } else matches.push(choice);
      continue;
    }
    const terms = [name, key.label, key.hint, tr(key.hint), slot, mapped, label, detail];
    if (macName) terms.push(macName, detail);
    if (system === 'mac' && preset) terms.push(key.hint.replace('Cmd', 'Command'));
    if (!macroSlots) terms.push(english[key.label], shortFaces[key.label], shortFaces[mapped], ...(aliases[key.label] || []));
    if (needle.startsWith('0x')) terms.push(hexCode(code));
    const words = terms.filter(Boolean).map(normalize);
    if (words.includes(needle)) exact.push(choice);
    else if (words.some(word => word.includes(needle))) matches.push(choice);
  }
  if (currentKey) matches.push(currentKey);
  if (chords && exact.length && /[+⌘⌃⌥⇧]/.test(needle)) return exact;
  const results = exact.concat(matches);
  if (layerCount === 6 && kind === 'key' && needle === 'fn') {
    const layers = system === 'mac' ? [1, 0, 3, 2, 4, 5] : [3, 2, 1, 0, 4, 5];
    const rank = layers.map(layer => 0x5220 + layer);
    const priority = code => rank.includes(code) ? rank.indexOf(code) : rank.length;
    results.sort((a, b) => priority(a.code) - priority(b.code));
  }
  return results;
}
