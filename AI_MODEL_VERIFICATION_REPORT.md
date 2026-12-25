# ForBien Forge Hacks — AI Model Configuration Investigation

**Scope:** READ-ONLY inspection of project source, APK assets, and configuration.
**Restrictions:** No builds, no downloads, no modifications, no cache cleanup.

---

## 1. APK `.gguf` model files check
- **Result:** **FAIL** (no `.gguf` files found in APK)
- Method: `jar tf app-debug.apk | grep -i ".gguf"` returned no matches.
- Conclusion: The debug APK does **not** contain any bundled GGUF model files.

## 2. Project‑wide bundled GGUF model check
- **Result:** **FAIL** (no `.gguf` files found on disk)
- Method: `find . -name "*.gguf"` returned no results under the project root.
- Conclusion: No GGUF model file is present in the project source tree.

## 3. Exact model name / filename / download URL / repository configured in code
- **Result:** **PASS** (model configuration is defined, but not bundled)
- File inspected: `src/lib/forbienAI.js`, lines 101–132
- The file defines a `RECOMMENDED_MODELS` array with three options. **No single model is set as the default or pre‑selected configuration.** The configuration lists available models that the operator may download or import, but none is "configured" as the app's active model.

| id | name (display) | filename | sizeLabel | multilingual | download URL |
|----|----------------|----------|-----------|--------------|--------------|
| `qwen2.5-0.5b-q4` | Qwen2.5‑0.5B‑Instruct (Q4_K_M) | `qwen2.5-0.5b-instruct-q4_k_m.gguf` | `~491 MB` | true | <https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf> |
| `smollm2-360m-q4` | SmolLM2‑360M‑Instruct (Q4_K_M) | `SmolLM2-360M-Instruct-Q4_K_M.gguf` | `~258 MB` | false (English‑focused) | <https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf> |
| `smollm2-135m-q4` | SmolLM2‑135M‑Instruct (Q4_K_M) | `SmolLM2-135M-Instruct-Q4_K_M.gguf` | `~105 MB` | false (English‑focused) | <https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q4_K_M.gguf> |

- **Model actually configured / loaded:** *None*. The app defaults to the offline rule‑based fallback.

## 4. Expected model size
- **Result:** **PASS** (sizes are documented in `RECOMMENDED_MODELS`)
- The three configured sizes are: **~491 MB**, **~258 MB**, and **~105 MB**, corresponding to the three model IDs above.
- No model size is currently expected to be bundled with the APK.

## 5. Manual GGUF model import support
- **Result:** **PASS** (explicitly supported)
- Function `importLocalModelFromPicker()` (forbienAI.js:257–293) allows the operator to select a `.gguf` file from the device's file picker and copy it to the app's `models/` directory.
- After import, `loadLocalModel()` can be called to initialize the `llama.rn` runtime with the imported file.
- The UI screen (`ForBienAIScreen.js`) provides a button **"IMPORT .GGUF FILE"** that triggers this flow.

## 6. Default model vs user‑provided model
- **Result:** **PASS** (no default model; user must provide one)
- The app **does not** ship a default GGUF model.
- On launch, `modelStatus.state` is `UNINITIALIZED` and the UI displays **"OFFLINE FALLBACK"**.
- The operator must either:
  - Download a recommended model via `downloadRecommendedModel()`, or
  - Import a `.gguf` file manually via the file picker.
- Until a model is loaded, all `analyzeEmergencyMessage()` calls route through the deterministic heuristic fallback (`analyzeWithHeuristicFallback()`).

## 7. Rule‑based fallback in use when no model loaded
- **Result:** **PASS** (fallback is active by default)
- When `activeContext` is null (no GGUF model loaded) or `llama.rn` is unavailable, `analyzeEmergencyMessage()` falls back to `analyzeWithHeuristicFallback()`.
- The fallback uses `MULTILINGUAL_CATEGORY_RULES` (forbienAI.js:740–825), which contain multilingual regex patterns for category detection (MEDICAL, FIRE, RESCUE_TRAPPED, NATURAL_DISASTER, SECURITY_THREAT, INFRASTRUCTURE_HAZARD, MISSING_PERSON).
- Language heuristics (`detectLanguageHeuristic()`) detect EN, ES, HI, FR, ZH, AR, and Hindi‑Latin.
- The fallback output is always marked as a **suggestion only** (`isSuggestionOnly: true`, `verificationStatus: 'SUGGESTED'`) and passes through `sanitizeAndEnforceSafety()` safety guards.

## 8. Recommended model configuration already specified in code
- **Result:** **PASS** (three models are listed, none is default)
- `RECOMMENDED_MODELS` in `forbienAI.js:101–132` provides the canonical recommendation set.
- The recommended model for a typical 4GB+ RAM Android phone is **`qwen2.5-0.5b-q4`** (~491 MB), described as "Best structured JSON triage & multilingual accuracy for 4GB+ RAM phones."
- The smaller models (`smollm2‑360m-q4` at ~258 MB, `smollm2‑135m-q4` at ~105 MB) are recommended for mid‑range and constrained hardware respectively.
- **No model is pre‑selected**; the operator chooses via the UI or API.

---

## Summary Table

| # | Check | Result | Notes |
|---|-------|--------|-------|
| 1 | `.gguf` files in APK | **FAIL** | None found |
| 2 | Bundled GGUF in project | **FAIL** | None found |
3 | Configured model name/URL | **PASS** | Three recommended models listed, none default |
4 | Expected model size | **PASS** | ~491 MB / ~258 MB / ~105 MB documented |
5 | Manual GGUF import support | **PASS** | `importLocalModelFromPicker()` available |
6 | Default model / user‑provided | **PASS** | No default; operator must download/import |
7 | Rule‑based fallback active | **PASS** | Heuristic fallback runs when no GGUF loaded |
8 | Recommended model config in code | **PASS** | `RECOMMENDED_MODELS` array present, no default selected |

---

## Distinction of Model States

| State | Description |
|-------|-------------|
| **Model configured** | Three models are defined in `RECOMMENDED_MODELS` with filenames, URLs, and size labels. No model is marked as the app's default. |
| **Model downloaded** | None have been downloaded on the inspected device; the APK and project directory contain no `.gguf` files. |
| **Model bundled in APK** | **Absent** — the APK has no `.gguf` entries. |
| **Model actually loaded** | **None** — `activeContext` is `null`, `modelStatus.state` is `UNINITIALIZED`, and the UI shows "OFFLINE FALLBACK". |

**Conclusion:** The ForBien app is configured to work with optional GGUF models but ships **without** any model bundled. It defaults to a deterministic, multilingual rule‑based fallback that is fully functional offline. Operators can download or import a GGUF model at any time via the provided UI/API, after which the app will switch to on‑device LLM inference.
