# ChessNova 3D

An open-source, cross-platform 3D chess platform built with **React 19**, **TypeScript**, **Three.js**, **Web Workers**, **Firebase**, and a native **Android Kotlin WebView (`WebViewAssetLoader`)** shell — engineered with clean monetization, entitlement gating, and ad-campaign hooks so it ships free today and scales seamlessly to commercial Pro/Enterprise deployments.

## Core Capabilities

- **Photorealistic 3D & 2D Boards**: Procedural Staunton piece geometry ([src/chess3d/pieceGeometry.ts](src/chess3d/pieceGeometry.ts)), PBR walnut/marble/obsidian/crystal themes ([src/chess3d/textures.ts](src/chess3d/textures.ts)), 5 camera presets, and seamless 3D/2D switching.
- **Fast Dual-Worker Offline Chess Engine**:
  - Dedicated gameplay & analysis Web Workers ([src/engine/engineClient.ts](src/engine/engineClient.ts), [src/engine/searchEngine.ts](src/engine/searchEngine.ts)) so bot decisions never queue behind background analysis.
  - Three calibrated fast tiers: **Basic** (75 ms budget), **Intermediate** (160 ms budget), and **Advanced** (320 ms budget), plus **Bot vs Bot** spectator duels and Blitz (`3+2`) defaults.
- **Move Pacing & Timing Visual Log**:
  - Tracks per-ply thinking time across AI, Local 2P, Bot vs Bot, and Online Ranked matches ([src/utils/moveTiming.ts](src/utils/moveTiming.ts)).
  - Interactive horizontal bar timeline, White/Black average & slowest move metrics, and click-to-jump ply inspection in the Studio Inspector **Moves** tab.
- **Granular Procedural Audio Mixer**:
  - Zero-asset Web Audio synthesizer ([src/audio/soundEngine.ts](src/audio/soundEngine.ts)) with acoustic wood-clack variations, separate volume sliders, and an explicit **Mute Move Sound Effects** switch that silences board move/capture/check sounds while keeping UI clicks and game-end fanfares active.
- **Training, Daily Puzzles & Online Ranked Multiplayer**:
  - Progressive 5-level visual hints & coach Q&A ([src/engine/tacticsAnalyzer.ts](src/engine/tacticsAnalyzer.ts)), opening repertoire trainer, daily tactical leaderboard, match chat, and strict Firestore rules ([firestore.rules](firestore.rules), [security_spec.md](security_spec.md)).
- **Enterprise Licensing, Subscriptions & Ad-Campaign Readiness**:
  - Pluggable tier entitlements (`free`, `pro`, `enterprise`) in [src/platform/entitlements.ts](src/platform/entitlements.ts) with adapters for Open-Source preview, Stripe web checkout, and Google Play Billing via Android's `ChessNovaNativeBridge`.
  - Non-intrusive, consent-aware campaign slots (`lobby_banner`, `academy_footer`, `post_game_card`) in [src/platform/adCampaignService.ts](src/platform/adCampaignService.ts) with automatic suppression on Pro/Enterprise tiers and active-gameplay protection.

## Getting Started

### Web Development

```bash
npm install
npm run lint
npm test
npm run dev
```

### Production Web Build

```bash
npm run build
```

### Android APK Build & USB Install

Requires Android SDK (`ANDROID_HOME`) and Java 17+:

```bash
npm run android:build
npm run android:install
```

Generated debug APK output: `android/app/build/outputs/apk/debug/app-debug.apk`.

## Commercialization & Ad Campaign Configuration

Configure runtime monetization behavior via environment variables (see [.env.example](.env.example)):

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `VITE_APP_EDITION` | `open-source-free` | `open-source-free` or `commercial-pro` |
| `VITE_ADS_ENABLED` | `true` | Enables non-intrusive sponsor/ad slots on the Free tier |
| `VITE_AD_PROVIDER` | `house` | `house`, `adsense`, `android-native`, or `none` |
| `VITE_BILLING_PROVIDER` | `preview` | `preview`, `stripe-web`, or `google-play-billing` |
| `VITE_CHECKOUT_URL` | `""` | External checkout URL when `stripe-web` is enabled |

> **Android Google Sign-In Note**: `signInWithPopup` is blocked inside embedded Android WebViews. To enable Google Sign-In inside the Android APK, configure Google Credential Manager (`VITE_GOOGLE_WEB_CLIENT_ID`) and register your app's SHA-1 fingerprint and OAuth domains in Firebase Console. Offline modes, bots, puzzles, and repertoire drills work without authentication.

## License

Released under the [MIT License](LICENSE).
