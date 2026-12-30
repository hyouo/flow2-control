# FLOW2 Control guide

[Open the configurator](https://hyouo.github.io/flow2-control/) · [Remap your first key](../README.en.md#turn-ins-into-home) · [中文](guide.md)

## Select and search

Select a key in the diagram to try remapping it on a sample layout. You can also choose **Try a key** and use the arrow keys to select a key. You can view and export existing profiles. Demo edits disappear when you exit. Exit the demo and connect over USB to configure the hardware.

On desktop, select **Ins** and hover over **Home** in the action list. The diagram previews **Ins → Home**. Move away to dismiss the preview or click to update the draft. In **Matrix** mode the diagram shows coordinates and keycodes instead.

On narrow screens, the entire keyboard fits by default. Tap **Zoom in** to bring the selected key into view. Swipe left or right to find a key, or up and down if some rows are out of view. Tap **Fit keyboard** to return to the overview.

In the demo or while connected, select **Matrix** below the keyboard to see each key’s row and column, starting at zero. Before connecting, open **Device** and choose **Show matrix positions**. Hover over **Ins** to see `R0 · C13`. When connected or in the demo, the status bar also shows the current layer’s keycode. Remapping **Ins** to **Home** changes the draft value to `0x004A`.

On desktop, press Tab to focus the keyboard diagram, use the arrow keys to pick a key and press Enter to search. Try **Bksp**, **PgDn**, **ArrowLeft**, **Volume Down**, **Copy** or **0x004A**. Press Enter to use the first match or press ↓ to browse results with the arrow keys. Home and End jump to the first and last results. Tab leaves the entire list. Press Esc to return to the search field and again to clear it.

Your search stays in place when you switch between **Keys**, **Chords** and **Macros**. On a six-layer OE927, searching for **Fn** shows the current system’s Fn layer first. Windows uses layer 3 and macOS uses layer 1. On either Fn layer, open **Common actions** and choose **From base** to inherit that key’s base assignment. To move Fn, assign it to a new key before changing the original. The app asks you to confirm before you remove the last Fn key or assign an empty macro.

## Copy with one key

For a copy shortcut, select a key under **Keymap**, choose **Copy** and click **Save to keyboard**.

For another shortcut, select a key and choose **Capture chord**. Press and release the shortcut, then press Enter to apply. If your system intercepts it, open **Chords** to set it manually. For example, select **Ctrl** and **Shift**, then click **K** in the list to assign **Ctrl+Shift+K**.

To play back a sequence with one key, record it as a **macro**. The example below uses **Ctrl+C** on Windows to show how recording works.

1. Open **Macros**, select an empty slot such as M1, choose **No delay** and click **Record**. New actions go at the end of the macro.
2. Press and release **Ctrl+C** in the recording area, then click **Stop recording**. The timeline shows each key press and release.
3. Click **Assign to key →**, choose the key that will run the macro, then click **Save to keyboard**.

![Arrows mark slot M1, Record and Assign to key in the macro editor.](images/macro-en.png)

An unnamed slot shows its action count. Select a step number to insert an action after it, or click the action itself to edit it. Editing or deleting a key press also updates its release. When you record with actual or fixed intervals, the sequence shows the total wait time.

Press Tab to enter the sequence. Up and Down move between steps. Home and End jump to the first and last steps. Press Enter to edit, then Tab to reach the move and delete buttons. When editing text or a delay, press Enter to apply the value or Esc to cancel the edit. From the step number, press Tab to leave the sequence. **Skip to add actions** takes you straight to the text field.

Click the pencil next to a macro’s name to rename it. Press Enter to confirm or Esc to cancel. Select **More** to copy or clear a macro. Copying an empty macro clears the destination slot. Review the keys that use that slot before you confirm.

## Restore a key

Before writing to the keyboard, the app keeps a copy of the previous settings called a snapshot. If your browser can’t store it, the snapshot is available only in the current window. To undo the remap from the README, follow these steps.

1. Open **Profiles**. In the **Pre-write snapshot** row, click **Load snapshot…**.
2. Look for **Home → Insert** in the preview. It shows that the key will regain its original action.
3. Click **Load draft**, then **Save to keyboard**. The physical **Ins** key will send Insert again.

![The snapshot preview shows Home changing back to Insert above the Load draft button.](images/restore-en.png)

## Test a remapped key

After saving a single key assignment, select **Test this key**. If you remapped **Ins** to **Home**, press the physical **Ins** key. The app compares the key event it receives with the expected result. Browsers can’t identify the physical key you pressed and may never receive some system shortcuts.

Press Esc to end a regular test. If you’re testing Esc itself, the app records it. Press Tab or choose **End test** to stop. Select **Back to previous test** to continue an earlier session. When clearing an unsaved test, choose **Save and clear** to keep a copy, or cancel to keep testing.

To include the current run in a download, select **Save run** first. The export button shows how many saved runs the file will include. Each run holds up to 500 events, and the browser keeps the last 20 saved runs.

## Backlight and touch strip

Open **Backlight**, choose a brightness level and a steady or breathing effect, then click **Save to keyboard**. At zero brightness the backlight is off. Raise the brightness to see the selected effect.

Click the right edge of the keyboard diagram for the touch strip guide. Choose **System volume** or **Display brightness** to replay the gesture. On the physical keyboard, swipe toward the USB-C port to raise the volume or away from it to lower the volume. Hold Fn while swiping to adjust display brightness, or hold **Fn+Space** for about three seconds to turn the strip on or off. If you moved Fn, the diagram marks the position last read from or saved to the keyboard. Check that the gestures work on the keyboard after remapping.

## Pair over Bluetooth

In wireless mode, hold **Fn+1**, **Fn+2** or **Fn+3** until the blue light flashes slowly. Choose **Flow2-84@Lofree** on the device you want to pair. The blue light stays on for three seconds, then turns off. Press one of the same shortcuts briefly to switch devices. [FLOW 2 84 manual](https://manuals.plus/lofree/flow-2-oe927-84-mechanical-keyboard-manual)

## Keep a profile or move it to another computer

The keyboard stores one active configuration. Your browser keeps your other named profiles, macro names and unfinished edits. On your first visit to **Profiles**, click **View navigation sample** to explore a profile without a keyboard.

Choose **Review** to see keyboard settings and local macro names in separate groups. Select a row with a chevron to return to the key and layer, macro slot or backlight control. While editing, use the curved arrow on the right to revert just that item. The preview highlights the steps that changed in each macro. Expand **Full action sequence** to compare all steps.

If only macro names have changed, click **Save in this browser**. For keys, macro actions or lighting, click **Save to keyboard**. If the keyboard updated but the names didn’t save, **Try again** saves only the names.

Choose **Save as profile…** to keep a copy of the current draft in this browser. If you change a profile after loading it, its name shows **(Edited)**. If you see **(Unsaved)**, retry or export the profile before you close the window.

To move saved settings, open **Profiles** and click **Export backup**. To include pending edits, use **Export draft**. Connect the keyboard on the other computer, click **Choose file**, review the changes and save them to the keyboard.

## If a save or connection is interrupted

- If your latest changes are only in this window, use **Export draft** before reloading. An earlier version may be all the browser can restore.
- If the browser still has a draft after a reload, choose **View draft in this browser** on the home screen to export it from **Profiles**. You can do this without the keyboard.
- Select **Reconnect**, then **Restore draft** to review the remaining changes. If the keyboard already matches your draft, choose **Done**.
- If you choose **Revert all** while editing, select **Undo** in the message to get your changes back. When disconnected or recovering an earlier draft, **Discard draft…** shows what you’ll lose. Confirming permanently removes the draft. Your keyboard settings stay as they are.

## Troubleshooting

- **Selecting the keyboard works, but reading it times out.** Close any other configurator using the keyboard and reconnect.
- **The remap saved, but the key still sends its old action.** Check the system selected in the app. Match it on the keyboard with **Fn+N** for Windows or **Fn+M** for Mac. **Base** sets what happens when you press the key on its own. **Fn** sets what happens while you hold Fn.
- **Import asks for a FLOW2 Control backup.** Lofree’s VIA layout file describes the positions and widths of the keys. To move your settings, use a file exported from **Profiles** in FLOW2 Control.

Hardware tests used a standard US ANSI OE927 with stock firmware. Safari and Firefox can display profiles and run the key tester. For USB configuration, use desktop Chrome or Edge. If you file a report, you can copy the relevant messages from **Device → Connection log**. [Device report](https://github.com/hyouo/flow2-control/issues/new?template=device-report.yml) · [Hardware results](../HARDWARE-TEST.md)

Hardware reports from Mac users and Windows Edge users are welcome. Note the original assignment, what the app shows after saving, what the physical key sends and whether restoring the snapshot brings back the original assignment.

## Use the Windows launcher

From the [latest release](https://github.com/hyouo/flow2-control/releases/latest), download the attachment ending in `-Windows.zip`. You’ll need Node.js 20 or later and either Chrome or Edge.

Extract the entire ZIP, open the `FLOW2 Control` folder and double-click `启动 FLOW2.vbs`. If scripts are disabled, open a terminal in that folder, run `node server.mjs` and visit `http://127.0.0.1:8842/`.

The hosted site and the local app store profiles, macro names and drafts separately. Export anything you want to keep before switching.

## Run the downloaded site

Download and unzip `flow2-control-web.zip`. Serve the directory containing `index.html` on an HTTPS site, or run it locally. With Python 3 installed, run the command below from the extracted directory and open `http://127.0.0.1:8000/`. On macOS the Python command is usually `python3`. [Download ZIP](https://github.com/hyouo/flow2-control/releases/latest/download/flow2-control-web.zip) · [Release notes](https://github.com/hyouo/flow2-control/releases)

```sh
python -m http.server 8000 --bind 127.0.0.1
```

After the first complete load, the site can reopen offline in the same browser.

## Run from source

Use Node.js 20 or later.

```sh
git clone https://github.com/hyouo/flow2-control.git
cd flow2-control
npm start
```

Open `http://127.0.0.1:8842/`. On Windows you can also double-click `启动 FLOW2.vbs` in the repository. Run `npm test` for the unit tests, or `npm run build` to produce the static site in `dist/`.

The browser suite uses an installed copy of Chrome and a simulated keyboard.

```sh
npm ci
npm run test:browser
```

For changes to device reads and writes, start with the VIA transport and its protocol tests. [Device notes](../PARAMETERS.md) · [VIA transport](../public/via.js) · [Protocol tests](../test/protocol.test.mjs) · [CI](https://github.com/hyouo/flow2-control/actions/workflows/test.yml)

The diagram uses Lofree’s case dimensions and the key positions and widths from `Flow2_84_OE927_ANSI-US_VIA.json`. The project code uses the MIT License. The bundled Inter font uses the SIL Open Font License. [Product specifications](https://www.lofree.co/products/flow-2-84-low-profile-mechanical-keyboard) · [Layout file](../flow2-84.official.json) · [Lofree Download Center](https://www.lofree.co/pages/download-center) · [MIT](../LICENSE) · [Font license](../public/fonts/OFL.txt)
