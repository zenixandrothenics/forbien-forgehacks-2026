# ForBien

> Offline Bluetooth Low Energy (BLE) mesh emergency communication — exchange encrypted SOS and emergency messages when internet and cellular infrastructure are unavailable.

**Website:** [https://forbien.site](https://forbien.site)  
**Repository:** [https://github.com/zenixandrothenics/forbien-forgehacks-2026](https://github.com/zenixandrothenics/forbien-forgehacks-2026)  
**Latest Android Build:** `v1.0.1` (`versionCode 2`, `arm64-v8a`, `150.7 MB`)

---

## Table of Contents

1. [ForBien Overview](#1-forbien-overview)
2. [Problem Statement](#2-problem-statement)
3. [Project Goals](#3-project-goals)
4. [Main Features](#4-main-features)
5. [BLE Mesh Communication](#5-ble-mesh-communication)
6. [Encryption and Message-Handling Architecture](#6-encryption-and-message-handling-architecture)
7. [ForBien AI](#7-forbien-ai)
8. [AI Model Installation and Configuration](#8-ai-model-installation-and-configuration)
9. [Technology Stack](#9-technology-stack)
10. [Project Directory Structure](#10-project-directory-structure)
11. [Development Prerequisites](#11-development-prerequisites)
12. [Local Development Setup](#12-local-development-setup)
13. [Android APK Build Instructions](#13-android-apk-build-instructions)
14. [APK Installation Guide](#14-apk-installation-guide)
15. [First-Time Application Setup](#15-first-time-application-setup)
16. [Bluetooth and Location Permissions](#16-bluetooth-and-location-permissions)
17. [Emergency Message Usage Guide](#17-emergency-message-usage-guide)
18. [Emergency HQ Usage Guide](#18-emergency-hq-usage-guide)
19. [AI Model Download / Import Instructions](#19-ai-model-download--import-instructions)
20. [Offline Functionality Limitations](#20-offline-functionality-limitations)
21. [Troubleshooting](#21-troubleshooting)
22. [Known Limitations](#22-known-limitations)
23. [Privacy and Security Considerations](#23-privacy-and-security-considerations)
24. [Screenshots](#24-screenshots)
25. [Links](#25-links)
26. [Copyright and Attribution](#26-copyright-and-attribution)

---

## 1. ForBien Overview

ForBien is an emergency-communication Android application developed for **Forge Hacks 2026**. It enables nearby compatible Android devices to exchange encrypted SOS alerts and emergency text messages over **Bluetooth Low Energy (BLE) multi-hop mesh networking** without requiring internet access, cellular signal, or cloud servers for device-to-device messaging.

The repository includes:
- **ForBien Android App** (Expo / React Native + custom native Android BLE GATT server module + `llama.rn`).
- **ForBien HQ Web Dashboard** (`forbien-hq-web/`, Vite + React + Tailwind CSS + Leaflet + Supabase client).
- **ForBien Public Website** (`index.html`, `styles.css`, `forbien-web/`), deployed to GitHub Pages at [https://forbien.site](https://forbien.site).

> **Important Disclaimer:** ForBien is a **supplementary** emergency-communication tool. It does **not** replace official emergency services (such as `112`, `911`, or `999`) and does not guarantee message delivery. Always use official emergency channels whenever reachable.

---

## 2. Problem Statement

During natural disasters, power outages, severe weather, or remote-area emergencies, cellular networks and internet infrastructure often become degraded or unavailable at the exact moment people need to request help. Even when multiple people are within physical Bluetooth range of one another, ordinary messaging apps cannot route messages without a working server or network connection.

---

## 3. Project Goals

- Enable device-to-device emergency messaging over BLE when internet/cellular networks are down.
- Support multi-hop relaying with bounded hop count (`maxHops = 5`) and duplicate-message protection.
- Protect emergency payloads in transit with authenticated encryption (`AES-256-GCM`).
- Persist queued messages locally (`AsyncStorage`) so they can be forwarded when a peer appears.
- Provide optional GPS coordinate attachment and multi-gateway handoff (BLE, SMS, dialer).
- Offer human-in-the-loop emergency triage assistance through ForBien AI with a safe offline rule-based fallback.
- Provide an HQ review interface both on-device (`EmergencyHQ`) and via web (`forbien-hq-web`).

---

## 4. Main Features

| Feature | Implementation Status | Source Reference |
|---|---|---|
| Offline emergency SOS messaging | Implemented | `src/screens/EmergencyMessageScreen.js`, `src/screens/HomeScreen.js` |
| BLE mesh discovery & communication | Implemented (Central + Peripheral) | `src/api/meshLogic.js`, `src/api/blePeripheralNative.js`, `BleGattServerModule.java` |
| Multi-hop relay with TTL (`maxHops = 5`) | Implemented | `src/api/meshLogic.js` |
| MTU packet fragmentation & reassembly | Implemented | `src/api/meshLogic.js`, `src/lib/crypto.js` |
| Store-and-forward persistent queue | Implemented | `src/api/meshLogic.js` (`AsyncStorage`) |
| Duplicate-message deduplication cache | Implemented | `src/api/meshLogic.js` |
| Authenticated encryption (`AES-256-GCM`) | Implemented | `src/lib/crypto.js` |
| HQ authentication handshake (`Ed25519`) | Implemented | `src/lib/crypto.js`, `src/lib/hqKeyManager.js` |
| GPS latitude/longitude attachment | Implemented (when available) | `expo-location` in `src/api/meshLogic.js` |
| Multi-gateway options (BLE / SMS / Call dialer) | Implemented | `src/lib/emergencyGatewayManager.js` |
| ForBien AI local triage (rule fallback + optional `llama.rn`) | Implemented | `src/lib/forbienAI.js`, `src/screens/ForBienAIScreen.js` |
| On-device Emergency HQ review screen | Implemented | `src/screens/EmergencyHQ.js`, `src/lib/hqTriageStore.js` |
| HQ Web Dashboard (Supabase + Leaflet map) | Implemented (requires Supabase config) | `forbien-hq-web/` |

---

## 5. BLE Mesh Communication

ForBien uses a dual-role BLE design on Android:

- **BLE Central (`react-native-ble-plx`)**: Scans for nearby devices advertising the ForBien mesh service UUID, connects over GATT, and writes/reads encrypted message packets.
- **BLE Peripheral (`BleGattServerModule.java`)**: Exposes a native Android GATT server and advertises the ForBien service so other phones can discover and connect to the device.

### Protocol Identifiers

| Identifier | Value |
|---|---|
| BLE Mesh Service UUID | `6E400001-B5A3-F393-E0A9-E50E24DCCA9E` |
| BLE Mesh Characteristic UUID | `6E400002-B5A3-F393-E0A9-E50E24DCCA9E` |
| Default Authorized HQ Node ID | `FORBIEN-HQ-01` |

### General Message Flow

```mermaid
flowchart LR
    A[User] --> B[Emergency Message<br/>AES-256-GCM + GPS]
    B --> C[Store Locally<br/>AsyncStorage Queue]
    C --> D[Nearby Compatible<br/>ForBien Devices]
    D --> E[Multi-Hop BLE Relay<br/>MTU Chunks · maxHops=5]
    E --> F[Intended Recipient / HQ<br/>Human Review]
```

> Actual connectivity and relay range depend on device compatibility, Bluetooth permissions, physical proximity, obstacles, battery optimization settings, and Android OS constraints.

---

## 6. Encryption and Message-Handling Architecture

Implemented in `src/lib/crypto.js` and `src/api/meshLogic.js`:

- **Payload Encryption:** `AES-256-GCM` with per-packet random 12-byte IVs and authenticated associated data (AAD) covering immutable routing metadata (`id`, `sourceNodeId`, `destinationNodeId`, `type`, `ts`).
- **Pure-JS Fallback:** Includes a pure-JS SHA-256 and AES-256-GCM implementation so encryption works consistently across Hermes/React Native and Node test environments where Web Crypto (`crypto.subtle`) may not be present.
- **Legacy Packet Rejection:** Unauthenticated legacy XOR packets are explicitly detected and dropped (`handleLegacyXORPacket()`).
- **Fragmentation & Reassembly:** Payloads exceeding the BLE characteristic size budget (`MAX_BLE_CHARACTERISTIC_BYTES = 244`) are split into indexed chunks and reassembled on receipt.
- **Compression:** Dictionary-based SOS compression (`src/lib/compression.js`) reduces payload overhead where applicable.
- **HQ Node Authentication:** Authorized HQ nodes prove identity with an `Ed25519` handshake (`@noble/ed25519` + `@noble/hashes`) against the embedded public key `AUTHORIZED_HQ_PUBLIC_KEY`. Private keys are not stored in the APK.

---

## 7. ForBien AI

ForBien AI (`src/lib/forbienAI.js`, `src/screens/ForBienAIScreen.js`) assists human operators with emergency message triage. It operates in two distinct modes:

### A. Deterministic Rule-Based Fallback (Active by Default)
- Works immediately after installation with **no model download**.
- Uses multilingual pattern matching (`MULTILINGUAL_CATEGORY_RULES`) and language heuristics (`EN`, `ES`, `HI`, `FR`, `ZH`, `AR`, and Hindi-Latin).
- Classifies messages into 8 defined categories: `MEDICAL`, `FIRE`, `RESCUE_TRAPPED`, `NATURAL_DISASTER`, `SECURITY_THREAT`, `INFRASTRUCTURE_HAZARD`, `MISSING_PERSON`, and `GENERAL_SOS`.
- Suggests urgency levels: `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`.
- Explicitly separates confirmed details from missing information (e.g., missing GPS or unknown casualty count).

### B. Optional On-Device LLM (`llama.rn` / GGUF)
- The APK includes prebuilt ARM64 native libraries for `llama.rn ^0.13.0` (`librnllama*.so` and `librnllama_jni*.so`).
- **No `.gguf` model is bundled in the APK.**
- When an operator downloads or imports a compatible `.gguf` model, ForBien attempts local on-device inference via `llama.rn` for structured extraction, summarization, classification, and multilingual analysis.
- If no model is loaded or the runtime is unavailable, ForBien falls back automatically to the rule-based engine.

> **Human-in-the-Loop Safety Invariant:** Every AI output is marked as an **unverified suggestion for human operators**, never an independent emergency decision. Original messages and metadata are preserved verbatim, and AI never discards or dismisses an emergency report. Actual on-device LLM inference depends on device RAM/hardware and requires physical-device testing.

---

## 8. AI Model Installation and Configuration

`RECOMMENDED_MODELS` in `src/lib/forbienAI.js` lists three optional models (none is pre-selected or bundled):

| Model ID | Name | Filename | Approx. Size | Languages |
|---|---|---|---|---|
| `qwen2.5-0.5b-q4` | Qwen2.5-0.5B-Instruct (Q4_K_M) | `qwen2.5-0.5b-instruct-q4_k_m.gguf` | ~491 MB | Multilingual (29+ languages) |
| `smollm2-360m-q4` | SmolLM2-360M-Instruct (Q4_K_M) | `SmolLM2-360M-Instruct-Q4_K_M.gguf` | ~258 MB | Primarily English |
| `smollm2-135m-q4` | SmolLM2-135M-Instruct (Q4_K_M) | `SmolLM2-135M-Instruct-Q4_K_M.gguf` | ~105 MB | Primarily English |

Model files are stored inside the app's document directory (`models/`). See [Section 19](#19-ai-model-download--import-instructions) for usage steps.

---

## 9. Technology Stack

### Mobile Application (Android)
- **Framework:** React Native `0.81.5`, React `19.1.0`, Expo SDK `~54.0.35`
- **Navigation:** `@react-navigation/native`, `@react-navigation/native-stack`, `@react-navigation/bottom-tabs`
- **BLE Transport:** `react-native-ble-plx ^3.2.0` + native Java `BleGattServerModule.java`
- **Storage:** `@react-native-async-storage/async-storage`
- **Location & Device APIs:** `expo-location`, `expo-network`, `expo-file-system`, `expo-document-picker`, `expo-image-picker`, `expo-av`
- **Cryptography:** `@noble/ed25519`, `@noble/hashes`, pure-JS `AES-256-GCM` & `SHA-256` fallback
- **Local AI:** `llama.rn ^0.13.0` (prebuilt `arm64-v8a` native libraries)

### HQ Web Dashboard (`forbien-hq-web/`)
- **Frontend:** Vite `5`, React `18`, React Router `6`, Tailwind CSS `3`
- **Backend Client:** `@supabase/supabase-js` (SQL schema in `database/hq_command_system_schema.sql`)
- **Maps:** Leaflet & `react-leaflet`

### Public Website
- Static HTML/CSS (`index.html`, `styles.css`, mirrored in `forbien-web/`), deployed via GitHub Actions (`.github/workflows/deploy.yml`) to GitHub Pages with custom domain `forbien.site`.

---

## 10. Project Directory Structure

```text
ForBien-ForgeHacks/
├── App.js                          # Expo app entry point
├── app.json                        # Expo app metadata & Android permissions
├── package.json                    # Mobile app dependencies & test scripts
├── index.html                      # Public website (GitHub Pages root)
├── styles.css                      # Public website stylesheet
├── 404.html                        # GitHub Pages redirect
├── CNAME                           # Custom domain configuration (forbien.site)
├── .github/workflows/deploy.yml    # GitHub Pages deployment workflow
├── android/                        # Native Android project (Gradle, Java/Kotlin)
│   └── app/src/main/java/com/buzzlemax/forbien/
│       ├── BleGattServerModule.java
│       ├── BleGattServerPackage.java
│       ├── MainActivity.kt
│       └── MainApplication.kt
├── assets/                         # App icons and splash screen
├── database/                       # Supabase SQL schema for HQ system
│   └── hq_command_system_schema.sql
├── forbien-hq-web/                 # Companion HQ web dashboard (Vite + React)
├── forbien-web/                    # Local dev mirror of public website
└── src/
    ├── api/
    │   ├── blePeripheralNative.js  # JS bridge to BleGattServerModule
    │   └── meshLogic.js            # Core BLE mesh engine, routing & queue
    ├── components/                 # Reusable UI components
    ├── context/AppContext.js       # Global application state
    ├── lib/
    │   ├── compression.js          # SOS payload compression
    │   ├── crypto.js               # AES-256-GCM, SHA-256, Ed25519 HQ auth
    │   ├── emergencyGatewayManager.js # BLE / SMS / Call gateway coordinator
    │   ├── forbienAI.js            # ForBien AI (llama.rn + rule fallback)
    │   ├── hqKeyManager.js         # HQ key storage helper
    │   ├── hqTriageStore.js        # Local triage record store
    │   └── test-*.js               # Node verification test suites
    ├── navigation/                 # RootNavigator & MainTabs
    ├── screens/                    # Home, Mesh, Chat, Emergency, HQ, AI screens
    └── theme/colors.js             # Dark tactical theme tokens
```

---

## 11. Development Prerequisites

- **Node.js** 18+ and `npm`
- **Java JDK 17** (required for Android Gradle builds)
- **Android SDK** (`compileSdk 36`, `buildTools 36.0.0`, `minSdk 24`) and **NDK `27.1.12297006`**
- Physical **64-bit ARM64 (`arm64-v8a`) Android device** running Android 7.0+ for BLE mesh and `llama.rn` testing (BLE peripheral advertising and `arm64-v8a` native libs are not fully testable on x86 emulators)
- At least **8 GB RAM** recommended for Android builds (12 GB+ ideal)

---

## 12. Local Development Setup

### Clone and Install Dependencies

```bash
git clone https://github.com/zenixandrothenics/forbien-forgehacks-2026.git
cd forbien-forgehacks-2026
npm install
```

### Run Unit Verification Tests

```bash
npm run test:crypto
npm run test:ble
npm run test:mtu
npm run test:ai
npm run test:hq
npm run test:auth
npm run test:all
```

### Serve the Public Website Locally

```bash
npm run dev:web
```

### Run the HQ Web Dashboard Locally (Optional)

Requires a Supabase project configured in `forbien-hq-web/.env` (see `forbien-hq-web/.env.example`) and the schema from `database/hq_command_system_schema.sql`.

```bash
cd forbien-hq-web
npm install
npm run dev
```

---

## 13. Android APK Build Instructions

The project is configured in `android/app/build.gradle` and `android/gradle.properties` with:
- `applicationId`: `com.buzzlemax.forbien`
- `versionCode`: `2`
- `versionName`: `1.0.1`
- `abiFilters`: `"arm64-v8a"`
- `rnllamaBuildFromSource=false` (uses prebuilt ARM64 native libraries from `llama.rn 0.13.0` to avoid heavy C++ recompilation)

To build a release APK safely without overloading system memory:

```bash
cd android
./gradlew assembleRelease --max-workers=2 -PrnllamaBuildFromSource=false --no-daemon
```

> **Build Safety Tip:** Do not run `gradlew clean` or delete `.gradle`/`.cxx` caches unless necessary, and avoid running multiple Gradle builds in parallel.

### Latest Verified Fresh Build Details

| Property | Value |
|---|---|
| Output File | `android/app/build/outputs/apk/release/app-release.apk` |
| Named Copy | `android/app/build/outputs/apk/release/ForBien-v1.0.1-arm64-v8a.apk` |
| Package Name | `com.buzzlemax.forbien` |
| Version | `1.0.1` (`versionCode 2`) |
| Architecture | `arm64-v8a` (64-bit Android) |
| Min Android | Android 7.0 (API 24) |
| File Size | `150.7 MB` (`158,050,194 bytes`) |
| Build Date | `2026-12-25` |
| Bundled `.gguf` Model | None |
| SHA-256 | `874ab86a61b32a0e31869a825757829e0020ef018f3c20108c4092567cc580c3` |

*(The APK exceeds GitHub's 100 MB per-file Git limit, so it is intended to be distributed via GitHub Releases rather than committed directly to the Git branch.)*

---

## 14. APK Installation Guide

ForBien is **not** distributed through the Google Play Store. Install the APK directly on an `arm64-v8a` Android device:

1. Download `ForBien-v1.0.1-arm64-v8a.apk` from the [website](https://forbien.site/#download) or [GitHub Releases](https://github.com/zenixandrothenics/forbien-forgehacks-2026/releases/tag/v1.0.1).
2. *(Recommended)* Verify the SHA-256 checksum matches `874ab86a61b32a0e31869a825757829e0020ef018f3c20108c4092567cc580c3`.
3. Open the downloaded `.apk` file from your browser Downloads or File Manager.
4. When Android asks, allow **Install unknown apps** for your browser or file manager.
5. Tap **Install**, then tap **Open** once installation completes.

---

## 15. First-Time Application Setup

1. Launch **ForBien**.
2. Complete the **System Gate** check screen.
3. Grant the requested **Bluetooth** and **Location** permissions.
4. Turn on **Bluetooth** and **Location (GPS)** in Android Quick Settings.
5. Navigate between the four main tabs:
   - **Tactical SOS** (`HomeScreen`): Quick SOS trigger and system status.
   - **Offline Mesh** (`OfflineMeshChat`): BLE mesh toggle, peer discovery, and mesh messaging.
   - **Offline Messages** (`ChatScreen`): Local message history and threads.
   - **ForBien AI** (`ForBienAIScreen`): Local triage testing and optional GGUF model manager.

---

## 16. Bluetooth and Location Permissions

| Permission | Android Version | Why ForBien Requests It |
|---|---|---|
| `BLUETOOTH_SCAN` | Android 12+ | Discover nearby devices running ForBien |
| `BLUETOOTH_CONNECT` | Android 12+ | Connect to peers over BLE GATT |
| `BLUETOOTH_ADVERTISE` | Android 12+ | Advertise the ForBien GATT service so peers can find this device |
| `BLUETOOTH` / `BLUETOOTH_ADMIN` | Android 7–11 | Legacy BLE scanning and connection |
| `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` | All supported | Required by Android for BLE scanning and attaching optional GPS coordinates to SOS messages |
| `CAMERA` / `READ_MEDIA_IMAGES` / Storage | Optional | Profile photo selection and `.gguf` model file import |

---

## 17. Emergency Message Usage Guide

1. Open **Tactical SOS** or **Emergency Message**.
2. Select priority / compose a short, clear emergency message describing **what happened**, **how many people need help**, and **location landmarks**.
3. If GPS permission and signal are available, ForBien attaches latitude and longitude automatically.
4. Submit the SOS. The message is encrypted with `AES-256-GCM`, saved to the local queue, and queued for BLE relay.
5. Multi-gateway options (SMS handoff and Android phone dialer) are available when cellular service is reachable.
6. Check **Emergency History** to review previously queued or sent SOS records.

---

## 18. Emergency HQ Usage Guide

- **On-Device HQ (`EmergencyHQ`):** Accessible on a device provisioned with the matching authorized HQ Ed25519 key. Allows reviewing incoming mesh messages, checking triage suggestions from ForBien AI, and verifying/updating statuses manually.
- **Web HQ Dashboard (`forbien-hq-web/`):** A separate React + Vite web app designed for online coordination with Supabase authentication, incident feed, missing-person tracking, and a Leaflet map. Requires configuring a Supabase instance and applying `database/hq_command_system_schema.sql`.

---

## 19. AI Model Download / Import Instructions

1. Open the **ForBien AI** tab inside the app.
2. Confirm the current status badge:
   - **OFFLINE FALLBACK**: No `.gguf` model loaded; rule-based triage is active.
   - **READY**: A local `.gguf` model is loaded in memory.
3. **Option A — Download:** Choose one of the recommended models (e.g., `Qwen2.5-0.5B-Instruct (Q4_K_M)` for multilingual triage on 4 GB+ RAM phones) and start the download while connected to Wi-Fi.
4. **Option B — Manual Import:** Transfer a `.gguf` model file to your phone, tap **IMPORT .GGUF FILE**, select the file using the Android file picker, and load it.
5. Enter or choose a sample emergency message to preview triage suggestions. Remember to review all AI suggestions as a human operator.

---

## 20. Offline Functionality Limitations

- BLE mesh requires **at least one nearby compatible device** running ForBien within Bluetooth range to receive or relay a message.
- If no other ForBien device is nearby, messages remain stored locally in the queue until a peer comes into range.
- Online features — downloading GGUF models, syncing to Supabase, or viewing `forbien-hq-web` — require internet connectivity.
- SMS and emergency call gateways require cellular service.

---

## 21. Troubleshooting

| Issue | What to Try |
|---|---|
| **"App not installed" / incompatible APK** | Verify the device is 64-bit `arm64-v8a` running Android 7.0+. Uninstall any older ForBien build signed with a different key. |
| **Google Play Protect warning** | Expected for sideloaded APKs outside Google Play. Confirm the SHA-256 matches the published checksum before installing. |
| **No BLE peers discovered** | Ensure Bluetooth and Location are enabled on both devices, grant all requested permissions, and keep the app foregrounded while testing. |
| **AI shows "OFFLINE FALLBACK"** | Normal when no `.gguf` model is loaded. Download or import a `.gguf` model in the **ForBien AI** tab if you want local LLM inference. |
| **App slow or closes while loading a GGUF model** | Try a smaller model (`SmolLM2-135M-Instruct` ~105 MB) or close background apps to free RAM. |
| **GPS missing from SOS** | Check Location permission and test outdoors or near a window; GPS fix can take longer indoors. |

---

## 22. Known Limitations

- **Physical-device variance:** BLE peripheral advertising, background scanning, and battery throttling vary widely across Android OEMs.
- **No delivery guarantee:** Opportunistic BLE mesh cannot guarantee message delivery or latency.
- **LLM inference not verified on every device:** The APK bundles `llama.rn` ARM64 native libraries, but actual GGUF inference performance and stability require testing on physical target hardware.
- **Debug-key signing:** Hackathon builds in `android/app/build.gradle` currently use the Android debug keystore. Production deployment requires a dedicated release signing keystore.
- **No pre-bundled AI model:** Users must download or import a `.gguf` model separately to enable LLM mode.

---

## 23. Privacy and Security Considerations

- Emergency message payloads transmitted over BLE are encrypted with `AES-256-GCM` and authenticated associated data.
- ForBien does not require creating a cloud account to use offline BLE mesh messaging.
- When ForBien AI runs locally (rule fallback or imported `.gguf` model), message text stays on the device.
- **Production hardening note:** Replace the default pre-shared mesh key (`DEFAULT_MESH_SECRET`) and Android debug keystore before any real-world deployment. Do not commit `.env` files, private keys, or credentials to version control.
- The public repository contains only the HQ **public** verification key (`AUTHORIZED_HQ_PUBLIC_KEY`), not the HQ private key.

---

## 24. Screenshots

No application screenshots are currently committed to this repository. Once captured on a physical Android device, place them in `assets/screenshots/` and link them here:

- _Tactical SOS Screen_ (pending)
- _Offline BLE Mesh Screen_ (pending)
- _ForBien AI Triage Screen_ (pending)
- _Emergency HQ Dashboard_ (pending)

---

## 25. Links

- **Public Website:** [https://forbien.site](https://forbien.site)
- **GitHub Repository:** [https://github.com/zenixandrothenics/forbien-forgehacks-2026](https://github.com/zenixandrothenics/forbien-forgehacks-2026)
- **Releases:** [https://github.com/zenixandrothenics/forbien-forgehacks-2026/releases](https://github.com/zenixandrothenics/forbien-forgehacks-2026/releases)

---

## 26. Copyright and Attribution

Copyright © 2026 **ForBien**. All rights reserved.  
Created by **Swapnanil Dowarah** for **Forge Hacks 2026**.

No open-source license is granted by this repository. All third-party libraries and dependencies (including React Native, Expo, `react-native-ble-plx`, `llama.rn`, `@noble/ed25519`, `@noble/hashes`, Supabase JS, Leaflet, and others) remain subject to their respective licenses and notices.
