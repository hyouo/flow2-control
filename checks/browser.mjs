import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { readBackup } from '../public/model.js';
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
    collections = [{ usagePage: 0xff60, usage: 0x61 }];
    async open() { deviceEvents.push('open'); this.opened = true; }
    async close() { this.opened = false; }
    async sendReport(_id, packet) {
      const r = new Uint8Array(packet);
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
const errors = [];
async function capture(page, name) {
  if (!process.env.FLOW2_SCREENSHOTS) return;
  await mkdir(process.env.FLOW2_SCREENSHOTS,{recursive:true});
  await page.screenshot({path:process.env.FLOW2_SCREENSHOTS+'/'+name+'.png'});
}
try {
  const context = await browser.newContext({ locale: 'zh-CN', viewport:{width:1440,height:900}, reducedMotion:'reduce' });
  await context.addInitScript(installSample, { maps, macros });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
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
  await qOffline('#matrix-view').click();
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
  for (const face of [selectedKey.locator('.key-face'), qOffline('#selected-key')]) {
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
  assert.equal(await qOffline('.macro-slot .slot-name').first().textContent(),'4 个动作');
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
  await qOffline('#changes .change-item button').first().click();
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
  ui.setDefaultTimeout(6000);
  const el = s => ui.locator(s);
  const go = async name => {
    const button = el('[data-view="' + name + '"]');
    if (!await button.isVisible()) await el('#workbench').click();
    await button.click();
  };
  await ui.goto(base); await el('#connect').click();
  await el('#connection-dot.online').waitFor();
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
    const sample = await el('#cap-model').boundingBox();
    const advanced = await el('.advanced summary').boundingBox();
    for (const key of ['3,1','5,6','5,10','0,13']) {
      await el('#keyboard [data-position="'+key+'"]').click();
      if (key==='5,10') await el('#category').selectOption('常用');
      assert.deepEqual(await commonHome.boundingBox(), homePosition, 'selecting a key displaced Home at '+width);
      assert.deepEqual(await el('#cap-model').boundingBox(), sample, 'sample resized for '+key);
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
    }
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
  assert.equal(await el('#module-tabs').isVisible(), false);
  await el('#workbench').click();
  const ins = el('#keyboard [data-position="0,13"]');
  await ins.click();
  assert.ok(await el('#catalog button').filter({hasText: /^Home$/}).isVisible());
  assert.ok(await el('#catalog button').filter({hasText: /^复制/}).isVisible());
  assert.equal(await el('#cancel-assignment').isVisible(), false);
  assert.equal(await el('#savebar').isVisible(), false, 'leaving macro assignment must cancel the pending target');
  await el('[data-kind="macro"]').click();
  await el('#search').fill('Home');
  assert.equal(await el('#catalog button').count(), 0);
  await el('#search').fill('M1');
  assert.match(await el('#catalog button').first().textContent(), /Copy selection/);
  await go('macros'); await el('#assign-macro').click(); await ins.click();
  assert.equal(await ins.locator('.key-face').textContent(), 'M3');
  await el('#undo-key').click();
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
  for (const [system, direction, layer] of [['mac', 1, 1], ['windows', -1, 3]]) {
    const [outgoing, incoming] = await el('#system-layer').evaluate(async (menu, system) => {
      menu.value = system;
      menu.dispatchEvent(new Event('change'));
      const transition = document.activeViewTransition;
      await transition.ready;
      for (const animation of document.getAnimations()) {
        if (animation.effect.pseudoElement?.endsWith('(keyboard)')) {
          animation.currentTime = animation.effect.getTiming().duration / 3;
        }
      }
      const offsets = ['old', 'new'].map(side => {
        const style = getComputedStyle(document.documentElement, '::view-transition-' + side + '(keyboard)');
        return new DOMMatrix(style.transform).m41;
      });
      await transition.finished;
      return offsets;
    }, system);
    assert.ok(outgoing * direction < 0 && incoming * direction > 0, 'incorrect keyboard slide direction for ' + system);
    assert.deepEqual(await el('#layout-preview').boundingBox(), boardBeforeSwitch);
    assert.equal(await el('#layers [aria-pressed="true"]').getAttribute('data-layer'), String(layer));
    assert.equal(await fn.getAttribute('aria-pressed'), 'true');
  }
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
  await go('keymap');
  await el('#keyboard [data-position="0,2"]').click();
  assert.equal(await el('#original-mapping').textContent(),'屏幕亮度 +');
  assert.equal(await el('#category').inputValue(),'媒体灯光');
  await capture(ui,'fn-layer');
  await el('#advanced-layers summary').click();
  await el('#advanced-layer').selectOption('4');
  assert.equal(await el('#system-layer').inputValue(),'service');
  assert.equal(await el('#original-mapping').textContent(),'沿用下层');
  assert.equal(await el('#keyboard .is-inherited').count(),0);
  await el('#system-layer').selectOption('windows');
  await fn.click();
  await el('.advanced summary').click();
  await el('#raw-code').fill('0x5221'); await el('#raw-apply').click();
  assert.equal(await fn.locator('.key-face').textContent(),'L1');
  await el('#review').click(); await el('#changes .change-item button').click();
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
    if (width<768) {
      const surface = el('#key-surface');
      assert.ok(await surface.evaluate(e => e.scrollWidth <= e.clientWidth), 'overview must show the entire keyboard');
      await el('#zoom-view').click();
      assert.ok(await surface.evaluate(e => e.scrollWidth > e.clientWidth), 'zoom should allow panning');
    }
    await el('#case-touch').click();
    if (width<768) {
      const board = await el('#keyboard').boundingBox();
      const pan = await el('#key-surface').evaluate(e => e.scrollLeft);
      assert.ok(pan > 0, 'right edge should be in view');
      await go('lighting');
      assert.deepEqual(await el('#light-keyboard').boundingBox(), board, 'backlight preview lost its place');
      await go('touch');
      assert.equal(await el('#key-surface').evaluate(e => e.scrollLeft), pan, 'touch view lost its place');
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
      await el('#key-surface').evaluate(e => { e.scrollLeft = 0; });
      await go('touch');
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
  assert.ok(await el('#mode-tip').evaluate(e=>e.getBoundingClientRect().height < 30), 'hardware shortcuts wrap vertically in English');
  await el('#advanced-layers summary').click();
  await ui.setViewportSize({width:390,height:844});
  await ins.click(); await el('#save').click();
  assert.ok(await el('#inspector.is-open').isVisible());
  await el('#test-saved-key').click();
  await ui.setViewportSize({width:1440,height:900});
  assert.equal(await el('#savebar').isVisible(),false);
  assert.equal(await el('#test-status').textContent(),'Listening for keys');
  assert.match(await el('#test-prompt').textContent(),/Press physical Ins/);
  await ui.keyboard.down('Home');
  assert.equal(await el('#test-board .is-held').textContent(),'Home');
  await ui.keyboard.up('Home');
  assert.equal(await el('#test-board .was-tested').textContent(),'Home');
  assert.equal(await el('#last-key').textContent(),'Home');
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
  await el('.binding-chip').first().click();
  assert.ok(await el('#view-keymap').isVisible());
  await el('[data-layer="3"]').click();
  await el('#keyboard [data-position="0,13"]').click();
  await el('#search').fill('Home'); await el('#catalog button').first().click();
  await el('#save').click(); await el('#test-saved-key').click();
  assert.match(await el('#test-prompt').textContent(),/Windows · Fn · Hold Fn, then press physical Ins/);
  await el('#test-toggle').click(); await go('keymap');
  await el('[data-layer="2"]').click(); await ins.click();
  await el('#search').fill('End'); await el('#catalog button').first().click();
  await el('#connect').click();
  assert.equal(await el('#base-label').textContent(), 'Last read');
  assert.equal(await el('#notice').isVisible(),false, 'disconnection obscured the keyboard');
  assert.equal(await el('.action-picker').isVisible(), false);
  assert.equal(await el('#save').textContent(), 'Reconnect keyboard');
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
  await el('#review').click(); await el('#review-save').click();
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
  assert.equal(await library.locator('#guide-title').textContent(),'Keyboard layout preview');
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
  await el('#macro-name').fill('Flow greeting');
  await el('#macro-name').press('Tab');
  await go('lighting');
  await el('[data-level="3"]').click();
  await el('[data-effect="1"]').click();
  await go('keymap');
  await ins.click();
  await el('#search').fill('ArrowLeft');
  await el('#search').press('Enter');
  assert.match(await el('#save-subtitle').textContent(), /Onboard changes · 3.*Local names · 1/);
  await el('#save').click();
  await el('#test-saved-key').waitFor();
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
  await el('#keyboard [data-position="3,1"]').click();
  assert.equal(await el('.stage-status').evaluate(row => row.offsetHeight), promptHeight, 'a long macro name expanded the status row');
  await el('#review').click();
  const mixedSave = await el('#review-save').boundingBox();
  await el('#changes .change-item button').click();
  assert.equal(await el('#review-save').textContent(),'Save in this browser');
  assert.deepEqual(await el('#review-save').boundingBox(), mixedSave, 'changing the save destination moved the action');
  await el('#close-review').click();
  await go('backup');
  await el('#profile-new').click();
  await el('#name-input').fill('W'.repeat(48));
  await el('#name-input').press('Enter');
  assert.ok(await el('#profile-result').textContent());
  assert.equal(await el('#notice').isVisible(),false,'profile feedback obscured the library');
  assert.ok(await el('.profile-card').last().locator('button').evaluateAll(buttons =>
    buttons.every(b => b.offsetTop === buttons[0].offsetTop)), 'profile actions wrapped at 320px');
  await reader.close();
  assert.deepEqual(remote,[]); assert.deepEqual(errors,[]);
  console.log('Passed · offline update with an open draft, offline demo isolation, matrix coordinates and keycodes, theme persistence, mixed write and readback, 1440/1366/820/390px layouts, mobile save and review, key and chord selection, macro targeting, readback tester, disconnect and draft recovery');
} finally { await browser.close(); server.closeAllConnections(); server.close(); }
