<h1 align="center">FLOW2 Control</h1>

<p align="center">
  Make changes in your browser. Save them to your keyboard.<br>
  Remap keys, record macros, and adjust the backlight on your Lofree FLOW 2 84.
</p>

<p align="center">
  <strong><a href="https://hyouo.github.io/flow2-control/">Open configurator</a></strong> &nbsp; · &nbsp;
  <a href="docs/guide.en.md">User guide</a> &nbsp; · &nbsp;
  <a href="README.md" lang="zh-CN">中文</a>
</p>

<a href="https://hyouo.github.io/flow2-control/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/flow2-dark-en.png">
    <img src="docs/images/flow2-light-en.png" alt="Open FLOW2 Control. The keymap shows all 84 keys and a blue light indicating a USB connection." width="1160">
  </picture>
</a>

<p align="center">
  <a href="docs/images/flow2-light-en.png">Silver</a> &nbsp; · &nbsp;
  <a href="docs/images/flow2-dark-en.png">Graphite</a>
</p>

<a name="configure-a-key"></a>

## Connect your keyboard

Set the switch on the bottom of the keyboard to the middle position. Connect it to your computer with a USB data cable, then open the [configurator](https://hyouo.github.io/flow2-control/) in Chrome or Edge.

Click **Connect keyboard** and choose `Flow2@Lofree`. The dot next to the model name and the light at the top right of the keyboard diagram turn blue.

**No keyboard handy?** Click any key in the diagram to try the demo. Your changes are cleared when you leave.

## Turn Ins into Home

After this change, pressing <kbd>Ins</kbd> in Windows Notepad moves the cursor to the start of the line.

Press <kbd>Fn</kbd> + <kbd>N</kbd> to switch the keyboard to Windows mode. In the configurator, select **Windows** and **Base**.

1. Click **Ins**, just to the left of **Del** in the diagram.
2. Choose **Home** from the **Keys** list below.
3. Click **Save to keyboard**.

![Arrows point to Ins on the keyboard, Home in the Keys list, and Save to keyboard in the lower right.](docs/images/remap-en.png)

Click **Test this key** and press <kbd>Ins</kbd> on your keyboard. **Received Home · Matches** confirms the change. Your new key assignment works over Bluetooth or 2.4 GHz when you unplug the cable.

## More ways to use your keyboard

<details>
<summary><strong>Copy with one key</strong></summary>

Click a key in the diagram, choose **Copy**, then click **Save to keyboard**.

To replay a series of keystrokes with one key, record a macro. This example shows how to record <kbd>Ctrl</kbd> + <kbd>C</kbd> on Windows.

![Select M1 in the macro editor, click Record, and choose Assign to key when the recording is complete.](docs/images/macro-en.png)

[Learn how to record and assign a macro](docs/guide.en.md#copy-with-one-key)

</details>

<details>
<summary><strong>Restore the original Ins key</strong></summary>

Open **Profiles** and click **Load snapshot…** next to **Pre-write snapshot**. Check **Home → Insert** and any other changes in the preview. Click **Load draft**, then **Save to keyboard**.

![The snapshot shows Home changing back to Insert. The arrow points to Load draft.](docs/images/restore-en.png)

[Learn how to restore a key](docs/guide.en.md#restore-a-key)

</details>

<details>
<summary><strong>Adjust the backlight and use the touch strip</strong></summary>

Open **Backlight**, set the brightness, and choose **Steady** or **Breathing**. Click **Save to keyboard**.

Swipe along the right edge of the keyboard to change the volume. Hold <kbd>Fn</kbd> as you swipe to adjust display brightness.

[Explore touch strip gestures](docs/guide.en.md#backlight-and-touch-strip)

</details>

<details>
<summary><strong>Change the appearance, finish, or language</strong></summary>

Use the moon or sun at the top right to switch between light and dark mode. Choose the globe to change languages.

By default, the keyboard finish follows the interface. Choose Silver or Graphite below the diagram to keep that finish in either mode. To switch back, select **Match the interface** in **Device**.

</details>

## Frequently asked questions

**Why can I type but can’t connect to the configurator?**<br>
Changing settings requires a wired connection. Check that the switch is in the middle position and the USB cable carries data. Click **Connect keyboard** again. [Troubleshoot connection and saving issues](docs/guide.en.md#troubleshooting)

**How do I remap keys on a Mac?**<br>
Press <kbd>Fn</kbd> + <kbd>M</kbd> to switch to Mac mode. Select **macOS** and **Base** in the configurator. Saving and restoring on a physical keyboard haven’t been verified on Mac.

**What carries over to another computer?**<br>
The keyboard stores your current key assignments, macros, and backlight settings. Your browser keeps named profiles, macro names, drafts, and appearance preferences. [Back up and transfer settings](docs/guide.en.md#keep-a-profile-or-move-it-to-another-computer)

## Downloads and support

FLOW2 Control is an independent, open-source configurator for the Lofree FLOW 2 84 with the standard US ANSI layout (OE927). It connects to the keyboard through WebHID.

On Windows, remapping and restoring have been verified on a physical keyboard in Chrome. In Edge, only reading settings has been tested, using a read-only adapter. [Hardware test results](HARDWARE-TEST.md)

[Windows launcher](docs/guide.en.md#use-the-windows-launcher) · [Download web ZIP](https://github.com/hyouo/flow2-control/releases/latest/download/flow2-control-web.zip) · [Run locally](docs/guide.en.md#run-the-downloaded-site) · [Run from source](docs/guide.en.md#run-from-source)

To include your version number automatically, open **Device** and choose **Report an issue or test result**.

[Device specifications](PARAMETERS.md) · [Report an issue](https://github.com/hyouo/flow2-control/issues/new?template=device-report.yml) · [Contact the developer](mailto:hy200304@gmail.com) · [MIT license](LICENSE)
