import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { makeBackup, readBackup } from '../public/model.js';
import { replaceMacro } from '../public/macros.js';
import { project } from '../release.mjs';

const root = new URL('dist/', project);
const { VERSION } = await import(new URL('release.js', root));
const maps = readBackup(await readFile(new URL('examples/navigation.json', root), 'utf8'), 6).keymaps;
maps[0][13] = maps[2][13] = 0x49;
maps[2][14] = 0x7700;
maps[3].splice(1, 12, 0xbe, 0xbd, 0x7e07, 0xb4, 0x7803, 0x7804, 0xac, 0xae, 0xab, 0xa8, 0xaa, 0xa9);
maps[3].splice(16, 4, 0x7793, 0x7794, 0x7795, 0x7785);
maps[3][30] = 0x7e00;
maps[3][81] = 0x7e0d;
maps[3][13] = 0x7e0c;
maps[3][28] = 0x5225;
maps[3][68] = 0x5200;

const macros = replaceMacro(Array(2976).fill(0), 16, 0, Array.from({ length: 80 }, () => ({ type: 'tap', value: 4 })));

function installSample({ maps, macros }) {
  const light = { 1: 127, 2: 0 };
  const deviceEvents = [];
  class SampleKeyboard extends EventTarget {
    vendorId = 0x388d;
    productId = 2;
    reportCount = 0;
    collections = [{ usagePage: 0xff60, usage: 0x61 }];
    async open() { deviceEvents.push('open'); this.opened = true; }
    async close() { this.opened = false; }
    async sendReport(_id, packet) {
      this.reportCount++;
      const r = new Uint8Array(packet);
      if (this.unsupported?.includes(r[0])) r[0] = 255;
      const address = (r[1] << 8) | r[2];
      switch (r[0]) {
        case 1: r[2] = 12; break;
        case 17: r[1] = 6; break;
        case 12: r[1] = 16; break;
        case 13: r[1] = 11; r[2] = 160; break;
        case 14: r.set(macros.slice(address, address + r[3]), 4); break;
        case 15: macros.splice(address, r[3], ...r.slice(4, 4 + r[3])); break;
        case 18: {
          const words = maps.flat();
          for (let i = 0; i < r[3]; i += 2) { const code = words[(address + i) / 2]; r[i + 4] = code >> 8; r[i + 5] = code & 255; }
          break;
        }
        case 4:
        case 5: {
          const pos = r[2] * 15 + r[3];
          if (r[0] === 5) maps[r[1]][pos] = (r[4] << 8) | r[5];
          const value = maps[r[1]][pos];
          r[4] = value >> 8; r[5] = value & 255; break;
        }
        case 7: light[r[2]] = r[3]; break;
        case 8: r[3] = light[r[2]]; break;
        case 9: break;
        default: r[0] = 255;
      }
      this.dispatchEvent(Object.assign(new Event('inputreport'), { reportId: 0, data: new DataView(r.buffer) }));
    }
  }
  if (!localStorage.getItem('flow2-control.macro-names')) localStorage.setItem('flow2-control.macro-names', JSON.stringify(['Copy selection to clipboard and return to editor', ...Array(15).fill('')]));
  const device = new SampleKeyboard();
  const hid = Object.assign(new EventTarget(), { deviceEvents, device, getDevices: async () => [], requestDevice: async () => [device] });
  Object.defineProperty(navigator, 'hid', { value: hid, configurable: true });
}

const prefix = '/flow2-control/';
let previousRelease = true;
const mime = { js:'text/javascript', css:'text/css', html:'text/html', woff2:'font/woff2', json:'application/json', png:'image/png', webp:'image/webp', svg:'image/svg+xml' };
const server = http.createServer(async (req, res) => {
  const path = new URL(req.url,'http://localhost').pathname;
  if (!path.startsWith(prefix)) { res.writeHead(404).end(); return; }
  const name = path.slice(prefix.length) || 'index.html';
  try {
    let bytes = await readFile(new URL(name, root));
    if (previousRelease && name === 'release.js') bytes = bytes.toString().replace(VERSION, '0.0.0');
    res.writeHead(200, { 'Content-Type': mime[name.split('.').at(-1)] || 'text/plain', 'Cache-Control': 'max-age=600' }).end(bytes);
  } catch { res.writeHead(404).end(); }
});
server.listen(0, '127.0.0.1'); await once(server,'listening');
const browser = await chromium.launch({
  channel: process.env.FLOW2_BROWSER || 'chrome', headless: true, ignoreDefaultArgs: ['--hide-scrollbars'],
});
const base = 'http://127.0.0.1:' + server.address().port + prefix;
const actionTimeout = process.env.CI ? 30000 : 6000;
const errors = [];
async function capture(page, name) {
  if (!process.env.FLOW2_SCREENSHOTS) return;
  await mkdir(process.env.FLOW2_SCREENSHOTS,{recursive:true});
  await page.screenshot({path:process.env.FLOW2_SCREENSHOTS+'/'+name+'.png'});
}

async function checkEditingContinuity() {
  const context = await browser.newContext({ locale:'zh-CN', viewport:{ width:1440, height:900 }, reducedMotion:'no-preference' });
  await context.addInitScript(installSample, { maps, macros });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(actionTimeout);
  const q = selector => page.locator(selector);
  const click = selector => q(selector).click();
  const press = key => page.keyboard.press(key);
  const ins = '#keyboard [data-position="0,13"]';
  await page.goto(base);
  await q('#connect').press('Enter');
  await q('#keyboard .key:focus').waitFor();
  assert.equal(await q('#keyboard .key.is-selected').count(),0);
  await q('#system-layer').selectOption('windows');
  await click('#keyboard [data-position="3,1"]');
  await q('#category').selectOption('全部');
  await click('#search');
  await q('#catalog button').nth(4).hover();
  for (let i = 0; i < 4; i++) await press('ArrowDown');
  const focused = (await q('#catalog button:focus').getAttribute('title')).split(' · ')[0];
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await q('#keyboard .choice-preview').textContent(), 'A → ' + focused);
  await press('Enter');
  assert.equal(await q('#draft-mapping').textContent(), focused);
  await click('#undo');
  await click('[data-layer="3"]');
  assert.equal(await q('#category').inputValue(), '常用');
  assert.ok(await q('#catalog [data-code="1"]').isVisible());
  assert.ok(await q('#catalog [data-code="74"]').isVisible());
  await click('[data-layer="2"]');
  await click(ins);
  await q('#search').fill('音量-');
  await q('#search-results-status').filter({ hasText:/回车应用.*音量/ }).waitFor({state:'attached'});
  assert.equal(await q('#catalog button').first().getAttribute('data-code'), '170');
  await q('#search').fill('Home');
  await press('Enter');
  await q('#save').press('Enter');
  await q('#test-saved-key:focus').waitFor();
  await click('#close-result');
  await q('#search').fill('End');
  await press('Enter');
  await click('#review');
  await q('#review-save').press('Enter');
  await q('#test-saved-key:focus').waitFor();
  await click('#close-result');
  await click('[data-kind="chord"]');
  const ctrl = q('input[name="modifier"][value="1"]');
  await ctrl.check();
  await q('#search').fill('C');
  assert.equal(await q('#catalog button').count(),1);
  await press('Enter');
  assert.equal(await q('#draft-mapping').textContent(),'Ctrl+C');
  await click('[data-view=device]');
  await click('#review'); await click('#discard-all');
  await q('#recover-edits:focus').waitFor();
  await press('Enter');
  assert.ok(await q('#recover-edits').isHidden());
  assert.ok(await q('#review').isEnabled());
  await click('#workbench');
  await click('#connect'); await q('#connection-dot.online').waitFor({state:'hidden'});
  await q('#connect').press('Enter');
  await q('#restore-draft:focus').waitFor();
  await press('Enter'); await click('#action-confirm');
  assert.equal(await q('#draft-mapping').textContent(),'Ctrl+C');
  assert.equal(await q('[data-kind="chord"]').getAttribute('aria-pressed'),'true');
  assert.ok(await ctrl.isChecked());
  await click('#connect'); await q('#connection-dot.online').waitFor({state:'hidden'});
  const draft = () => page.evaluate(() => localStorage.getItem('flow2-control.draft'));
  const stored = await draft();
  await page.reload();
  await click('#open-draft');
  assert.match(await q('#draft-info').textContent(),/1 项更改/);
  const [file] = await Promise.all([page.waitForEvent('download'), click('#export-draft')]);
  const downloaded = JSON.parse(await readFile(await file.path(),'utf8'));
  assert.deepEqual(downloaded, JSON.parse(stored).draft);
  assert.equal(downloaded.keymaps[2][13],0x0106);
  assert.equal(await draft(),stored);
  assert.deepEqual(await page.evaluate(() => navigator.hid.deviceEvents),[]);
  await click('#workbench');
  await page.evaluate(() => { navigator.hid.device.open = async () => { throw new Error('Failed to open the device.'); }; });
  await q('#connect').press('Enter');
  await q('#notice').filter({hasText:/无法打开键盘/}).waitFor();
  assert.doesNotMatch(await q('#notice').textContent(),/Failed to open/);
  assert.equal(await draft(),stored);
  await page.evaluate(() => { delete navigator.hid.device.open; });
  await click('#connect');
  await click('#restore-draft'); await click('#action-confirm');
  await q(ins + ':focus').waitFor();
  assert.equal(await q('#system-layer').inputValue(), 'windows');
  assert.equal(await q('#draft-mapping').textContent(),'Ctrl+C');
  assert.equal(await q('[data-kind="chord"]').getAttribute('aria-pressed'),'true');
  assert.ok(await ctrl.isChecked());
  await context.close();
}

async function checkKeyboardNavigation() {
  const context = await browser.newContext({ locale:'zh-CN', viewport:{width:1366,height:768}, reducedMotion:'reduce' });
  await context.addInitScript(installSample, { maps, macros });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(actionTimeout);
  const q = selector => page.locator(selector);
  await page.goto(base);
  await q('#keyboard .key').first().waitFor();
  await q('#finish-picker [value=graphite]').check();
  await page.reload();
  await q('#keyboard .key').first().waitFor();
  assert.equal(await q('html').getAttribute('data-finish'),'graphite');
  await q('#theme').click();
  await q('[data-view=device]').click();
  await q('#finish-setting [value=silver]').check();
  await q('#workbench').press('Enter');
  assert.ok(await q('[data-view=keymap]:focus').isVisible());
  assert.equal(await q('html').getAttribute('data-finish'),'silver');
  assert.equal(await q('html').getAttribute('data-theme'),'dark');
  await q('[data-view=device]').click();
  await q('#finish-auto').check();
  assert.equal(await q('html').getAttribute('data-finish'),'graphite');
  await q('#workbench').click();
  await q('#theme').click();
  assert.equal(await q('html').getAttribute('data-finish'),'silver');
  assert.equal(await q('#layout-preview').evaluate(board => board.getAnimations({subtree:true}).length), 0,
    'reduced motion should apply the new finish immediately');

  await page.emulateMedia({ reducedMotion:'no-preference' });
  const duringFade = await page.evaluate(() => {
    const theme = document.querySelector('#theme');
    const board = document.querySelector('#layout-preview');
    const keys = [...board.querySelectorAll('button.key')];
    const centers = keys.map(key => {
      const {x,y,width,height} = key.getBoundingClientRect();
      return [x + width / 2, y + height / 2];
    });
    theme.click();
    // Sample an intermediate frame without depending on the test machine's frame rate.
    const animations = board.getAnimations({subtree:true});
    for (const animation of animations) {
      animation.pause();
      animation.currentTime = animation.effect.getTiming().duration / 2;
    }
    const fading = animations.some(animation => {
      if (animation.transitionProperty !== 'opacity') return false;
      const opacity = Number(getComputedStyle(animation.effect.target).opacity);
      return opacity > 0 && opacity < 1;
    });
    const reachable = keys.filter((key,i) => key.contains(document.elementFromPoint(...centers[i]))).length;
    theme.click();
    return { fading, reachable, finish:document.documentElement.dataset.finish };
  });
  assert.deepEqual(duringFade, {fading:true, reachable:84, finish:'silver'});
  await page.emulateMedia({ reducedMotion:'reduce' });
  // Both the compact board and the low-light preview have their own case shadows.
  for (const [view,width,height] of [['keymap',390,844],['lighting',1366,768]]) {
    await page.setViewportSize({width,height});
    await q('[data-view=' + view + ']').click();
    await page.emulateMedia({ reducedMotion:'no-preference' });
    const shadows = await q('#device-stage .keyboard-body:visible').evaluate(board => {
      const current = () => getComputedStyle(board).boxShadow;
      const start = current();
      document.getElementById('theme').click();
      const transitions = board.getAnimations();
      for (const transition of transitions) {
        transition.pause();
        transition.currentTime = transition.effect.getTiming().duration / 2;
      }
      const mid = current();
      for (const transition of transitions) transition.finish();
      return [start, mid, current()];
    });
    assert.equal(new Set(shadows).size, 3, view + ' case shadow jumped between finishes');
    await page.emulateMedia({ reducedMotion:'reduce' });
  }
  await q('[data-view=keymap]').click();
  assert.equal(await page.evaluate(() => navigator.hid.device.reportCount), 0);
  await q('#guide-demo').press('Enter');
  await q('#keyboard .key:focus').waitFor();
  assert.ok(await q('#pick-guide').isVisible());
  assert.equal(await q('#keyboard .key.is-selected').count(),0);
  await page.keyboard.press('Enter');
  assert.equal(await q('#savebar').isVisible(),false);
  await page.emulateMedia({forcedColors:'active'});
  const selected = q('#keyboard .key.is-selected');
  const space = q('#keyboard [data-position="5,6"]');
  assert.notEqual(await selected.evaluate(key => getComputedStyle(key).backgroundColor),
    await space.evaluate(key => getComputedStyle(key).backgroundColor), 'selected key vanished in forced colors');
  assert.notEqual(await space.evaluate(key => getComputedStyle(key).outlineStyle),'none', 'blank spacebar lost its outline');
  await page.emulateMedia({forcedColors:'none'});
  await q('#more-layer-label').press('Enter');
  await q('#advanced-layer').press('Tab');
  assert.equal(await q('#advanced-layers[open]').count(),0);
  await q('#category').selectOption('全部');
  assert.equal(await q('#catalog button').evaluateAll(nodes => nodes.filter(node => node.tabIndex === 0).length),1);
  await q('#catalog button').first().press('End');
  assert.ok(await q('#catalog button:last-child:focus').isVisible());
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  assert.ok(await q('#catalog button:nth-child(2):focus').isVisible());
  await page.keyboard.press('Tab');
  assert.equal(await q('#catalog :focus').count(),0);

  await q('[data-view=keymap]').press('ArrowRight');
  assert.ok(await q('[data-view=macros]:focus').isVisible());
  await q('.macro-slot').first().press('ArrowDown');
  assert.ok(await q('.macro-slot:nth-child(2)[aria-pressed=true]:focus').isVisible());
  for (const colorScheme of ['light','dark']) {
    await page.emulateMedia({ forcedColors: 'active', colorScheme });
    assert.ok(await q('.macro-slot[aria-pressed=true]').evaluate(button =>
      getComputedStyle(button).color === getComputedStyle(button.querySelector('.slot-id')).color),
      'the selected slot number must use the system highlight text color');
  }
  await page.emulateMedia({ forcedColors: 'none', colorScheme: 'light' });
  await q('#add-delay').click();
  await q('#undo').click();
  assert.match(await q('#macro-feedback').textContent(),/撤销/);
  assert.equal(await q('#notice').isVisible(),false);
  await q('[data-view=macros]').press('ArrowRight');
  await q('#brightness [aria-pressed=true]').press('End');
  assert.ok(await q('[data-level="4"][aria-pressed=true]:focus').isVisible());
  await q('#review').click();
  await q('#other-changes .change-undo').click();
  assert.ok(await q('#undo:focus').isVisible());
  assert.equal(await q('#review-dialog').isVisible(),false);
  await q('[data-view=lighting]').press('End');
  await q('[data-gesture=volume]').press('ArrowRight');
  assert.ok(await q('[data-gesture=screen]:focus').isVisible());
  assert.equal(await q('#keyboard .is-gesture').count(),1);
  const swipes = () => page.evaluate(() => document.getAnimations().filter(m => m.animationName === 'show-swipe').length);
  assert.equal(await swipes(),0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  assert.equal(await swipes(),2);
  await q('[data-gesture=toggle]').click();
  assert.equal(await swipes(),0);
  assert.deepEqual(await page.evaluate(() => navigator.hid.deviceEvents),[]);
  await context.close();
}

async function checkVerificationAndRecovery() {
  const context = await browser.newContext({ locale:'zh-CN', viewport:{width:1280,height:620}, reducedMotion:'reduce' });
  await context.addInitScript(installSample, { maps, macros: Array(2976).fill(0) });
  const page = await context.newPage();
  page.setDefaultTimeout(actionTimeout);
  page.on('pageerror', e => errors.push(e.message));
  const q = s => page.locator(s);
  const click = s => q(s).click();
  const press = key => page.keyboard.press(key);
  const changeIns = async key => {
    await click('#keyboard [data-position="0,13"]');
    await q('#search').fill(key); await press('Enter');
  };
  await page.goto(base);
  await q('#keyboard .key').first().waitFor();
  const board = await q('#layout-preview').boundingBox();
  assert.ok(board.width >= 740, 'the home keyboard should remain prominent in a short window');
  for (const id of ['#connect','#guide-demo']) {
    const box = await q(id).boundingBox();
    assert.ok(box.y + box.height <= page.viewportSize().height, id + ' is below the fold');
  }
  const lights = () => page.evaluate(() => [
    getComputedStyle(document.querySelector('#connection-dot')).backgroundColor,
    getComputedStyle(document.querySelector('#device-stage .keyboard-body'), '::after').backgroundColor,
  ]);
  const unlit = await lights();
  await click('#connect');
  await q('#connection-dot.online').waitFor({ state:'attached' });
  for (const color of await lights()) {
    const [r,g,b] = color.match(/\d+/g).map(Number);
    assert.ok(b > g && g > r && b - g > 40, 'USB connection indicators should be blue: ' + color);
  }
  await q('#system-layer').selectOption('windows');
  await click('[data-view=test]');
  assert.ok(await q('#test-export').isDisabled());
  assert.match(await q('#test-export').textContent(), /0 轮/);
  await q('#test-mode').selectOption('蓝牙');
  await click('#test-toggle');
  for (const code of ['a','b','c','Escape']) await press(code);
  assert.equal(await q('#test-total').textContent(), '3');
  await click('#workbench');
  for (const expected of ['Home','Esc']) {
    await changeIns(expected);
    await click(expected === 'Home' ? '[data-view=backup]' : '[data-view=test]');
    await click('#save');
    if (expected === 'Esc') await q('#view-scroll').evaluate(view => { view.scrollTop = view.scrollHeight; });
    await click('#test-saved-key');
    assert.ok(await q('#return-to-run').isVisible());
    assert.ok((await q('#test-prompt').boundingBox()).y >= (await q('#view-scroll').boundingBox()).y);
    assert.match(await q('#test-prompt').textContent(), /Windows · .*Ins/);
    assert.ok((await q('#test-expect').textContent()).includes(expected));
    if (expected === 'Home') {
      await press('Delete');
      assert.match(await q('#test-result').textContent(), /Delete · 与预期不符/);
      assert.match(await q('#test-mode-hint').textContent(), /Fn\+N/);
      await press('Home'); await press('Escape');
      assert.equal(await q('#test-mode-hint').textContent(), '');
    } else {
      await press('Escape');
      assert.equal(await q('#test-total').textContent(),'1');
      assert.ok(await q('#test-area.is-active').isVisible());
      await press('Tab');
    }
    assert.match(await q('#test-result').textContent(), /与预期一致/);
    if (expected === 'Home') {
      await q('#language').selectOption('en');
      assert.match(await q('#test-result').textContent(), /Received Home · Matches/);
      await q('#language').selectOption('zh-CN');
    }
    await click('#return-to-run');
    assert.equal(await q('#test-sequence').textContent(), 'abc');
    assert.equal(await q('#test-mode').inputValue(), '蓝牙');
    if (expected === 'Home') await click('#workbench');
  }
  await click('#test-toggle'); await press('d'); await press('Escape'); await click('#test-save-run');
  const exportTests = async count => {
    assert.ok((await q('#test-export').textContent()).includes(count + ' 轮'));
    const [file] = await Promise.all([page.waitForEvent('download'), click('#test-export')]);
    return JSON.parse(await readFile(await file.path(),'utf8')).records;
  };
  await q('#test-mode').selectOption('USB');
  await click('#test-toggle'); await press('e'); await press('Escape');
  assert.deepEqual((await exportTests(1)).map(run => [run.mode,run.total,run.sequence]), [['蓝牙',4,'abcd']]);
  await click('#test-clear');
  assert.ok(await q('#action-cancel:focus').isVisible());
  await click('#action-cancel');
  assert.equal(await q('#test-sequence').textContent(), 'e');
  await click('#test-clear'); await click('#action-save-test');
  assert.equal(await q('#test-total').textContent(), '0');
  assert.deepEqual((await exportTests(2)).map(run => [run.mode,run.total,run.sequence]), [['蓝牙',4,'abcd'],['USB',1,'e']]);
  await click('#test-toggle');
  await q('#test-area').evaluate(area => {
    for (let i = 0; i < 250; i++) for (const type of ['keydown','keyup']) {
      area.dispatchEvent(new KeyboardEvent(type, { key:'a', code:'KeyA', bubbles:true, cancelable:true }));
    }
  });
  assert.equal(await q('#test-total').textContent(), '250');
  assert.match(await q('#test-run-status').textContent(), /500 个事件.*保存或清空/);
  assert.ok(await q('#test-toggle').isDisabled());
  await click('#test-clear'); await click('#action-cancel');
  await click('#test-save-run'); await click('#test-toggle');
  assert.equal(await q('#test-total').textContent(), '0');
  await press('Escape');
  const full = (await exportTests(3)).at(-1);
  assert.equal(full.events.length,500);
  assert.equal(full.total,250);

  await click('#workbench');
  await click('#keyboard [data-position="5,10"]');
  await q('#search').fill('Home'); await press('Enter'); await click('#save');
  assert.match(await q('#action-diff').textContent(), /Windows · Fn/);
  await click('#action-cancel');
  await changeIns('Fn');
  assert.equal(await q('#raw-code').inputValue(), '0x5223');
  await click('[data-view=touch]'); await click('[data-gesture=screen]');
  assert.equal(await q('#keyboard .is-gesture').getAttribute('data-position'), '5,10', 'a draft changed the saved Fn location');
  await click('[data-view=keymap]');
  await click('#save'); await q('#test-saved-key').waitFor({state:'hidden'});
  await q('#close-result').waitFor();
  await click('[data-view=touch]');
  assert.match(await q('#touch-layout').textContent(), /Ins/);
  assert.equal(await q('#keyboard .is-fn-entry').getAttribute('data-position'), '0,13');
  assert.equal(await q('#keyboard .is-gesture').count(), 0, 'remapped Fn must not promise a working gesture');
  await click('[data-view=keymap]');
  await changeIns('Home');
  await click('#connect'); await q('#connection-dot.online').waitFor({state:'detached'});
  assert.deepEqual(await lights(),unlit);
  await click('#review'); await click('#discard-all');
  const [file] = await Promise.all([page.waitForEvent('download'), click('#action-export')]);
  assert.equal(JSON.parse(await readFile(await file.path(),'utf8')).keymaps[2][13], 0x4a);
  await click('#action-cancel'); await click('#review-save');
  await q('#recovery-banner').waitFor();
  await click('#ignore-draft'); await click('#action-cancel');
  assert.ok(await q('#recovery-banner').isVisible());
  await click('#ignore-draft'); await click('#action-confirm');
  assert.equal(await page.evaluate(() => localStorage.getItem('flow2-control.draft')), null);
  assert.equal(await q('#recovery-banner').isVisible(), false);
  await context.close();
}

async function checkProfilesAndMacros() {
  const context = await browser.newContext({ locale:'zh-CN', viewport:{width:1440,height:900}, reducedMotion:'reduce' });
  const sequence = Array.from({ length:51 }, (_, i) => i % 2 ? { type:'delay', value:100 } : { type:'tap', value:0x4f });
  const data = replaceMacro(macros, 16, 2, sequence);
  const macroNames = ['Paste', 'Copy', 'Edit', ...Array(13).fill('')];
  await context.addInitScript(installSample, { maps, macros:data });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(actionTimeout);
  const q = selector => page.locator(selector);
  const click = selector => q(selector).click();
  const press = key => page.keyboard.press(key);
  await page.goto(base);
  const backup = makeBackup(maps, { macros:data, macroCount:16, macroNames, lighting:{ brightness:127, effect:0 } });
  await page.evaluate(backup => {
    localStorage.setItem('flow2-control.macro-names', JSON.stringify(backup.macroNames));
    const profiles = Array.from({length:10}, (_, i) => ({
      id:'work-' + i, name:i % 9 ? 'Desk ' + i : 'Editing'.repeat(6), createdAt:backup.savedAt,
      backup:{ ...backup, lighting:{ brightness:i === 9 ? 0 : 127, effect:0 } },
    }));
    localStorage.setItem('flow2-control.profiles', JSON.stringify(profiles));
  },backup);
  await page.reload();
  await q('#keyboard .key').first().waitFor();
  await click('#connect'); await q('#connection-dot.online').waitFor({state:'attached'});
  await click('[data-view=macros]');
  await q('.macro-slot').nth(1).click();
  if (!await q('#macro-copy-target').isVisible()) await click('#macro-more');
  await q('#macro-copy-target').selectOption('0');
  await click('#copy-macro');
  assert.match(await q('#action-title').textContent(), /M1.*80/);
  assert.match(await q('#action-description').textContent(), /M2.*Paste.*Copy 副本[\s\S]*Windows · Del/);
  assert.equal(await q('#action-confirm').textContent(),'清空并替换');
  assert.ok(await q('#action-cancel:focus').isVisible());
  await click('#action-cancel');
  assert.equal(await q('#savebar').isVisible(),false);
  await click('#copy-macro'); await click('#action-confirm');
  assert.equal(await q('#macro-name').inputValue(),'Copy 副本');
  assert.equal(await q('#macro-timeline li').count(),0);
  await click('#undo');
  assert.equal(await q('#macro-name').inputValue(),'Paste');
  assert.equal(await q('#macro-timeline li').count(),80);
  if (!await q('#macro-copy-target').isVisible()) await click('#macro-more');
  await q('#macro-copy-target').selectOption('2');
  await click('#copy-macro');
  assert.match(await q('#action-description').textContent(), /Paste.*80.*M3.*51.*Edit/);
  await click('#action-cancel');
  await q('#macro-copy-target').selectOption('3');
  await click('#copy-macro');
  assert.equal(await q('#action-dialog').isVisible(), false);
  assert.equal(await q('#macro-name').inputValue(), 'Paste 副本');
  await click('#undo');
  await click('[data-view=backup]');
  const rows = q('.profile-card');
  assert.equal(await rows.count(),10);
  assert.equal(await rows.locator('button:visible').count(),20);
  assert.match(await rows.first().innerText(), /50%/);
  assert.match(await rows.last().innerText(), /关/);
  assert.ok((await q('#import').boundingBox()).y < 300);
  await rows.first().locator('button').first().click(); await click('#action-confirm');
  await click('[data-view=lighting]'); await click('[data-level="0"]');
  await click('[data-view=backup]');
  assert.match(await rows.first().innerText(), /当前来源.*已修改/);
  const more = rows.last().locator('.profile-more');
  await more.press('Enter');
  await press('End');
  assert.equal(await q('.profile-menu button:focus').textContent(),'删除方案');
  await press('Escape'); assert.ok(await more.evaluate(el => el === document.activeElement));
  await more.press('ArrowUp'); await press('Enter');
  assert.ok(await q('#action-cancel:focus').isVisible());
  await click('#action-cancel');
  assert.equal(await rows.count(),10);

  const changed = sequence.with(25, {type:'delay',value:240});
  const file = { ...backup, macros:{ count:16, bytes:replaceMacro(data,16,2,changed) } };
  await q('#import-file').setInputFiles({name:'Edit.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
  await q('#action-dialog[open]').waitFor();
  assert.equal(await q('#action-diff .step-change').count(),1);
  assert.match(await q('#action-diff .step-change').innerText(), /第 26 步 · 延迟\s*100 ms 改为 240 ms/);
  await q('#action-diff summary').press('Enter');
  assert.equal(await q('#action-diff kbd:visible').count(),52);
  await click('#action-confirm');
  await click('[data-view=macros]'); await q('.macro-slot').nth(2).click();
  assert.match(await q('#macro-timeline li').nth(25).innerText(), /240 ms/);
  await context.close();
}

async function checkDeviceCapabilities() {
  const context = await browser.newContext({ locale:'zh-CN', viewport:{width:390,height:844}, reducedMotion:'reduce' });
  const layouts = maps.map(layer => layer.slice());
  layouts[2][13] = 0x5223; // Two Windows Fn keys, Ins and Fn.
  layouts[0][85] = 0x4a; // No macOS Fn key.
  await context.addInitScript(installSample, { maps:layouts, macros });
  const page = await context.newPage();
  page.setDefaultTimeout(actionTimeout);
  page.on('pageerror', e => errors.push(e.message));
  const q = selector => page.locator(selector);
  const click = selector => q(selector).click();
  const reports = () => page.evaluate(() => navigator.hid.device.reportCount);
  await page.goto(base);
  await q('#keyboard .key').first().waitFor();
  await click('[data-view=device]');
  assert.ok(await q('#connection-help[open]').isVisible());
  assert.match(await q('#connection-help').innerText(), /USB.*蓝牙.*2.4G[\s\S]*Flow2@Lofree/);
  await click('#connect'); await q('#connection-dot.online').waitFor({ state:'attached' });
  assert.equal(await q('#connection-help').evaluate(el => el.open), false);
  await click('#view-device .utility-details summary');
  assert.match(await q('#light-capability').textContent(), /25%.*100%/);
  assert.match(await q('#macro-capability').textContent(), /16.*2976/);
  const connected = await reports();
  await click('#touch-probe'); await q('#touch-probe:enabled').waitFor();
  await click('#workbench'); await q('#system-layer').selectOption('windows');
  await click('[data-view=touch]');
  await click('[data-gesture=toggle]');
  assert.match(await q('#touch-result').innerText(), /未检测到自定义手势/);
  assert.match(await q('#stage-label').innerText(), /演示/);
  assert.match(await q('#touch-layout').innerText(), /Ins \/ Fn/);
  assert.equal(await q('#keyboard .is-fn-entry').count(), 2);
  await click('[data-view=keymap]'); await q('#system-layer').selectOption('mac');
  await click('[data-view=touch]');
  assert.match(await q('#touch-layout').innerText(), /macOS.*未分配 Fn/);
  assert.equal(await q('#keyboard .is-gesture, #keyboard .is-fn-entry').count(), 0);
  await page.setViewportSize({width:320,height:568});
  await click('[data-gesture=screen]'); await click('[data-gesture=toggle]');
  const board = await q('#layout-preview').boundingBox();
  const viewport = await q('#view-scroll').boundingBox();
  assert.ok(board.y >= viewport.y && board.y + board.height <= viewport.y + viewport.height, 'choosing a gesture scrolled the keyboard out of view');
  await page.setViewportSize({width:390,height:844});
  assert.equal(await reports(), connected + 1, 'only the explicit support check should contact the keyboard');
  await click('[data-view=lighting]'); await click('[data-level="0"]'); await click('[data-effect="1"]');
  assert.match(await q('#light-status').innerText(), /熄灯.*点亮时.*呼吸/);
  assert.equal(await reports(), connected + 1, 'a lighting preview must not change the keyboard');
  await click('#save'); await q('#close-result').waitFor(); await click('#close-result');
  await click('[data-effect="0"]'); await click('#review');
  assert.match(await q('#other-changes').textContent(), /保持熄灯.*呼吸.*常亮/);
  await click('#close-review'); await click('#undo-light'); await click('[data-level="1"]');
  assert.match(await q('#light-status').innerText(), /25%.*呼吸/);
  await click('#undo-light');
  await click('#connect'); await q('#connection-dot.online').waitFor({ state:'detached' });
  assert.match(await q('#light-status').textContent(), /上次读取/);
  await click('[data-view=touch]');
  assert.equal(await q('#touch-result').isVisible(), false);
  await page.evaluate(() => { navigator.hid.device.unsupported = [8, 12]; });
  await click('#connect'); await q('#connection-dot.online').waitFor({ state:'attached' });
  await click('[data-view=device]');
  for (const [language,light,macro] of [['zh-CN',/本次连接无法配置背光/,/本次连接无法配置宏/], ['en',/Backlight settings are unavailable/,/Macros are unavailable/]]) {
    await q('#language').selectOption(language);
    assert.match(await q('#lighting-info').textContent(), light);
    assert.match(await q('#capability-info').textContent(), macro);
    assert.equal(await q('#light-use').textContent(), '—');
    assert.equal(await q('#macro-use').textContent(), '—');
    assert.equal(await q('#light-capability').textContent(), await q('#lighting-info').textContent());
    assert.equal(await q('#macro-capability').textContent(), await q('#capability-info').textContent());
    await click('#workbench'); await click('[data-view=lighting]');
    assert.ok(await q('[data-level="1"]').isDisabled());
    assert.match(await q('#light-status').textContent(), light);
    await click('[data-view=macros]');
    assert.match(await q('#macro-status').textContent(), macro);
    await click('[data-view=device]');
  }
  await click('#connect'); await q('#connection-dot.online').waitFor({ state:'detached' });
  assert.ok(await q('#connection-help[open]').isVisible());
  assert.match(await q('#lighting-info').textContent(), /last connection/);
  assert.match(await q('#capability-info').textContent(), /last connection/);
  await context.close();
}

async function checkCompactEditing() {
  const context = await browser.newContext({ locale:'en', viewport:{width:1366,height:768}, hasTouch:true, reducedMotion:'reduce' });
  await context.addInitScript(installSample, { maps, macros });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(actionTimeout);
  const q = selector => page.locator(selector);
  const tap = selector => q(selector).first().tap();
  const press = key => page.keyboard.press(key);
  const inView = e => {
    const {left,right,top,bottom} = e.getBoundingClientRect();
    return [top+2,bottom-2].every(y => e.contains(document.elementFromPoint((left+right)/2,y)));
  };
  await page.goto(base);
  await q('#keyboard .key').first().waitFor();
  await tap('#connect'); await q('#connection-dot.online').waitFor({state:'attached'});
  await tap('[data-view=macros]');
  await tap('#macro-more');
  assert.ok(await q('#clear-macro').isVisible());
  await tap('#record-macro'); await press('i'); await press('Escape');
  assert.ok(await q('#macro-timeline li').evaluateAll(rows => {
    const bounds = rows[0].parentElement.getBoundingClientRect();
    const view = document.getElementById('view-scroll').getBoundingClientRect();
    return rows.filter(row => {
      const { top, bottom } = row.getBoundingClientRect();
      return top >= Math.max(bounds.top,view.top)-1 && bottom <= Math.min(bounds.bottom,view.bottom)+1;
    }).length >= 8;
  }), 'fewer than eight complete steps after recording on a laptop');
  await tap('#undo');
  for (const [width,height] of [[1024,600],[1366,640],[1024,768]]) {
    await page.setViewportSize({width,height});
    await tap('#macro-timeline .step-number');
    await press('End'); await press('Enter');
    const row = q('#macro-timeline li:last-child');
    assert.ok(await row.evaluate(inView), 'editing below the visible workspace at ' + width);
    // A single Down press can open the native picker without committing a value on macOS.
    const key = row.locator('select:focus');
    assert.equal(await key.inputValue(),'4');
    await key.selectOption({ label:'B' });
    assert.equal(await key.inputValue(),'5');
    assert.ok(await row.evaluate(inView), 'the save bar covers the new step value at ' + width);
    await press('Escape');
    assert.equal(await row.locator('.step-summary').textContent(),'B');
    await press('Home');
    assert.ok(await q('#macro-timeline li').first().evaluate(inView));
    await tap('#undo');
    assert.equal(await row.locator('.step-summary').textContent(),'A');
  }

  await tap('[data-view=keymap]');
  await q('#system-layer').selectOption('mac');
  await tap('#keyboard [data-position="0,13"]');
  await q('#search').fill('Home'); await press('Enter');
  await tap('#save'); await tap('#test-saved-key');
  assert.match(await q('#test-prompt').textContent(), /macOS · Press Ins/);
  for (const [width,height] of [[1100,720],[1101,720],[1024,600],[640,360]]) {
    await page.setViewportSize({width,height});
    for (const key of ['Home','PageDown']) {
      await press(key);
      assert.match(await q('#test-result').textContent(), key === 'Home' ? /Home · Matches/ : /Doesn’t match/);
      assert.equal((await q('#test-mode-hint').textContent()).includes('Fn+M'), key === 'PageDown');
      for (const selector of ['#test-prompt','#test-expect','#test-result','#test-toggle']) {
        assert.ok(await q(selector).evaluate(inView), selector + ' out of view at ' + width);
      }
    }
  }
  await page.setViewportSize({width:1366,height:768});
  await page.emulateMedia({forcedColors:'active'});
  await press('a'); await page.keyboard.down('s'); await press('d');
  assert.equal(await q('#held-names').textContent(),'S');
  assert.notEqual(await q('#test-area:focus').evaluate(e => getComputedStyle(e).outlineStyle),'none');
  for (const list of ['#test-board','#test-keys']) {
    const held = q(list + ' .is-held');
    const released = q(list + ' ' + (list === '#test-board' ? '.was-tested' : '.tested-key:not(.is-held)')).first();
    assert.notEqual(await held.evaluate(e => getComputedStyle(e).backgroundColor),
      await released.evaluate(e => getComputedStyle(e).backgroundColor));
    assert.equal(await released.evaluate(e => getComputedStyle(e).outlineStyle),'double');
  }
  await page.keyboard.up('s');
  assert.equal(await q('#held-names').textContent(),'');
  await press('Escape');
  await page.emulateMedia({forcedColors:'none'});
  await tap('#workbench');
  await page.setViewportSize({width:390,height:844});
  for (const name of 'QWERTYUIOPASDF') {
    await tap('#keyboard .key[aria-label="' + name + '"]');
    await tap('#catalog [data-code="40"]');
  }
  await tap('#review');
  await tap('#changes .change-item:last-child .change-undo');
  const focus = q('#changes .change-undo:focus');
  const undoLabel = await focus.getAttribute('aria-label');
  for (const [width,height] of [[844,390],[390,844]]) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(() => {
      const row = document.activeElement.closest('.change-item')?.getBoundingClientRect();
      const list = document.getElementById('review-list').getBoundingClientRect();
      return row && row.top >= list.top-1 && row.bottom <= list.bottom+1;
    });
    assert.equal(await focus.getAttribute('aria-label'),undoLabel);
    assert.ok(await focus.evaluate(inView), 'rotation obscured the next undo button');
  }
  const list = await q('#review-list').boundingBox();
  await tap('#close-review'); await tap('#review');
  assert.equal((await q('#review-list').boundingBox()).height,list.height);
  await context.close();
}

async function checkTouchLayout() {
  const context = await browser.newContext({ locale:'en', viewport:{width:320,height:568}, hasTouch:true, reducedMotion:'reduce' });
  await context.addInitScript(installSample, { maps, macros });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(actionTimeout);
  const q = selector => page.locator(selector);
  await page.goto(base);
  await q('#keyboard .key').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const id of ['#connect','#guide-demo']) {
    const box = await q(id).boundingBox();
    assert.ok(box.y + box.height <= 568 && box.height >= 44, id + ' is hard to reach on a small touch screen');
  }
  await page.setViewportSize({width:568,height:320});
  await q('#guide-demo').tap();
  await q('#keyboard [data-position="0,13"]').tap();
  await q('#catalog [data-code="74"]').tap();
  const choices = await q('#action-choices').boundingBox();
  assert.ok(choices.y + choices.height <= (await q('#savebar').boundingBox()).y, 'save bar covers actions in landscape');
  await q('#review').tap();
  await q('#changes .change-undo').tap();
  assert.equal(await q('#savebar').isVisible(),false);
  for (const [width,height] of [[320,568],[375,667],[740,800],[390,844]]) {
    await page.setViewportSize({width,height});
    await page.reload();
    await q('#guide-demo').tap();
    await q('#keyboard [data-position="0,13"]').tap();
    await q('#catalog [data-code="74"]').tap();
    assert.ok(await q('#save-subtitle').isVisible(), 'keep the demo exit warning visible');
    if (width === 390) {
      for (const selector of ['#system-layer', '.layer-tab', '#undo', '#search']) {
        const box = await q(selector).first().boundingBox();
        assert.ok(box.width >= 44 && box.height >= 44, selector + ' is too small to tap');
      }
    }
    if (width !== 740) await q('#zoom-view').tap();
    await q('[data-kind="chord"]').tap();
    await q('.advanced summary').tap();
    if (width === 740) {
      const board = await q('#layout-preview').boundingBox();
      const top = (await q('#view-scroll').boundingBox()).y;
      assert.ok(board.y >= top && board.y + board.height <= (await q('#inspector').boundingBox()).y,
        'the full keyboard should remain visible above the editor');
      await q('#zoom-view').tap();
    }
    for (const target of ['#keyboard .is-selected','#catalog button:first-child']) {
      assert.ok(await q(target).evaluate(e => {
        const {left,top,right,bottom} = e.getBoundingClientRect();
        return bottom - top >= 44 && [top+2,bottom-2].every(y => e.contains(document.elementFromPoint((left+right)/2,y)));
      }), target + ' is obscured at ' + width);
    }
  }
  await q('[data-view=macros]').tap();
  for (let i = 0; i < 3; i++) await q('#add-delay').tap();
  await q('#view-scroll').evaluate(e => { e.scrollTop = 0; });
  const steps = q('#macro-timeline li');
  assert.equal(await steps.count(), 3);
  for (const target of [q('#record-macro'), steps.first(), steps.last()]) {
    assert.ok(await target.evaluate(e => {
      const {left,right,top,bottom} = e.getBoundingClientRect();
      return [top+2,bottom-2].every(y => e.contains(document.elementFromPoint((left+right)/2,y)));
    }), 'macro recording and all three actions should fit on the first screen');
  }
  const remove = await steps.last().locator('[data-delta="0"]').boundingBox();
  assert.ok(remove.width >= 44 && remove.height >= 44);
  assert.deepEqual(await page.evaluate(() => navigator.hid.deviceEvents),[]);
  await context.close();
}
try {
  const context = await browser.newContext({ locale: 'zh-CN', viewport:{width:1440,height:900}, reducedMotion:'reduce' });
  await context.addInitScript(installSample, { maps, macros });
  const page = await context.newPage();
  page.setDefaultTimeout(actionTimeout);
  page.on('pageerror', e => errors.push(e.message));
  const remote = [];
  context.on('request', r => { if (!r.url().startsWith(base) && !r.url().startsWith('blob:')) remote.push(r.url()); });
  const q = s => page.locator(s);
  await page.goto(base); await q('#keyboard .key').first().waitFor();
  assert.equal(await q('#keyboard .key').count(),84);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange',r,{once:true})); await document.fonts.ready; });
  assert.equal(await q('#device-version').textContent(), 'v0.0.0');
  await q('#keyboard [data-position="0,13"]').click();
  await q('#catalog button[data-code="74"]').click();
  const oldWorker = await page.evaluateHandle(() => navigator.serviceWorker.controller);
  previousRelease = false;
  await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
  await page.waitForFunction(old => navigator.serviceWorker.controller !== old, oldWorker);
  await context.setOffline(true);
  const offline = await context.newPage(); await offline.goto(base);
  offline.on('pageerror', e => errors.push(e.message));
  await offline.locator('#keyboard .key').first().waitFor();
  assert.equal(await offline.locator('#keyboard .key').count(),84);
  assert.equal(await offline.locator('#device-version').textContent(), 'v' + VERSION);
  assert.equal(await q('#draft-mapping').textContent(), 'Home', 'update interrupted the open editor');
  await page.close();
  assert.equal(await offline.locator('#layer-controls').isVisible(),false);
  assert.ok(await offline.locator('#offline-guide').isVisible());
  await offline.locator('[data-view="lighting"]').click();
  assert.equal(await offline.locator('#brightness [aria-pressed="true"]').count(),0);
  assert.equal(await offline.locator('#light-effect [aria-pressed="true"]').count(),0);
  await offline.locator('[data-view="keymap"]').click();
  assert.ok(await offline.evaluate(() => document.fonts.check('14px Inter')));
  await offline.evaluate(async () => {
    const material = new Image(); material.src = './materials/detail-porcelain.webp'; await material.decode();
  });
  await capture(offline,'disconnected');
  const qOffline = selector => offline.locator(selector);
  assert.ok(await qOffline('.brand img').evaluate(img => img.complete && img.naturalWidth > 0));
  await offline.evaluate(async () => {
    const backup = await (await fetch('./examples/navigation.json')).json();
    localStorage.setItem('flow2-control.profiles', JSON.stringify([{ id:'work', name:'Work', createdAt:new Date().toISOString(), backup }]));
  });
  await offline.reload();
  await qOffline('#keyboard .key').first().waitFor();
  await qOffline('#profile-select').selectOption('library');
  assert.ok(await qOffline('#view-backup').isVisible());
  await qOffline('#workbench').click();
  const realData = await offline.evaluate(() => {
    const keys = ['draft','previous-keymap','original','macro-names','profiles'].map(s => 'flow2-control.' + s);
    for (const key of keys.slice(0, 3)) localStorage.setItem(key, JSON.stringify({ source: 'hardware' }));
    return Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)]));
  });
  assert.equal(await qOffline('#key-readout').isVisible(), false);
  const originalBoard = await qOffline('#keyboard').boundingBox();
  assert.equal(await qOffline('#matrix-view').isVisible(), false);
  await qOffline('[data-view=device]').click();
  await qOffline('#inspect-matrix').click();
  assert.equal(await qOffline('#key-readout').isVisible(),true);
  assert.equal(await qOffline('#keyboard.matrix').count(),1);
  await qOffline('#keyboard [data-position="3,12"]').hover();
  assert.equal(await qOffline('#key-position').textContent(),'R3 · C12');
  assert.equal(await qOffline('#key-hex').textContent(),'');
  await qOffline('#keyboard [data-position="3,12"]').press('ArrowRight');
  assert.equal(await qOffline('#key-ref').textContent(),'Ins');
  assert.equal(await qOffline('#key-position').textContent(),'R0 · C13');
  await qOffline('#keyboard [data-position="0,13"]').click();
  await qOffline('#connection-dot.demo').waitFor();
  assert.deepEqual(await qOffline('#keyboard').boundingBox(), originalBoard, 'starting the editor moved the keyboard');
  await qOffline('#system-layer').selectOption('windows');
  assert.equal(await qOffline('#selected-position').textContent(),'Ins');
  await qOffline('#matrix-view').click();
  const candidate = qOffline('#catalog button[data-code="74"]');
  await candidate.hover();
  assert.match(await qOffline('#keyboard .choice-preview').textContent(), /Ins → Home/);
  assert.equal(await qOffline('#draft-mapping').textContent(),'');
  await offline.mouse.move(0,0);
  assert.equal(await qOffline('#keyboard .choice-preview').count(),0);
  await qOffline('#catalog button[data-code="42"]').click();
  const selectedKey = qOffline('#keyboard .is-selected');
  await selectedKey.hover();
  assert.match(await qOffline('#stage-hint-text').textContent(), /Ins → Backspace/);
  assert.equal(await qOffline('#draft-mapping').textContent(), 'Backspace');
  for (const face of [selectedKey.locator('.key-face'), qOffline('#draft-mapping')]) {
    assert.ok(await face.evaluate(el => el.scrollWidth <= el.clientWidth), 'remapped Backspace is clipped');
  }
  await qOffline('#undo-key').click();
  await qOffline('#matrix-view').click();
  await qOffline('#search').fill('Page');
  await qOffline('#search').press('ArrowDown');
  assert.equal(await qOffline('#catalog button:focus').getAttribute('data-code'), String(0x4b));
  await offline.keyboard.press('Escape');
  assert.ok(await qOffline('#search:focus').isVisible());
  assert.equal(await qOffline('#search').inputValue(), 'Page');
  await qOffline('#clear-search').click();
  assert.ok(await qOffline('#search:focus').isVisible());
  assert.equal(await qOffline('#search').inputValue(), '');
  assert.equal(await qOffline('#draft-mapping').textContent(), '');
  await qOffline('#search').fill('PgDn');
  await qOffline('#search').press('Enter');
  assert.equal(await qOffline('#draft-mapping').textContent(),'Page Down');
  await qOffline('#search').press('Escape');
  await qOffline('#undo').click();
  assert.match(await qOffline('#edit-feedback').innerText(), /Ins → Insert/);
  assert.equal(await qOffline('#notice').isVisible(), false);
  await qOffline('#redo').click();
  assert.match(await qOffline('#edit-feedback').innerText(), /Ins → Page Down/);
  await qOffline('#keyboard [data-position="0,13"]').hover();
  assert.equal(await qOffline('#edit-feedback').isVisible(), false);
  assert.equal(await qOffline('#key-hex').textContent(),'0x004E');
  await offline.mouse.move(0,0);
  await capture(offline,'matrix');
  await qOffline('#matrix-view').click();
  assert.equal(await qOffline('#key-readout').isVisible(), false);
  assert.equal(await qOffline('html').getAttribute('data-theme'),'light');
  await capture(offline,'demo-light');
  await qOffline('#theme').click();
  assert.equal(await qOffline('html').getAttribute('data-theme'),'dark');
  await capture(offline,'demo-dark');
  await qOffline('#capture-shortcut').click();
  const applyShortcut = await qOffline('#shortcut-apply').boundingBox();
  await offline.keyboard.press('ControlRight+ShiftRight+AltRight+MetaRight+Backspace');
  assert.deepEqual(await qOffline('#shortcut-apply').boundingBox(), applyShortcut, 'long chord moved the apply button');
  await offline.keyboard.press('Control+Shift+k');
  await offline.keyboard.press('Enter');
  assert.equal(await qOffline('#draft-mapping').textContent(),'Ctrl+Shift+K');
  assert.equal(await qOffline('[data-kind="chord"]').getAttribute('aria-pressed'),'true');
  assert.equal(await qOffline('input[name="modifier"]:checked').count(),2);
  await qOffline('[data-view="macros"]').click();
  const recordPosition = await qOffline('#record-macro').boundingBox();
  await qOffline('#record-delay-mode').selectOption('fixed');
  assert.deepEqual(await qOffline('#record-macro').boundingBox(), recordPosition, 'the delay field moved the record button');
  await qOffline('#record-delay-mode').selectOption('none');
  await qOffline('#record-macro').click();
  await offline.keyboard.press('Control+c');
  await offline.keyboard.press('Escape');
  assert.equal(await qOffline('#macro-timeline li').count(),4);
  assert.ok(await qOffline('#record-macro:focus').isVisible());
  await offline.keyboard.press('Tab');
  assert.ok(await qOffline('#record-delay-mode:focus').isVisible());
  assert.equal(await qOffline('.macro-slot .slot-name').first().textContent(),'4 个动作');
  assert.equal(await qOffline('#copy-macro').isVisible(),false);
  await qOffline('#rename-macro').click();
  assert.ok(await qOffline('#macro-name:focus').isVisible());
  await qOffline('#macro-name').fill('试用复制');
  await qOffline('.macro-slot').nth(1).click();
  assert.equal(await qOffline('#macro-title').textContent(),'宏 2');
  await qOffline('.macro-slot').first().click();
  await qOffline('#macro-copy-target').selectOption('3');
  await qOffline('#add-delay').click();
  assert.equal(await qOffline('#macro-copy-target').inputValue(),'3');
  assert.match(await qOffline('#macro-status').textContent(), /等待 100 ms/);
  await qOffline('#macro-timeline input').fill('250');
  const nextStep = await qOffline('.step-number').nth(1).boundingBox();
  await qOffline('.step-number').first().click();
  assert.equal(await qOffline('.step-number[aria-pressed="true"]').textContent(),'01');
  assert.deepEqual(await qOffline('.step-number').nth(1).boundingBox(), nextStep, 'editing a step shifted the next one');
  assert.ok(await qOffline('.step-number:focus').isVisible());
  assert.match(await qOffline('#macro-status').textContent(), /等待 250 ms/);
  await qOffline('#insert-end').click();
  assert.equal(await qOffline('#macro-timeline .is-selected').count(),0);
  await qOffline('#macro-timeline li').last().locator('.step-summary').click();
  assert.equal(await qOffline('#macro-timeline input').inputValue(),'250');
  assert.ok(await qOffline('#macro-timeline input:focus').isVisible());
  assert.equal(await qOffline('#macro-timeline select').count(),0);
  await qOffline('#macro-timeline input').fill('420');
  await offline.keyboard.press('Escape');
  assert.ok(await qOffline('.step-number:focus').isVisible());
  assert.match(await qOffline('#macro-timeline li').last().textContent(), /250 ms/);
  await offline.keyboard.press('Enter');
  await qOffline('#macro-timeline input').fill('330');
  await offline.keyboard.press('Enter');
  assert.match(await qOffline('#macro-timeline li').last().textContent(), /330 ms/);
  assert.match(await qOffline('#macro-status').textContent(), /等待 330 ms/);
  await qOffline('.step-number').first().click();
  await qOffline('#record-delay-mode').focus();
  for (let i = 0; i < 3; i++) await offline.keyboard.press('Tab');
  assert.ok(await qOffline('#macro-text:focus').isVisible());
  await qOffline('#jump-add').press('Enter');
  assert.ok(await qOffline('#macro-text:focus').isVisible());
  await qOffline('[data-view="lighting"]').click();
  await qOffline('[data-level="4"]').click();
  assert.match(await qOffline('#light-status').textContent(), /50%.*→.*100%/);
  await qOffline('#undo').click();
  assert.doesNotMatch(await qOffline('#light-status').textContent(), /→/);
  assert.equal(await qOffline('[data-level="2"]').getAttribute('aria-pressed'),'true');
  await qOffline('#redo').click();
  assert.equal(await qOffline('[data-level="4"]').getAttribute('aria-pressed'),'true');
  const brightnessBar = await qOffline('#brightness').boundingBox();
  await qOffline('[data-effect="1"]').click();
  assert.deepEqual(await qOffline('#brightness').boundingBox(), brightnessBar, 'changing effect shifted brightness');
  assert.equal(await qOffline('#light-effect [aria-pressed="true"]').textContent(),'呼吸');
  assert.equal(await qOffline('#light-preview').evaluate(el => el.getAnimations({subtree:true}).length),0,
    'reduced motion must keep the breathing preview still');
  await offline.emulateMedia({ reducedMotion:'no-preference' });
  const breath = await qOffline('#light-keyboard').evaluate(board => {
    const cycles = board.getAnimations({subtree:true}).filter(a => a.effect.getTiming().iterations === Infinity);
    cycles.forEach(a => a.pause());
    return [0, 1].map(phase => {
      for (const cycle of cycles) cycle.currentTime = phase * cycle.effect.getTiming().duration;
      return [getComputedStyle(board).opacity, getComputedStyle(board,'::before').opacity,
        getComputedStyle(board.querySelector('.key-face')).opacity];
    });
  });
  assert.equal(breath[0][0],'1');
  assert.equal(breath[1][0],'1');
  assert.notEqual(breath[0][1],breath[1][1],'key gaps should change brightness');
  assert.notEqual(breath[0][2],breath[1][2],'key legends should change brightness');
  await offline.emulateMedia({ reducedMotion:'reduce' });
  await qOffline('#review').click();
  assert.match(await qOffline('#review-list').textContent(),/试用复制/);
  assert.equal(await qOffline('#review-save').isVisible(),false);
  const reviewPosition = await qOffline('#close-review').boundingBox();
  await qOffline('#changes .change-undo').first().click();
  assert.deepEqual(await qOffline('#close-review').boundingBox(), reviewPosition, 'reverting one change moved the dialog');
  assert.ok(await qOffline('#review-dialog button:focus').isVisible());
  await qOffline('#close-review').click();
  await offline.evaluate(() => navigator.hid.dispatchEvent(Object.assign(new Event('connect'), { device: navigator.hid.device })));
  await qOffline('[data-view="backup"]').click();
  assert.deepEqual(await qOffline('.profile-card button').allTextContents(), ['查看','导出']);
  assert.ok(await qOffline('#profile-new').isDisabled());
  assert.equal(await qOffline('#save').isVisible(),false);
  assert.deepEqual(await offline.evaluate(() => navigator.hid.deviceEvents),[]);
  await qOffline('#connect').click();
  await qOffline('#guide-demo:enabled').waitFor();
  assert.equal(await qOffline('html').getAttribute('data-theme'),'dark');
  assert.deepEqual(await offline.evaluate(keys => Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)])),Object.keys(realData)),realData);
  await offline.evaluate(() => localStorage.clear());
  await qOffline('#theme').click();
  await offline.locator('#case-touch').click();
  await offline.locator('.side-caps i').first().evaluate(async (cap) => {
    const material = new Image();
    material.src = getComputedStyle(cap).backgroundImage.match(/^url\("(.+)"\)$/)[1];
    await material.decode();
  });
  await context.setOffline(false); await offline.close();

  const ui = await context.newPage();
  ui.on('pageerror', e => errors.push(e.message));
  ui.setDefaultTimeout(actionTimeout);
  const el = s => ui.locator(s);
  const go = async name => {
    const button = el('[data-view="' + name + '"]');
    if (!await button.isVisible()) await el('#workbench').click();
    await button.click();
  };
  await ui.goto(base); await el('#connect').click();
  await el('#connection-dot.online').waitFor();
  assert.equal(await el('#keyboard .is-selected').count(),0);
  assert.ok(await el('#pick-guide').isVisible());
  assert.ok(await el('#key-editor').isHidden());
  assert.equal(await el('#system-layer').inputValue(), process.platform === 'darwin' ? 'mac' : 'windows');
  await el('#system-layer').selectOption('windows');
  for (const [width,height] of [[1366,768],[1280,640],[820,856],[390,844]]) {
    await ui.setViewportSize({width,height});
    if (width===820) await el('#language').selectOption('en');
    await el('#keyboard [data-position="0,13"]').click();
    const modes = el('.editor-tabs');
    const anchor = await modes.boundingBox();
    const searchBox = await el('#search').boundingBox();
    const commonHome = el('#catalog [data-code="74"]');
    const homePosition = await commonHome.boundingBox();
    const summary = await el('.assignment-summary').boundingBox();
    const advanced = await el('.advanced summary').boundingBox();
    for (const key of ['3,1','5,6','5,10','0,13']) {
      await el('#keyboard [data-position="'+key+'"]').click();
      if (key==='5,10') await el('#category').selectOption('常用');
      assert.deepEqual(await commonHome.boundingBox(), homePosition, 'selecting a key displaced Home at '+width);
      assert.deepEqual(await el('.assignment-summary').boundingBox(), summary, 'key summary moved for '+key);
    }
    await el('#category').selectOption('符号');
    await el('#search').fill('Home');
    await el('[data-kind="key"]').click();
    assert.equal(await el('#search').inputValue(),'Home', 'active mode cleared the search');
    assert.ok(await el('#catalog button').filter({hasText:/^Home/}).count(), 'search outside the selected category');
    assert.deepEqual(await modes.boundingBox(),anchor);
    for (const kind of ['chord','macro','key']) {
      await el('[data-kind="'+kind+'"]').click();
      assert.deepEqual(await modes.boundingBox(),anchor,'assignment type moved at '+width);
      assert.deepEqual(await el('#search').boundingBox(),searchBox,'search field moved at '+width);
      assert.equal(await el('#search').inputValue(),'Home','switching assignment types cleared the query');
    }
    await el('#clear-search').click();
    await el('#category').selectOption('常用');
    await el('#catalog button').filter({hasText:/^Home$/}).click();
    assert.deepEqual(await modes.boundingBox(),anchor,'first pending change displaced the assignment types');
    assert.deepEqual(await el('.advanced summary').boundingBox(),advanced,'first pending change displaced the key options');
    if (width===390) {
      assert.ok(await el('#action-choices').evaluate(e => e.scrollHeight <= e.clientHeight), 'save bar clipped common actions on mobile');
      const zoom = await el('#zoom-view').boundingBox();
      assert.ok(zoom.y + zoom.height <= (await el('#view-keymap').boundingBox()).y, 'editor covers keyboard controls');
      await el('#keyboard [data-position="5,1"]').click({trial:true});
      await el('#language').selectOption('en');
      assert.ok(await el('#inspector.is-open').isVisible(), 'language change closed the assignment panel');
      assert.equal(await el('#draft-mapping').textContent(), 'Home');
      assert.ok(await el('#module-tabs button').evaluateAll(buttons => buttons.every(button =>
        button.scrollWidth <= button.clientWidth)), 'a navigation label overlaps its neighbour');
      await el('#language').selectOption('zh-CN');
      await capture(ui,'picker-390');
    }
    if (width===820) {
      assert.ok(await el('#action-choices').evaluate(e => e.scrollHeight <= e.clientHeight), 'common actions clipped in split view');
    }
    if (width>=1280) {
      if (width===1366) await capture(el('#key-editor'),'picker-desktop');
      const editor = await el('#key-editor').boundingBox();
      assert.ok(editor.y + editor.height <= (await el('#savebar').boundingBox()).y, 'footer covers key assignment panel');
      const undoPosition = await el('#undo-key').boundingBox();
      await el('[data-kind="macro"]').click();
      await el('#catalog [data-code="30464"]').click();
      assert.ok(await el('#open-bound-macro').isVisible());
      assert.deepEqual(await el('#undo-key').boundingBox(), undoPosition, 'opening macro controls resized Undo');
    }
    await el('#undo-key').click();
    if (width===820) await el('#language').selectOption('zh-CN');
    if (width<768) {
      await el('#zoom-view').click();
      const target = el('#keyboard [data-position="0,13"]');
      const key = await target.boundingBox();
      const surface = await el('#key-surface').boundingBox();
      assert.ok(key.width >= 44 && key.height >= 44, 'enlarged keys are too small to tap');
      assert.ok(key.x >= surface.x && key.y >= surface.y && key.x + key.width <= surface.x + surface.width &&
        key.y + key.height <= surface.y + surface.height, 'zoom hid the selected key');
      const tools = await modes.boundingBox();
      await commonHome.click();
      assert.deepEqual(await modes.boundingBox(), tools, 'save bar moved the zoomed editor');
      assert.deepEqual(await target.boundingBox(), key, 'save bar displaced the selected key');
      await el('#undo-key').click();
      await el('#zoom-view').click();
      await el('#close-inspector').click();
    }
  }
  await ui.setViewportSize({width:1440,height:900});
  assert.equal(await el('#macro-timeline li').count(),0);
  await el('#keyboard [data-position="0,0"]').focus();
  await ui.keyboard.press('ArrowRight'); await ui.keyboard.press('Enter');
  assert.ok(await el('#search').evaluate(e => e === document.activeElement));
  await ui.keyboard.press('Escape');
  assert.ok(await el('#keyboard [data-position="0,1"]').evaluate(e => e === document.activeElement));
  await el('#keyboard [data-position="5,1"]').hover();
  await ui.mouse.move(0,0);
  assert.match(await el('#stage-hint-text').textContent(), /^F1\b/);
  await ui.setViewportSize({width:1366,height:768});
  const headerBox = await el('.topbar').boundingBox();
  const stageBox = await el('#device-stage').boundingBox();
  const boardBox = await el('#keyboard').boundingBox();
  for (const view of ['lighting','touch','macros','backup','test','device']) {
    await go(view);
    const board = view === 'lighting' ? '#light-keyboard' : view === 'touch' ? '#keyboard' : null;
    if (board) assert.deepEqual(await el(board).boundingBox(), boardBox, 'keyboard moved in '+view);
    const panel = await el(board ? '#device-stage' : '#view-'+view).boundingBox();
    assert.deepEqual([panel.x,panel.y,panel.width], [stageBox.x,stageBox.y,stageBox.width], 'content moved in '+view);
    assert.deepEqual(await el('.topbar').boundingBox(), headerBox, 'header moved in '+view);
  }
  const scroller = el('#view-scroll');
  const bottom = await scroller.evaluate(e => { e.scrollTop = e.scrollHeight; return e.scrollTop; });
  assert.ok(bottom > 0, 'device view should have scrollable content');
  await go('device');
  assert.equal(await scroller.evaluate(e => e.scrollTop), bottom, 'active view lost its reading position');
  assert.deepEqual(await el('.topbar').boundingBox(), headerBox, 'scroll displaced the header');
  await go('backup');
  assert.equal(await scroller.evaluate(e => e.scrollTop), 0, 'new view opened partway down the page');
  await ui.setViewportSize({width:1440,height:900});
  await go('macros');
  await el('.macro-slot').first().click();
  assert.ok(await el('.binding-chip').count() > 0);
  const assignPosition = await el('#assign-macro').boundingBox();
  await el('.macro-slot').nth(2).click();
  assert.equal(await el('.binding-chip').count(), 0);
  assert.deepEqual(await el('#assign-macro').boundingBox(), assignPosition, 'macro bindings moved the assign button');
  await el('#assign-macro').click();
  assert.match(await el('#assignment-prompt').textContent(), /宏 3/);
  await go('test');
  assert.ok(await el('#module-tabs').isVisible());
  assert.equal(await el('#module-tabs [aria-pressed=true]').count(), 0);
  assert.equal(await el('#module-tabs [tabindex="0"]').getAttribute('data-view'), 'keymap');
  await el('#workbench').click();
  assert.ok(await el('#module-tabs [data-view=keymap]:focus').isVisible());
  const ins = el('#keyboard [data-position="0,13"]');
  await ins.click();
  assert.ok(await el('#catalog button').filter({hasText: /^Home$/}).isVisible());
  assert.ok(await el('#catalog button').filter({hasText: /^复制/}).isVisible());
  assert.equal(await el('#cancel-assignment').isVisible(), false);
  assert.equal(await el('#savebar').isVisible(), false, 'leaving macro assignment must cancel the pending target');
  await el('[data-kind="macro"]').click();
  await el('#search').fill('Home');
  assert.equal(await el('#catalog .catalog-key').count(), 0);
  assert.match(await el('.catalog-empty').textContent(),/没找到与“Home”匹配的宏/);
  await el('.catalog-empty button').click();
  assert.equal(await el('#search:focus').inputValue(), 'Home');
  assert.equal(await el('#catalog .catalog-key').first().getAttribute('data-code'), '74');
  await el('[data-kind="macro"]').click();
  await el('#search').fill('M1');
  assert.match(await el('#catalog button').first().textContent(), /Copy selection/);
  await go('macros'); await el('#assign-macro').click(); await ins.click();
  assert.equal(await ins.locator('.key-face').textContent(), 'M3');
  assert.equal(await el('#draft-mapping').textContent(), 'M3 · 暂无动作');
  await el('#save').click();
  assert.match(await el('#action-diff').textContent(),/Ins → M3 · 暂无动作/);
  await el('#action-cancel').click();
  await el('#undo-key').click();
  assert.ok(await ins.evaluate(e => e === document.activeElement));
  await el('[data-kind="chord"]').click();
  await el('input[name="modifier"][value="1"]').check();
  await el('input[name="modifier"][value="2"]').check();
  await el('#modifier-side').selectOption('right');
  const homeChoice = el('#catalog button[data-code="' + 0x134a + '"]');
  await homeChoice.hover();
  assert.equal(await homeChoice.getAttribute('aria-label'), 'RCtrl+RShift+Home');
  assert.match(await el('.choice-preview').textContent(), /RCtrl\+RShift\+Home/);
  await el('#modifier-side').click({trial:true});
  await el('#search').fill('Home');
  const chord = el('#catalog button').first();
  assert.equal(await chord.getAttribute('data-code'), String(0x134a));
  assert.match(await chord.textContent(), /^RCtrl\+RShift\+Home/);
  await chord.click();
  assert.equal(await chord.getAttribute('aria-pressed'), 'true');
  assert.equal(await el('#draft-mapping').textContent(), 'RCtrl+RShift+Home');
  assert.equal(await ins.locator('.key-face small').count(), 1);
  assert.ok(await ins.locator('.key-face').evaluate(e => e.scrollWidth <= e.clientWidth));
  await el('#undo-key').click();
  await el('#system-layer').selectOption('mac');
  assert.equal(await ui.evaluate(() => Boolean(document.activeViewTransition)), false, 'reduced motion must switch systems directly');
  for (const [position, legend] of [['4,0','⇧'], ['4,12','R⇧'], ['5,1','⌥'], ['5,2','⌘'], ['5,9','R⌘'], ['5,11','R⌥']]) {
    const key = el('#keyboard [data-position="' + position + '"]');
    assert.equal(await key.locator('.key-face').textContent(), legend);
    assert.equal(await key.locator('.key-physical').count(), 0);
  }
  await el('#keyboard [data-position="0,13"]').click();
  await el('#search').fill('复制'); await el('#catalog button').first().click();
  assert.equal(await el('#draft-mapping').textContent(),'⌘C');
  await el('[data-layer="1"]').click();
  assert.equal(await el('#keyboard [data-position="0,13"] .key-face').textContent(),'⌘C');
  assert.equal(await el('#original-mapping').textContent(),'沿用基础层 · Insert');
  assert.equal(await el('#draft-mapping').textContent(),'沿用基础层 · ⌘C');
  assert.equal(await el('#raw-code').inputValue(),'0x0001');
  assert.equal(await el('#keyboard .is-changed').count(),0);
  await el('[data-layer="0"]').click();
  await el('#review').click(); assert.match(await el('#review-list').textContent(),/⌘C/);
  await el('#close-review').click(); await el('#undo-key').click();
  await el('#system-layer').selectOption('windows');
  await el('[data-layer="3"]').click();
  const fn = el('#keyboard [data-position="5,10"]');
  await fn.click();
  await ui.emulateMedia({ reducedMotion: 'no-preference' });
  const boardBeforeSwitch = await el('#layout-preview').boundingBox();
  for (const [system, layer] of [['mac', 1], ['windows', 3]]) {
    await el('#system-layer').selectOption(system);
    assert.deepEqual(await el('#layout-preview').boundingBox(), boardBeforeSwitch);
    assert.equal(await el('#layers [aria-pressed="true"]').getAttribute('data-layer'), String(layer));
    assert.equal(await fn.getAttribute('aria-pressed'), 'true');
    assert.ok(await fn.evaluate(key => {
      const {x, y, width, height} = key.getBoundingClientRect();
      return key.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    }), 'system change blocked a visible key');
  }
  await el('#system-layer').press('ArrowDown');
  await el('#system-layer').press('ArrowUp');
  assert.equal(await el('#system-layer').inputValue(), 'windows');
  assert.equal(await el('#layers [aria-pressed=true]').getAttribute('data-layer'), '3');
  await ui.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await fn.locator('.key-face').textContent(),'Fn');
  assert.match(await el('#original-mapping').textContent(),/沿用基础层.*Windows · Fn/);
  assert.equal(await el('#raw-code').inputValue(),'0x0001');
  assert.equal(await el('#pending-mapping').isVisible(),false);
  assert.equal(await el('#keyboard [data-position="1,1"] .key-face').textContent(),'BT 1');
  assert.equal(await el('#keyboard [data-position="1,13"] .key-face').textContent(),'服务层 5');
  assert.equal(await el('#keyboard [data-position="4,8"] .key-face').textContent(),'macOS');
  assert.match(await el('#keyboard [data-position="2,0"]').getAttribute('title'),/0x7E00/);
  await el('#keyboard [data-position="0,14"]').click(); await el('#open-bound-macro').click();
  assert.equal(await el('#macro-name').inputValue(),'Copy selection to clipboard and return to editor');
  assert.ok(await el('.macro-slot[aria-pressed=true]:focus').isVisible());
  await go('keymap');
  await el('#keyboard [data-position="0,2"]').click();
  assert.equal(await el('#original-mapping').textContent(),'屏幕亮度 +');
  assert.equal(await el('#category').inputValue(),'媒体灯光');
  await capture(ui,'fn-layer');
  await el('#advanced-layers summary').click();
  await el('#advanced-layer').selectOption('4');
  assert.equal(await el('#system-layer').inputValue(),'service');
  assert.ok(await el('#more-layer-label:focus').isVisible());
  assert.equal(await el('#original-mapping').textContent(),'沿用下层');
  assert.equal(await el('#keyboard .is-inherited').count(),0);
  await el('#system-layer').selectOption('windows');
  await fn.click();
  await el('.advanced summary').click();
  await el('#raw-code').fill('0x5221'); await el('#raw-apply').click();
  assert.equal(await fn.locator('.key-face').textContent(),'L1');
  await el('#review').click(); await el('#changes .change-undo').click();
  assert.equal(await el('#review-dialog').isVisible(),false);
  assert.equal(await fn.locator('.key-face').textContent(),'Fn');
  await el('.advanced summary').click();
  await el('#keyboard [data-position="0,13"]').click(); await el('#search').fill('Home');
  await el('#search').press('ArrowDown');
  assert.ok(await el('#catalog button').first().evaluate(e => e === document.activeElement));
  await ui.keyboard.press('Enter');
  assert.equal(await el('#draft-mapping').textContent(),'Home');
  await ui.keyboard.press('Control+z');
  assert.equal(await el('#draft-mapping').textContent(),'');
  assert.equal(await el('#catalog button:focus').getAttribute('data-code'), String(0x4a));
  await ui.keyboard.press('Control+Shift+z');
  assert.equal(await el('#draft-mapping').textContent(),'Home');
  assert.equal(await el('#catalog button:focus').getAttribute('aria-pressed'), 'true');
  await ui.keyboard.press('Escape');
  assert.equal(await el('#search:focus').inputValue(), 'Home');
  assert.equal(await el('#keyboard [data-position="0,14"] .key-face').textContent(),'M1');
  assert.match(await el('#keyboard [data-position="0,14"]').getAttribute('title'), /Copy selection to clipboard/);
  await capture(ui,'keymap-1440');
  for (const [width,height] of [[1440,900],[1366,768],[390,844]]) {
    await ui.setViewportSize({width,height});
    if (width<768) {
      if (await el('#close-inspector').isVisible()) await el('#close-inspector').click();
      await el('#keyboard [data-position="0,13"]').click();
      assert.ok(await el('#inspector.is-open').isVisible());
      assert.ok(await el('#keyboard [data-position="0,13"] .key-face').evaluate(e=>e.scrollWidth<=e.clientWidth),'truncated Home');
      await el('#review').click();
      assert.ok(await el('#review-dialog[open]').isVisible());
      assert.ok(await el('#discard-all').isVisible());
      await el('#close-review').click();
      assert.ok(await el('#inspector.is-open').isVisible());
      await el('#save').click({trial: true});
      await capture(ui,'keymap-390');
      await el('#close-inspector').click();
      assert.equal(await el('#keyboard [data-position="0,13"]').evaluate(e=>e===document.activeElement),true);
    }
    const geometry=await ui.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect();
      const right=box('#keyboard [data-position="2,14"]'), strip=box('#case-touch');
      const body=box('.keyboard-body'), save=box('.savebar');
      const scroller=document.querySelector('#view-scroll');
      return {overflow:document.documentElement.scrollWidth>innerWidth || scroller.scrollWidth>scroller.clientWidth,
        right:right.right,strip:strip.left,body:body.bottom,save:save.top,ratio:body.width/body.height};
    });
    assert.equal(geometry.overflow,false,'page overflow at '+width);
    assert.ok(geometry.right<=geometry.strip,'overlapping strip');
    assert.ok(Math.abs(geometry.ratio-341.2/126)<.012,'keyboard aspect');
    if (width>=1200) {
      assert.ok(geometry.body < geometry.save, 'keyboard hidden by footer');
      const editor = await el('#key-editor').boundingBox();
      assert.ok(editor.y + editor.height <= geometry.save, 'assignment panel clipped at ' + width + '×' + height);
    }
    if (width===1366) await capture(ui,'keymap-1366');
    let zoomedBoard;
    if (width<768) {
      const surface = el('#key-surface');
      assert.ok(await surface.evaluate(e => e.scrollWidth <= e.clientWidth), 'overview must show the entire keyboard');
      await el('#zoom-view').click();
      assert.ok(await surface.evaluate(e => e.scrollWidth > e.clientWidth), 'zoom should allow panning');
      await surface.evaluate(e => { e.scrollLeft = e.scrollWidth; });
      zoomedBoard = await el('#keyboard').boundingBox();
    }
    await el('#case-touch').click();
    if (width<768) {
      assert.ok(await el('#key-surface').evaluate(e => e.scrollWidth <= e.clientWidth), 'touch preview should fit the whole keyboard');
      await go('lighting');
      assert.deepEqual(await el('#light-keyboard').boundingBox(), zoomedBoard, 'backlight preview lost its place');
      await go('touch');
      assert.ok(await el('#key-surface').evaluate(e => e.scrollWidth <= e.clientWidth));
    }
    const detail = await el('#touch-detail').boundingBox();
    for (const part of ['.side-case', '.side-caps']) {
      const box = await el(part).boundingBox();
      assert.ok(box.x >= detail.x && box.x + box.width <= detail.x + detail.width &&
        box.y >= detail.y && box.y + box.height <= detail.y + detail.height, 'cropped '+part+' at '+width);
    }
    await el('[data-gesture="toggle"]').click();
    assert.ok(await el('.gesture-hold').isVisible());
    assert.equal(await el('#keyboard .is-gesture').count(),2);
    if (width===1440) {
      await capture(ui,'touch');
      await capture(el('#touch-inspector'),'touch-inspector');
    }
    if (width<768) await capture(ui,'touch-390');
    if (width<768) {
      await el('#close-inspector').click();
      assert.deepEqual(await el('#keyboard').boundingBox(), zoomedBoard, 'touch preview lost the zoomed editor position');
      await el('#key-surface').evaluate(e => { e.scrollLeft = 0; });
      await go('touch');
      await el('[data-gesture="screen"]').click();
      const surface = await el('#key-surface').boundingBox();
      for (const part of ['#keyboard .is-gesture', '#case-touch i']) {
        const box = await el(part).boundingBox();
        assert.ok(box.x >= surface.x && box.x + box.width <= surface.x + surface.width, 'touch preview clipped ' + part);
      }
      await ui.keyboard.press('Escape');
      assert.ok(await el('[data-view="touch"]').evaluate(e => e === document.activeElement));
      assert.equal(await el('#key-surface').evaluate(e => e.scrollLeft), 0, 'closing the touch sheet panned the keyboard');
    } else await go('keymap');
  }
  await ui.setViewportSize({width:1440,height:900});
  await el('#language').selectOption('en');
  assert.equal(await el('#language').inputValue(),'en'); assert.match(await el('#save').textContent(),/Save/);
  await ui.setViewportSize({width:820,height:856});
  await el('#advanced-layers summary').click();
  assert.ok(await el('#mode-tip').isVisible());
  for (const width of [820,600,320]) {
    await ui.setViewportSize({ width, height:856 });
    const menu = await el('.layer-menu').boundingBox();
    assert.ok(menu.x >= 0 && menu.x + menu.width <= width, 'service layer menu exceeded the viewport at ' + width);
    assert.ok(await el('#mode-tip kbd').evaluateAll(keys => {
      const pairs = keys.map(key => key.parentElement.getBoundingClientRect());
      return pairs.length === 2 && pairs[0].top === pairs[1].top && pairs[0].right < pairs[1].left
        && pairs.every(pair => pair.height < 30);
    }), 'English keyboard mode shortcuts wrapped at ' + width);
  }
  await el('#advanced-layers summary').click();
  await ui.setViewportSize({width:390,height:844});
  await ins.click(); await el('#save').click();
  assert.ok(await el('#inspector.is-open').isVisible());
  await el('#test-saved-key').click();
  await ui.setViewportSize({width:1440,height:900});
  assert.equal(await el('#savebar').isVisible(),false);
  assert.equal(await el('#test-status').textContent(),'Listening for keys');
  assert.match(await el('#test-prompt').textContent(),/Press Ins on the keyboard/);
  await ui.keyboard.down('Home');
  assert.equal(await el('#test-board .is-held').textContent(),'Home');
  await ui.keyboard.up('Home');
  assert.equal(await el('#test-board .was-tested').textContent(),'Home');
  assert.equal(await el('#last-key').textContent(),'Home');
  assert.match(await el('#test-result').textContent(), /Received Home · Matches/);
  await ui.keyboard.down('Backspace');
  assert.equal(await el('#test-board .is-held').textContent(),'Backspace');
  await ui.keyboard.down('Home');
  assert.equal(await el('#test-board .is-held').count(),2);
  await ui.keyboard.up('Backspace');
  assert.equal(await el('#test-board .is-held').textContent(),'Home');
  assert.equal(await el('#test-keys .is-held').textContent(),'Home · 2');
  await ui.keyboard.up('Home');
  assert.ok((await el('#test-board .was-tested').allTextContents()).includes('Backspace'));
  const endTest = await el('#test-toggle').boundingBox();
  const badge = await el('#test-keys > span').first().boundingBox();
  for (let i=0; i<8; i++) await ui.keyboard.press('Home');
  assert.deepEqual(await el('#test-keys > span').first().boundingBox(), badge, 'the 10th press resized the key counter');
  await el('#test-toggle').click(); assert.equal(await el('#test-area').getAttribute('class'),'test-area');
  assert.deepEqual(await el('#test-toggle').boundingBox(),endTest,'Resume test moved the button');
  await el('#test-save-run').click(); assert.ok(await el('#test-save-run').isDisabled());
  assert.equal(await el('#test-status').textContent(),'Run saved');
  assert.equal(await el('#test-prompt').textContent(),'Windows · Physical key Ins');
  await capture(ui,'tester');
  await el('#test-clear').click();
  assert.equal(await el('#test-keys').textContent(),'');
  assert.equal(await el('#test-board .was-tested').count(),0);
  await go('macros'); assert.equal(await el('#macro-timeline li').count(),80);
  await el('#record-delay-mode').focus();
  for (const target of ['.step-number', '#macro-text']) {
    await ui.keyboard.press('Tab');
    assert.ok(await el(target + ':focus').isVisible(), 'Tab should reach ' + target + ' even with 80 steps');
  }
  await el('.step-number').first().press('End');
  await ui.keyboard.press('ArrowUp');
  assert.match(await el('.step-number:focus').getAttribute('aria-label'), /79.*Tap.*A/);
  await ui.keyboard.press('Enter');
  assert.ok(await el('#macro-timeline select:focus').isVisible());
  await ui.keyboard.press('Escape');
  assert.equal(await el('.step-number:focus').textContent(), '79');
  await ui.keyboard.press('Home');
  await go('test'); assert.equal(await el('#test-prompt').isVisible(),false);
  await el('#workbench').click();
  assert.ok(await el('#view-macros').isVisible(), 'return to the last workspace module');
  await el('#add-delay').click();
  assert.ok(await el('#macro-timeline').evaluate(timeline => {
    const last = timeline.lastElementChild.getBoundingClientRect();
    const area = timeline.getBoundingClientRect();
    return last.top >= area.top - 1 && last.bottom <= area.bottom + 1;
  }), 'appended action is outside the visible sequence');
  await el('#undo').click();
  await el('.step-number').nth(12).click(); assert.equal(await el('#macro-timeline select').count(),1);
  const stepEditor = await el('#macro-timeline select').elementHandle();
  await capture(ui,'macros');
  await go('lighting'); await capture(ui,'backlight');
  assert.ok(await el('[data-level="2"]').getAttribute('aria-pressed')==='true');
  await go('keymap'); await el('#keyboard [data-position="0,13"]').click();
  await el('#search').fill('End'); await el('#catalog button').filter({hasText:/^End/}).first().click();
  assert.ok(await stepEditor.evaluate(e=>e === document.querySelector('#macro-timeline select')), 'hidden macro step editor was rebuilt');
  await el('#undo-key').click(); await stepEditor.dispose();
  await el('#keyboard [data-position="0,14"]').click(); await el('#open-bound-macro').click();
  assert.equal(await el('#macro-name').inputValue(),'Copy selection to clipboard and return to editor');
  assert.ok(await el('.macro-slot[aria-pressed=true]:focus').isVisible());
  await el('.binding-chip').first().click();
  assert.ok(await el('#view-keymap').isVisible());
  await el('[data-layer="3"]').click();
  await el('#keyboard [data-position="0,13"]').click();
  await el('#search').fill('Home'); await el('#catalog button').first().click();
  await el('#save').click(); await el('#test-saved-key').click();
  assert.match(await el('#test-prompt').textContent(),/Windows · Fn · Hold Fn, then press Ins on the keyboard/);
  await el('#test-toggle').click(); await go('keymap');
  await el('[data-layer="2"]').click(); await ins.click();
  await el('#search').fill('End'); await el('#catalog button').first().click();
  await el('#connect').click();
  assert.equal(await el('#base-label').textContent(), 'Last read');
  assert.equal(await el('#notice').isVisible(),false, 'disconnection obscured the keyboard');
  assert.equal(await el('.action-picker').isVisible(), false);
  assert.equal(await el('#save').textContent(), 'Reconnect');
  await go('macros'); await el('.macro-slot').nth(1).click();
  assert.match(await el('#macro-status').textContent(), /0 actions · Last read/);
  await el('.macro-slot').first().click();
  assert.equal(await el('#macro-timeline li').count(), 80);
  assert.equal(await el('#macro-timeline button, #macro-timeline input, #macro-timeline select').count(), 0);
  await go('keymap');
  await ui.setViewportSize({width:390,height:844}); await ins.click();
  assert.ok(await el('#inspector.is-open').isVisible());
  const physical = await el('.inspector-heading').boundingBox();
  assert.ok(physical.y + physical.height <= (await el('.mapping-pair').boundingBox()).y, 'read-only keycap covers the mapping');
  await el('#review').click();
  await el('#discard-all').click();
  assert.ok(await el('#action-cancel:focus').isVisible());
  assert.match(await el('#action-diff').textContent(), /Ins.*End/);
  await ui.keyboard.press('Escape');
  assert.ok(await el('#review-dialog[open]').isVisible());
  await el('#review-save').click();
  await el('#restore-draft:focus').waitFor();
  assert.equal(await el('#inspector.is-open').count(),0);
  await el('#restore-draft').click(); await el('#action-confirm').click();
  await go('keymap'); await ins.click();
  assert.equal(await el('#original-mapping').textContent(),'Home');
  assert.equal(await el('#draft-mapping').textContent(),'End');
  await el('#undo-key').click(); await el('#close-inspector').click();
  const reader = await browser.newContext({locale:'en'});
  await reader.addInitScript(() => { Object.defineProperty(navigator, 'hid', {value:undefined, configurable:true}); });
  const library = await reader.newPage();
  library.on('pageerror', e => errors.push(e.message));
  await library.goto(base); await library.locator('#keyboard .key').first().waitFor();
  assert.equal(await library.locator('#guide-title').textContent(),'This page can’t connect to your keyboard');
  assert.equal(await library.locator('#profile-select').isVisible(), false);
  await library.locator('[data-view="backup"]').click();
  assert.ok(await library.locator('#view-backup').isVisible());
  await library.locator('#sample-profile').click();
  await library.locator('#action-dialog[open]').waitFor();
  assert.equal(await library.locator('#action-diff details').count(),6);
  await library.locator('#action-cancel').click();
  const profilePath = new URL('examples/navigation.json',root);
  await library.locator('#import-file').setInputFiles({name:'Navigation sample.json',mimeType:'application/json',buffer:await readFile(profilePath)});
  await library.locator('#action-dialog[open]').waitFor();
  assert.equal(await library.locator('#action-title').textContent(),'Navigation sample');
  assert.ok(await library.locator('#connect').isDisabled());
  await ui.setViewportSize({width:390,height:844});
  for (const name of ['macros','lighting','backup','test','device']) {
    await go(name);
    assert.ok(await scroller.evaluate(e=>e.scrollWidth<=e.clientWidth && document.documentElement.scrollWidth<=innerWidth),'page overflow in '+name);
  }
  await ui.setViewportSize({width:1366,height:768});
  await go('macros');
  await el('.macro-slot').nth(1).click();
  await el('#macro-text').fill('Flow');
  await el('#add-text').click();
  await el('#rename-macro').click();
  await el('#macro-name').fill('Flow greeting');
  await el('#macro-name').press('Tab');
  await go('lighting');
  await el('[data-level="3"]').click();
  await el('[data-effect="1"]').click();
  await go('keymap');
  await ins.click();
  await el('#search').fill('ArrowLeft');
  await el('#search').press('Enter');
  assert.match(await el('#save-subtitle').textContent(), /Keyboard · 3.*Names · 1/);
  await el('#review').click();
  assert.equal(await el('#onboard-count').textContent(),'3');
  assert.equal(await el('#names-count').textContent(),'1');
  await capture(ui,'review');
  await el('#name-changes .change-target').click();
  assert.equal(await el('#macro-name:focus').inputValue(),'Flow greeting');
  await el('.macro-slot').first().click();
  await el('#review').click();
  await el('#other-changes .change-target').filter({hasText:'Flow'}).click();
  assert.ok(await el('.macro-slot:nth-child(2):focus').isVisible());
  await el('#macro-timeline .step-number').first().click();
  assert.equal(await el('#macro-timeline input').inputValue(),'Flow');
  await el('#review').click();
  await el('#other-changes .change-target').filter({hasText:'Backlight'}).click();
  assert.ok(await el('[data-level="3"]:focus').isVisible());
  await go('keymap');
  await el('#system-layer').selectOption('mac');
  await el('#keyboard [data-position="0,1"]').click();
  await el('#review').click();
  await el('#changes .change-target').click();
  assert.equal(await el('#system-layer').inputValue(),'windows');
  assert.ok(await el('#keyboard [data-position="0,13"]:focus').isVisible());
  await el('#review').click();
  await el('#review-save').click();
  await el('#test-saved-key').waitFor();
  assert.equal(await el('#save-title').textContent(), 'Saved 3 changes to the keyboard');
  assert.match(await el('#save-subtitle').textContent(), /1 key · 1 macro · Backlight · Saved 1 macro name in this browser/);
  await el('#refresh').click();
  await el('#refresh:enabled').waitFor();
  assert.equal(await el('#original-mapping').textContent(),'←');
  assert.equal(await el('#notice').isVisible(),false,'refresh feedback obscured the keyboard');
  await go('lighting');
  assert.equal(await el('[data-effect="1"]').getAttribute('aria-pressed'),'true');
  assert.equal(await el('[data-level="3"]').getAttribute('aria-pressed'),'true');
  await go('macros');
  assert.equal(await el('#macro-timeline li').count(),1);
  assert.equal(await el('#macro-timeline input').inputValue(),'Flow');
  assert.equal(await el('#macro-name').inputValue(),'Flow greeting');
  await ui.setViewportSize({width:320,height:700});
  await el('#rename-macro').click();
  await el('#macro-name').fill('Temporary name');
  await el('#macro-name').press('Escape');
  assert.equal(await el('#macro-name').inputValue(),'Flow greeting');
  assert.equal(await el('#savebar').isVisible(),false);
  await el('#macro-name').fill('M'.repeat(48));
  await el('#macro-name').press('Enter');
  assert.ok(await el('#undo').isEnabled(), 'renaming a macro did not enable undo');
  assert.ok(await el('#save').isVisible());
  assert.equal(await el('#save').textContent(),'Save in this browser');
  await el('#assign-macro').click();
  const promptHeight = await el('.stage-status').evaluate(row => row.offsetHeight);
  const prompt = await el('#assignment-prompt').boundingBox();
  const cancel = await el('#cancel-assignment').boundingBox();
  assert.ok(prompt.width >= 155 && prompt.x + prompt.width <= cancel.x && cancel.x + cancel.width <= 320,
    'the assignment prompt or its cancel action was obscured by a long macro name');
  await el('#keyboard [data-position="3,1"]').click();
  assert.ok(await el('.stage-status').evaluate(row => row.offsetHeight) <= promptHeight, 'a long macro name expanded the status row');
  await el('#review').click();
  const mixedSave = await el('#review-save').boundingBox();
  await el('#changes .change-undo').click();
  assert.equal(await el('#review-save').textContent(),'Save in this browser');
  assert.deepEqual(await el('#review-save').boundingBox(), mixedSave, 'changing the save destination moved the action');
  await el('#close-review').click();
  await go('backup');
  await el('#profile-new').click();
  await el('#name-input').fill('W'.repeat(48));
  await el('#name-input').press('Enter');
  assert.ok(await el('#profile-result').textContent());
  assert.equal(await el('#notice').isVisible(),false,'profile feedback obscured the library');
  assert.ok(await el('.profile-card').last().locator('button:visible').evaluateAll(buttons =>
    buttons.every(b => b.offsetTop === buttons[0].offsetTop)), 'profile actions wrapped at 320px');
  await reader.close();
  await checkEditingContinuity();
  await checkKeyboardNavigation();
  await checkCompactEditing();
  await checkTouchLayout();
  await checkProfilesAndMacros();
  await checkDeviceCapabilities();
  await checkVerificationAndRecovery();
  assert.deepEqual(remote,[]); assert.deepEqual(errors,[]);
  console.log('Passed · offline update with an open draft, offline demo isolation, matrix coordinates and keycodes, theme persistence, mixed write and readback, 1440/1366/820/390px layouts, mobile save and review, key and chord selection, macro targeting, readback tester, disconnect and draft recovery');
} finally { await browser.close(); server.closeAllConnections(); server.close(); }
