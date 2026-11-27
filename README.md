# DashCraft Building Tools

A lightweight Chrome Extension for the **DashCraft.io** Three.js track editor that intercepts track save requests and lets you inject custom track JSON, import pieces from existing DashCraft tracks, force public visibility, and duplicate tracks directly from an in-game glassmorphic overlay.

---

## Features

- **In-Game Overlay (`TAB`)**: Press `Tab` at any time in the editor to toggle the Track Overrider menu without interrupting keyboard controls when typing in inputs.
- **Override Pieces**: Import track pieces and environment metadata (`environmentId`, `daytimeId`, `lapsCount`, `screenshotCamera`) from any DashCraft share link or raw track JSON, replacing your current track's geometry upon saving.
- **Balance Sums (`fixData`)**: Automatically balances piece counts and coordinate/rotation sums to match the editor's baseline piece state before sending the save payload.
- **Force Public**: Sets `"isPublic": true` on the outgoing save payload to publish tracks immediately.
- **Force New Track**: Converts an existing track's `PUT` update into a `POST` creation request, saving your current work as a brand-new track copy.

---

## Installation (Developer Mode)

1. Download or clone this repository to your local machine.
2. Open Google Chrome (or any Chromium-based browser) and navigate to `chrome://extensions/`.
3. Enable **Developer mode** using the toggle in the top-right corner.
4. Click **Load unpacked** and select the folder containing `manifest.json`,`injectedscript.js` and `icon.png`. It should show "DashCraft Track Editor Tools".
5. Open or refresh [DashCraft.io](https://dashcraft.io/).

---

## Usage

1. Open the **DashCraft.io** Track Editor.
2. Press **`Tab`** to open the **Track Overrider** card in the top-left corner.
3. Paste a DashCraft track share URL or raw track JSON into the **Source Track** field. Wait for the status badge to turn green (`Ready • X pieces`).
4. Toggle your desired options:
   - **Override Pieces**: Replaces your editor track with the loaded Source Track when you save.
   - **Balance Sums**: Pads and balances piece coordinates/rotations to match the editor's current piece count.
   - **Force Public**: Forces the track's public flag on save.
   - **Force New Track**: Forces the next save to create a new track copy instead of overwriting the current track ID (automatically resets after one save).
5. Click the editor's **Save** button.

---

## Disclaimer

This tool is intended for creative experimentation and custom track building in DashCraft.io. Use responsibly and respect the work of original track creators. Copying other players' tracks is a violation of the DashCraft.io Modding Guidelines and can result in an account ban. 
