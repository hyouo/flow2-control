<h1 align="center">FLOW2 Control</h1>

<p align="center">
  在浏览器里设置，保存在键盘里。<br>
  为洛斐 FLOW 2 84 自定义键位、录制宏、调节背光。
</p>

<p align="center">
  <strong><a href="https://hyouo.github.io/flow2-control/">打开配置器</a></strong> &nbsp; · &nbsp;
  <a href="docs/guide.md">使用指南</a> &nbsp; · &nbsp;
  <a href="README.en.md" lang="en">English</a>
</p>

<a href="https://hyouo.github.io/flow2-control/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/flow2-dark-zh.png">
    <img src="docs/images/flow2-light-zh.png" alt="打开 FLOW2 Control。键位分配界面显示完整的 84 键布局，蓝色指示灯表示键盘已连接。" width="1160">
  </picture>
</a>

<p align="center">
  <a href="docs/images/flow2-light-zh.png">雾银色</a> &nbsp; · &nbsp;
  <a href="docs/images/flow2-dark-zh.png">石墨色</a>
</p>

<a name="使用"></a>

## 连接键盘

把键盘底部的开关拨到中间，用 USB 数据线连接电脑。在电脑上用 Chrome 或 Edge 打开[配置器](https://hyouo.github.io/flow2-control/)。

点「连接键盘」，选择 `Flow2@Lofree`。连接成功后，型号旁的圆点和键盘图右上角的指示灯都会亮起蓝光。

**手边没有键盘？** 点图上的任意键帽就能试用。退出试用时，改动会自动清除。

## 把 Ins 改成 Home

改好后，在 Windows 记事本里按一下 <kbd>Ins</kbd>，光标就会回到行首。

按 <kbd>Fn</kbd> + <kbd>N</kbd> 切到 Windows 模式，在配置器里选「Windows」和「基础」。

1. 点键盘图上 **Del** 左边的 **Ins**。
2. 在下方的「按键」列表中选 **Home**。
3. 点「保存到键盘」。

![改键的三个步骤。箭头依次指向键盘图上的 Ins、按键列表中的 Home 和右下角的「保存到键盘」。](docs/images/remap-zh.png)

点「测试此键」，再按键盘上的 <kbd>Ins</kbd>。看到「收到 Home · 与预期一致」，就改好了。拔下数据线，换回蓝牙或 2.4G，新键位依然有效。

## 更多用法

<details>
<summary><strong>用一个键复制</strong></summary>

在键盘图上点一个键，选「复制」，再点「保存到键盘」。

要让一个键完成一连串操作，可以录制宏。下图以 Windows 的 <kbd>Ctrl</kbd> + <kbd>C</kbd> 为例。

![在宏编辑器中选 M1，点「录制」，录好后点「分配按键」。](docs/images/macro-zh.png)

[查看录制和分配步骤](docs/guide.md#一键复制)

</details>

<details>
<summary><strong>把 Ins 恢复原样</strong></summary>

打开「方案」，在「写入前的快照」一栏点「载入快照…」。核对预览中的 **Home → Insert** 和其他改动，点「载入草稿」，再点「保存到键盘」。

![快照预览显示 Home 将改回 Insert，箭头指向「载入草稿」。](docs/images/restore-zh.png)

[查看恢复步骤](docs/guide.md#恢复改键)

</details>

<details>
<summary><strong>调节背光和使用触控条</strong></summary>

在「背光」里调好亮度，选择「常亮」或「呼吸」，再点「保存到键盘」。

沿键盘右侧的触控条滑动，可以调节音量。按住 <kbd>Fn</kbd> 再滑动，可以调节屏幕亮度。

[查看触控条手势](docs/guide.md#背光和触控条)

</details>

<details>
<summary><strong>切换外观、配色和语言</strong></summary>

点右上角的月亮或太阳图标切换深浅外观，点地球图标切换语言。

键盘配色默认跟随界面外观。点键盘图下方的色样，可以单独选用雾银色或石墨色。要恢复自动切换，在「设备」里打开「跟随界面外观」。

</details>

## 常见问题

**键盘能打字，为什么连不上配置器？**<br>
配置时需要有线连接。确认底部开关在中间，USB 线能传输数据，再点「连接键盘」。[排查连接和保存问题](docs/guide.md#使用中遇到问题)

**在 Mac 上怎么改键？**<br>
按 <kbd>Fn</kbd> + <kbd>M</kbd> 切到 Mac 模式，在配置器里选「macOS」和「基础」。Mac 上的实机写入和恢复尚未验证。

**换电脑后，哪些设置会保留？**<br>
当前的键位、宏和背光保存在键盘里。命名方案、宏名称、草稿和外观偏好留在当前浏览器中。[备份与迁移](docs/guide.md#保存方案和换电脑)

## 下载与支持

FLOW2 Control 是独立开发的开源配置器，通过 WebHID 连接美式布局的洛斐 FLOW 2 84（ANSI，型号 OE927）。

在 Windows 上，Chrome 已用实机验证改键和恢复。Edge 仅通过只读适配器验证了读取，实机写入和恢复尚未验证。[查看实测记录](HARDWARE-TEST.md)

[Windows 本地版](docs/guide.md#使用-windows-本地版) · [下载网页版 ZIP](https://github.com/hyouo/flow2-control/releases/latest/download/flow2-control-web.zip) · [本机运行网页版](docs/guide.md#使用下载的网页版) · [从源码运行](docs/guide.md#从源码运行)

从「设备」页点「反馈问题或实测」，表单会自动填入版本号。

[设备参数](PARAMETERS.md) · [反馈问题](https://github.com/hyouo/flow2-control/issues/new?template=device-report.yml) · [联系开发者](mailto:hy200304@gmail.com) · [MIT 许可](LICENSE)
