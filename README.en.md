# FLOW2 Control

Remap keys, record shortcuts and adjust the backlight on the **Lofree FLOW 2 84** in your browser. It supports the **standard US ANSI model (OE927)**. Your saved key assignments work over Bluetooth and 2.4 GHz when you unplug the cable.

**[Open the configurator in desktop Chrome or Edge](https://hyouo.github.io/flow2-control/)** · [User guide](docs/guide.en.md) · [中文](README.md)

<a href="https://hyouo.github.io/flow2-control/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/flow2-dark-en.png">
    <img src="docs/images/flow2-light-en.png" alt="The FLOW2 Control keymap with a connected FLOW 2 84. The blue indicator is at the top right of the keyboard." width="1160">
  </picture>
</a>

[Silver](docs/images/flow2-light-en.png) · [Graphite](docs/images/flow2-dark-en.png)

## Configure a key

With the keyboard disconnected, click any key in the diagram to try remapping, recording macros and adjusting the backlight. The demo uses sample data and clears your edits when you exit. Use the moon icon at the top right to switch to dark mode and the globe to change languages.

The keyboard finish follows light and dark mode by default. Choose **Silver** or **Graphite** below the keyboard. To switch back to automatic changes, open **Device** and select **Match the interface**. This preference stays in your browser.

Set the switch on the bottom of the keyboard to the middle position. Connect the keyboard with a USB data cable, open the configurator, click **Connect keyboard** and choose **Flow2@Lofree**. The dot beside the model name and the light at the top right of the keyboard diagram turn blue when connected.

Try turning **Ins** into **Home**. Pressing **Ins** will then take you to the start of a line in Windows Notepad.

1. **Pick the key.** Press **Fn+N** on the keyboard to select Windows mode. Choose **Windows → Base** in the app, then click **Ins**, just left of **Del** on the diagram.
2. **Choose what it does.** Click **Home** in the **Keys** list below the diagram.
3. **Click Save to keyboard.** Click **Test this key** and press **Ins** on the keyboard. Look for **Received Home · Matches**.

![Three arrows point to Ins on the diagram, Home in the list and the Save to keyboard button.](docs/images/remap-en.png)

[Record a one-key copy shortcut](docs/guide.en.md#copy-with-one-key) · [Restore the original key](docs/guide.en.md#restore-a-key) · [Backlight and touch strip](docs/guide.en.md#backlight-and-touch-strip)

## Troubleshooting

**The keyboard types, but the USB picker is empty.** Typing works over Bluetooth and 2.4 GHz. To change a setting, switch to wired mode, connect a USB cable that carries data and click **Connect keyboard** again. [More help with connections, remaps and backups](docs/guide.en.md#troubleshooting)

**Remapping on a Mac.** Press **Fn+M** on the keyboard and choose **macOS → Base** in the app. Remapping and restoring have been tested on a physical keyboard in Chrome on Windows. Edge on Windows read the keyboard through a read-only HID adapter. Hardware writes and restores on Mac and in Edge on Windows still need testing. [Hardware test results](HARDWARE-TEST.md)

## About

FLOW2 Control is an independent open-source configurator. Your desktop browser talks directly to the keyboard over WebHID. Key assignments, macros and lighting live on the keyboard. This browser keeps your profiles, macro names and drafts. [Device capabilities](PARAMETERS.md)

To report a problem, open **Device → Report an issue or test result** in the app. The form will include your app version. [File a report](https://github.com/hyouo/flow2-control/issues/new?template=device-report.yml)

For project inquiries, email <hy200304@gmail.com>.

[Windows launcher](docs/guide.en.md#use-the-windows-launcher) · [Download the site ZIP](https://github.com/hyouo/flow2-control/releases/latest/download/flow2-control-web.zip) · [Open the ZIP locally](docs/guide.en.md#run-the-downloaded-site) · [Run from source](docs/guide.en.md#run-from-source) · [MIT license](LICENSE)
