---
title: Steam Deck
summary: Install the Open Game Maker shortcut and set up its controls.
section: Start here
order: 4
---

## Install

In Desktop Mode, open a published game in the browser. In the game menu, choose **More → Download → Steam Deck**.
Open the installer and choose **Trust and Execute** if asked. In Gaming Mode, find **Open Game Maker** under
**Non-Steam**. The Chrome shortcut needs internet access.

## Controls

Open the shortcut's controller settings and choose **Community Layouts → Open Game Maker → Apply Layout**. Keep the installed shortcut name.

Move the pointer with the right trackpad. In chat, point at **Dictate**, hold **L4**, and release to stop. **R4** opens the game menu.

If unavailable, choose **Gamepad with Mouse Trackpad** under **Templates**. Enable back grips. Assign **L4** to
**Mouse → Left Mouse Click** and **R4** to **Gamepad → Menu (Start)** as **Regular Press**. Save the layout.

## Remove

In Konsole, run `bash "${XDG_DATA_HOME:-$HOME/.local/share}/ogm/deck/uninstall.sh"`. This removes the shortcut and restores the controller override. Chrome remains available.
