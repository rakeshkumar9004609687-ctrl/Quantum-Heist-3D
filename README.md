<div align="center">

<img src="https://img.shields.io/badge/QUANTUM%20HEIST%203D-TIME--LOOP%20STEALTH%20CO--OP-22d3ee?style=for-the-badge&labelColor=040812" alt="Quantum Heist 3D" />

# QUANTUM HEIST 3D

**Plan the museum robbery alongside your past timelines, outsmart sweeping security grids, and extract the Quantum Diamond.**

<p>
  <a href="https://rakeshkumar9004609687-ctrl.github.io/Quantum-Heist-3D/">
    <img src="https://img.shields.io/badge/▶%20PLAY%20LIVE-GITHUB%20PAGES-10b981?style=for-the-badge&logo=githubpages&logoColor=white" alt="Play Live on GitHub Pages" />
  </a>
  <img src="https://img.shields.io/badge/YouTube%20Playables-SDK%20v1-ff0033?style=for-the-badge&logo=youtube&logoColor=white" alt="YouTube Playables SDK v1" />
  <img src="https://img.shields.io/badge/Three.js-0.186.1-0ea5e9?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js 0.186.1" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
</p>

**[Play Live Demo](https://rakeshkumar9004609687-ctrl.github.io/Quantum-Heist-3D/)** &bull; **[Features](#-core-features)** &bull; **[Controls](#-controls)** &bull; **[YouTube Playables SDK](#-youtube-playables-sdk-v1-integration)** &bull; **[Local Development](#-local-development)**

</div>

---

## Overview

**Quantum Heist 3D** is a self-contained 3D time-loop stealth puzzle game built with **Three.js** and **TypeScript**. Every 20-second loop records your exact movements, stealth stance, and gadget deployments into a **Quantum Ghost**. On the next loop, your past selves replay in perfect synchronization—holding dual pressure plates, distracting guards, hacking cameras, and clearing paths so your current timeline can grab the diamond and reach extraction.

---

## Core Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>56-Floor Campaign &amp; 6 Sectors</h3>
      <ul>
        <li><strong>Sector 01</strong> — Atrium Wing (<code>01–10</code>)</li>
        <li><strong>Sector 02</strong> — Optic Gallery (<code>11–20</code>)</li>
        <li><strong>Sector 03</strong> — Chrono Nexus (<code>21–30</code>)</li>
        <li><strong>Sector 04</strong> — Obsidian Labyrinth (<code>31–40</code>)</li>
        <li><strong>Sector 05</strong> — Phantom Citadel (<code>41–50</code>)</li>
        <li><strong>Sector 06</strong> — Apex Sanctum (<code>51–56</code>) + <em>Laser Vault</em> variants (Standard / Elite / Hardcore)</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Game Modes &amp; Creation Tools</h3>
      <ul>
        <li><strong>Vault Heist (Endless)</strong> — Escalating procedural laser vaults</li>
        <li><strong>Endless Heist</strong> — Seeded procedural stealth floors</li>
        <li><strong>Master Heist</strong> — Challenge modifiers (Zero Gadgets, 10s Tight Loop, 2&times; Guard Speed) &amp; leaderboard</li>
        <li><strong>Async Co-Op Ghosts</strong> — Record allies &amp; share/import Ghost Codes</li>
        <li><strong>Ghost Playback Editor</strong> — Scrub timelines, nudge 3D waypoints, and shift actions</li>
        <li><strong>Floor Architect &amp; Community Hub</strong> — Build, publish, rate, and play custom museum floors</li>
      </ul>
    </td>
  </tr>
</table>

### Tactical Gadgets &amp; Gear

| Key | Gadget / Ability | Role |
| :---: | :--- | :--- |
| **`1`** | **EMP Sticky Mine** | Disables nearby cameras &amp; lasers and stuns guards for 5.5s |
| **`2`** | **Decoy Smoke Bomb** | Deploys a volumetric neon smoke cloud blocking line-of-sight |
| **`3`** | **Glass-Cutter Laser** | Slices through laser emitters or locked security doors |
| **`4`** | **Camera Hacker Tool** | Loops &amp; freezes nearby swiveling security cameras |
| **`5`** | **Quantum Clone Decoy** | Emits a clone decoy pulse (unlockable clone gadget) |
| **`6`** | **Neon Clone Tripwire** | Deploys a clone tripwire trap (unlockable clone gadget) |
| **`Q` / `F`** | **Hologram Decoy** | Projects a holographic lure that draws guards &amp; triggers plates |
| **`E`** | **Decoy Ping** | Emits an acoustic sonar ping to distract nearby patrols |

### 3D Rendering &amp; Adaptive Audio

- **HDR Post-Processing Pipeline**: 4&times; MSAA `HalfFloatType` render targets, ACES Filmic tone mapping, selective `UnrealBloomPass`, custom `QuantumRewindShader` glitch transitions, and `UltraClarityShader` CAS sharpening (`8K ULTRA` / `HIGH` presets).
- **Dynamic Stealth Audio Engine**: Combines `Howler.js` playback with synthesized Web Audio API acoustic echo/reverb buses, proximity heartbeat cues, adaptive Phrygian stealth synth grooves, and escalating alert sirens.

---

## Controls

| Input | Action |
| :--- | :--- |
| **`W A S D`** / **Arrow Keys** / **Touch Drag** | Move agent (virtual thumbstick on touch/pointer drag) |
| **`Shift`** / **SNEAK Button** | Sneak (silent footsteps &amp; reduced detection) |
| **`1` – `6`**, **`Q` / `F`**, **`E`** | Deploy gadgets, Hologram Decoy, and Decoy Ping |
| **`R`** / **`Space`** | Commit current timeline and start Next Loop |
| **`Z`** | Undo last recorded Ghost |
| **`C`** | Open Co-Op Ghosts Heist Planning Lobby |
| **`G`** | Open Ghost Playback Editor |

---

## YouTube Playables SDK v1 Integration

The project is certified-ready for **YouTube Playables** with strict Content Security Policy compliance (`dist/bundle.js` bundles `three@0.186.1` and `howler` locally with zero external CDN requests):

- **Script Bootstrap**: Loads `https://www.youtube.com/game_api/v1` before any game bundle in [`index.html`](index.html).
- **Lifecycle**: Calls `ytgame.game.firstFrameReady()` on initial render followed by `ytgame.game.gameReady()` once assets and cloud state are ready.
- **Audio Sync**: Initializes from `ytgame.system.isAudioEnabled()` and reacts immediately to `ytgame.system.onAudioEnabledChange(...)` across both Howler and Web Audio contexts.
- **Pause / Resume**: Handles `ytgame.system.onPause(...)` and `ytgame.system.onResume(...)`, pausing simulation, clearing active inputs, suspending audio, and flushing saves before eviction.
- **Cloud Save**: Uses `ytgame.game.loadData()` and `ytgame.game.saveData()` when `ytgame.IN_PLAYABLES_ENV` is `true` (with automatic `localStorage` fallback when played standalone or on GitHub Pages).
- **Engagement, Health &amp; Ads**: Integrates `ytgame.system.getLanguage()`, `ytgame.engagement.sendScore()`, `ytgame.health.logError()` / `logWarning()`, `ytgame.ads.requestInterstitialAd()`, and `ytgame.ads.requestRewardedAd()`.

---

## Project Structure

```text
Quantum-Heist-3D/
├── index.html               # Root entry point (YouTube Playables SDK v1 + HUD/overlays)
├── dist/
│   └── bundle.js            # Minified self-contained ESM bundle (Three.js + Howler + game)
├── src/
│   ├── main.ts              # Bootstrap entry
│   ├── game.ts              # Core 3D engine, simulation, timelines, AI & VFX
│   ├── ytPlayables.ts       # YouTube Playables SDK wrapper (cloud save, ads, lifecycle)
│   ├── ytgame.d.ts          # TypeScript definitions for ytgame SDK
│   ├── audio.ts             # Howler + Web Audio adaptive stealth sound engine
│   ├── ui.ts                # HUD, modals, campaign selector & victory overlays
│   ├── levelGenerator.ts    # 56-floor campaign sectors, Endless & Vault Heist generators
│   ├── levels.ts            # Handcrafted & generated floor definitions
│   ├── levelEditor.ts       # Floor Architect 3D level editor
│   ├── communityHub.ts      # Community floors, ratings & code import/export
│   ├── coopGhosts.ts        # Async Co-Op Ghost encoding/decoding & presets
│   ├── gadgets.ts           # Gadgets, clone gadgets & hacker upgrades
│   ├── cosmetics.ts         # Unlockable outfits & quantum trails
│   ├── masterLeaderboard.ts # Master Heist scoring & leaderboard
│   ├── platform.ts          # Cloud / local save serialization & sanitization
│   ├── customLevels.ts      # Custom floor persistence
│   ├── rig.ts               # GLTF character loading & procedural animations
│   ├── shaders.ts           # Custom GLSL rewind, clarity, holo & museum IBL shaders
│   └── types.ts             # Shared TypeScript interfaces
├── assets/
│   ├── audio/               # BGM (.mp3) and SFX (.wav)
│   ├── fonts/               # ChakraPetch & SpaceMono (.ttf)
│   ├── models/              # Character, guard, pillar & diamond GLBs
│   └── textures/            # PBR albedo, normal & roughness maps
├── LICENSES.txt             # Third-party open-source notices
├── package.json
└── tsconfig.json
```

---

## Local Development

```bash
# Install dependencies
npm install

# Type-check TypeScript
npx tsc --noEmit

# Build self-contained bundle
npx esbuild src/main.ts --bundle --minify --format=esm --outfile=dist/bundle.js

# Serve locally (example)
npx serve .
```

---

<div align="center">
  <sub>Built with Three.js, Howler.js, TypeScript &amp; YouTube Playables SDK v1</sub>
</div>
