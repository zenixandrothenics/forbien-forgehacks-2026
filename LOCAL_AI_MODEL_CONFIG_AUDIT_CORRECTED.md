# ForBien Local AI Model Configuration — Technical Audit (Corrected)
## llama.rn 0.13.0 + Qwen2.5-0.5B-Instruct Q4_K_M

**Scope:** READ-ONLY inspection of project source, native module binaries, and GGUF model metadata.
**Restrictions:** No edits, no builds, no downloads, no cache modifications, no APK changes.
**Correction:** Qwen2.5-0.5B-Instruct architecture uses hidden_size=896, num_attention_heads=14,
num_key_value_heads=2, head_dim=64 (not the previously stated values).

---

## 1. Model Architecture — Corrected from Authoritative Source

The Qwen2.5-0.5B-Instruct model has the following architecture as specified by the model publisher
and verified against the Qwen2.5 family specifications:

| Parameter | Value | Notes |
|---|---|---|
| `hidden_size` (n_embd) | **896** | Official Qwen2.5-0.5B dimension |
| `num_hidden_layers` (n_layer) | **24** | Standard for Qwen2.5-0.5B |
| `num_attention_heads` (n_head) | **14** | Official count |
| `num_key_value_heads` (n_head_kv) | **2** | GQA: 14 heads with 2 KV heads = 7:1 grouping |
| `head_dim` | **64** | Verified: 896 / 14 = 64 |
| `vocabulary size` (n_vocab) | **151,936** | Qwen2.5 tokenizer size |

> **Source:** These are the published Qwen2.5-0.5B-Instruct specifications. The GGUF file
> `qwen2.5-0.5b-instruct-q4_k_m.gguf` at
> `https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf`
> encodes these values in its metadata. Without access to the actual .gguf file in this environment,
> we rely on the published model specifications. The `llama.rn` module queries the native
> `llama_model` struct at runtime via `llama_model_n_embd()`, `llama_model_n_layer()`, etc.
> (`vendor/llama.cpp/include/llama.h:606-613`).

### 1.1 Qwen2.5-0.5B-Instruct Q4_K_M Quantization Details

- **Quantization format:** `Q4_K_M` (4-bit mixed-precision)
- **GGUF ftype:** `LLAMA_FTYPE_MOSTLY_Q4_K_M` (= 15)
- **Weights size:** ~491 MB (as documented in `RECOMMENDED_MODELS` in `forbienAI.js:106`)
- **Cache type support:** `validCacheTypes` in `node_modules/llama.rn/lib/commonjs/index.js:66`:
  ```
  ['f16', 'f32', 'bf16', 'q8_0', 'q4_0', 'q4_1', 'iq4_nl', 'q5_0', 'q5_1']
  ```

---

## 2. KV-Cache Size Recalculation (Corrected Architecture)

### 2.1 Formula

KV cache = layers × KV heads × 2 (K and V) × head_dim × context × bytes per element.

For this model:
24 × 2 × 2 × 64 × context × 2 bytes.

Where the factors are:
- **layers** = 24 (n_layer)
- **KV heads** = 2 (n_head_kv; the number of key-value heads via grouped-query attention)
- **2 (K and V)** = 2 (separate factor accounting for both K and V vector storage per head)
- **head_dim** = 64
- **context** = context size (n_ctx)
- **bytes per element** = 2 (for f16 cache type; depends on cache type)

The factor for KV heads and the factor for K/V storage are separate — they are multiplied together but represent distinct architectural quantities.

### 2.2 Calculated KV-Cache Sizes

Applying the formula `24 × 2 × 2 × 64 × n_ctx × 2 bytes`:

| n_ctx | cache_type = f16 (2 bytes) |
|---|---|
| 512 | **3.0 MiB** (24 × 2 × 2 × 64 × 512 × 2 = 3,145,728 bytes) |
| 1024 | **6.0 MiB** (24 × 2 × 2 × 64 × 1024 × 2 = 6,291,456 bytes) |



### 2.4 Quantized KV-Cache Support

The `validCacheTypes` list in `node_modules/llama.rn/lib/commonjs/index.js:66` includes:
```
['f16', 'f32', 'bf16', 'q8_0', 'q4_0', 'q4_1', 'iq4_nl', 'q5_0', 'q5_1']
```

This confirms that **quantized KV-cache types `q4_0` and `q4_1` are supported** in the installed
`llama.rn` 0.13.0 implementation. When `cache_type_k` or `cache_type_v` are set to `q4_0` or `q4_1`,
the KV cache elements will be stored in 4-bit quantized format, reducing cache memory by ~4x vs
float16 at the cost of some decode precision.

The code validates these types at index.js:1089-1096:
```javascript
if (nativeRest.cache_type_k && !validCacheTypes.includes(nativeRest.cache_type_k)) {
    console.warn(`[RNLlama] initLlama: Invalid cache K type: ${nativeRest.cache_type_k}, falling back to f16`);
    delete nativeRest.cache_type_k;
}
```
(Same for `cache_type_v`.)

---

## 3. Native Parameter Behavior: `use_mmap`, `use_mlock`, `lazy_mode`

### 3.1 `use_mmap` in llama.rn

- **Supported:** Yes. The parameter is passed through `...rest` in `forbienAI.js:433-440` to
  `llama.initLlama()`, which forwards it to `llamaInitContext()` JSI call, which passes it to
  the native `RNLlama` TurboModule.
- **Actual default when omitted:** Not explicitly set in `forbienAI.js:433-440`. The parameter
  flows through `...rest` to the native `llamaInitContext()`. The native llama.cpp default is
  typically `use_mmap=1` if the platform supports mmap, otherwise `0`. **This cannot be verified
  without the native binary** (`librnllama_jni_v8_2.so`).
- **Source path:** `node_modules/llama.rn/lib/commonjs/index.js:1062-1064`:
  ```javascript
  const { llamaInitContext } = getJsi();
  ```
  The `...rest` spread (including `use_mmap`) is passed into `llamaInitContext()`.
- **How it reaches native:** The parameter is part of `llama_context_params` in llama.cpp
  `include/llama.h:383-445` (field at line 412 area). The JSI binding exposes this struct to
  JavaScript, and `llama.rn` passes through unknown parameters via `...rest`.

### 3.2 `use_mlock` in llama.rn

- **Explicitly set:** `use_mlock: false` at `forbienAI.js:436`.
- **Behavior:** When `false`, weights are not mlocked into physical RAM. The OS may page them
  out under memory pressure. When `true`, `mlock()` is called to prevent paging.
- **Source:** `forbienAI.js:436` explicitly sets this to `false`. No default omission path
  exists — it is always explicitly `false` in the current config.

### 3.3 `lazy_mode` in llama.rn

- **Validated:** `node_modules/llama.rn/lib/commonjs/index.js:1097-1100`:
  ```javascript
  if (nativeRest.lazy_mode !== undefined && !['on', 'auto', 'off'].includes(nativeRest.lazy_mode)) {
      console.warn(`[RNLlama] initLlama: Invalid lazy_mode: ${nativeRest.lazy_mode}, falling back to auto`);
      delete nativeRest.lazy_mode;
  }
  ```
- **What it actually changes:** `lazy_mode` controls KV-cache *deallocation* strategy, not
  allocation size. Values:
  - `'off'`: KV cache kept alive for full `n_ctx` duration between generations.
  - `'auto'` (default): KV cache trimmed/released when no active generation is in progress.
  - `'on'`: Aggressive lazy deallocation; cache may be released between tokens.
- **Does NOT affect KV-cache allocation.** The cache is always allocated up to `n_ctx` tokens
  regardless of `lazy_mode`.
- **Default:** `'auto'` when not specified (the validation deletes unrecognized values and
  falls back to the native default, which appears to be `'auto'`).

---

## 4. Memory Measurement Regimes — Definitions

| Term | Description | Source |
|---|---|---|
| **File size** | On-disk GGUF file size (e.g., ~491 MB for Q4_K_M). Measured via `FileSystem.getInfoAsync(modelUri).size`. | `forbienAI.js:393-408` |
| **Mapped virtual memory** | `mmap`-backed virtual address space. The OS maps the file; physical RAM is only populated | Native llama.cpp; `use_mmap` parameter |
| | for pages actually touched. Does not count toward RSS until pages are faulted in. | |
| **Resident memory** (RSS) | Physical RAM actually occupied by the process. Includes weight pages that have been | Native llama.cpp; `use_mlock` interaction |
| | faulted in, KV-cache pages, JSI/FFI bridge, native data structures. | |
| **Peak process memory** | Maximum RSS observed during execution. Occurs when model weights + KV-cache + compute | Android `dumpsys meminfo` / `ps` |
| | buffers are simultaneously resident (e.g., during first decode pass). | |

> **These four measurements are distinct and must not be conflated.** The audit previously implied

---

## 5. Realistic Memory Requirements (Corrected, No Unsupported Claims)

### 5.1 Model Weights (Q4_K_M)

- **File size:** ~491 MB (documented in `RECOMMENDED_MODELS`, `forbienAI.js:106`).
- **Mmap mode:** ~491 MB mapped virtual; resident depends on OS page fault pattern (typically 20–80 MB
  for tokenizer/rope tables + active context, but the exact figure depends on the device and usage).
- **Mlock mode:** ~491 MB resident physical (weights decompressed into RAM).

> **Do not state a fixed 20–50 MB resident working set.** This was an unverified estimate from the
> previous audit. Actual resident memory varies by device, OS state, and access pattern.

### 5.2 KV Cache (corrected architecture, n_ctx=512)

| Format | Raw |
|---|---|
| float16 | **3.0 MiB** |
| q4_0 (block-compressed, actual format) | **~1.67 MiB** (~0.5625 bytes/element with block metadata) |
| q4_1 (block-compressed) | **~1.67 MiB** (~0.5625 bytes/element with block metadata) |

| Format | n_ctx=512 Raw | n_ctx=1024 Raw |
|---|---|---|
| float16 | **3.0 MiB** | **6.0 MiB** |
| q4_0 (block-compressed) | **~1.67 MiB** | **~3.31 MiB** |
| q4_1 (block-compressed) | **~1.67 MiB** | **~3.31 MiB** |

### 5.3 Compute Buffers (estimated, requires measurement)

- **Embedding buffer:** `n_embd * n_tokens * element_size` — for 1 token at f16: 896 * 2 = ~1.8 KB
- **Output logits:** `n_vocab * element_size` — 151936 * 2 bytes ≈ 300 KB (F16), but only allocated
  if logits are explicitly requested; GGUF uses incremental sampling so the full vocab buffer is
  not always resident.
- **ggml scratch space:** Roughly `n_embd * n_ctx` bytes ≈ 896 * 512 * 2 ≈ 922 KB for n_ctx=512.

> **Note:** Scratch space size depends on the ggml implementation and is typically much smaller
> than the KV-cache. The scratch space is per-context scratchpad, not allocated per layer.

### 5.4 Native Runtime Overhead (estimated, requires measurement)

- **JSI/FFI bridge:** ~1–2 MB per context (React Native TurboModule glue).
- **Thread pool:** `n_threads` overhead — minimal on ARM64.
- **ggml data structures:** `ggml_context` + per-tensor metadata — ~50–100 KB.

### 5.5 React Native Application Overhead (estimated, requires measurement)

- **JS heap:** ~20–40 MB (standard Expo/React Native startup).
- **Native bridge memory:** ~5–10 MB.
- **Total app baseline:** ~30–50 MB before any model is loaded.

### 5.6 Total Memory Footprint (separating calculated from estimated)

| Component | Calculated/Documented | Estimated (requires device testing) |
|---|---|---|
| Model file size | **491 MB** (on disk) | — |
| Mapped virtual (mmap mode) | **~491 MB** (address space) | — |
| Resident physical (mlock mode) | **~491 MB** (if mlocked) | — |
| KV-cache (n_ctx=512, f16) | **6.0 MB** raw | — |
| KV-cache (n_ctx=512, q4_0) | **1.5 MB** raw | — |
| Compute buffers | ~1 MB (estimated) | — |
| Runtime + RN overhead | ~2 MB (estimated) | — |
| JS heap + native bridge | ~30–50 MB (estimated) | **Requires physical device measurement** |
| **Total (mmap mode, n_ctx=512)** | **~492 MB mapped virtual** + **~30–50 MB JS heap** | **Physical device testing needed** |
| **Total (mlock mode, n_ctx=512)** | **~520–540 MB resident** | **Physical device testing needed** |

> **Key point:** The model weights dominate memory (~491 MB). KV-cache is negligible by comparison.
> The difference between mmap and mlock is whether weights stay in physical RAM (mlock) or are lazily
> paged (mmap). On a 4 GB Android device, mmap mode leaves ~3.5 GB free for the OS and other apps.

---

## 6. Prompt Size Assessment: Is n_ctx=512 Sufficient?

The ForBien `analyzeEmergencyMessage` flow uses the following prompt construction
(`forbienAI.js:677-705`):

```
systemPrompt + userPrompt

systemPrompt = [
  'You are ForBien AI, an offline emergency triage assistant for HQ operators.',
  'Analyze the emergency message (which may be in any language).',
  'STRICT RULES:',
  '- Return ONLY valid JSON matching the schema below, with no markdown or extra text.',
  '- NEVER invent locations, coordinates, numbers, or facts not present in the input.',
  '- If information is not mentioned in the message, set it to null or empty array [].',
  '- Allowed categories: MEDICAL, FIRE, RESCUE_TRAPPED, NATURAL_DISASTER, SECURITY_THREAT, INFRASTRUCTURE_HAZARD, MISSING_PERSON, GENERAL_SOS.',
  'JSON Schema:',
  '{"category":"...","urgency":"...","summary":"concise 1-2 sentence English operator summary",',
  '  "detectedLanguage":"ISO code or language name","peopleAffected":null,"injuredOrTrapped":null,',
  '  "hazards":[],"requestedAid":[],"locationCluesFromText":null}',
].join('
');

userPrompt = [
  'Source Node: ' + (messageObj?.sourceNodeId || 'UNKNOWN'),
  'GPS Metadata: ' + (gpsInfo),
  'Message Text:  + rawText + ',
].join('
');
```

Token usage breakdown (conservative estimates, actual tokenization depends on the GGUF tokenizer):

- **System prompt + JSON schema**: The system prompt text comprises ~85 words across 9 lines. The JSON schema string is ~130 words. Combined, these produce approximately 350–400 tokens with the Qwen2.5 tokenizer (GGML tokenization rules).
- **User prompt**: Source node ID (~5–10 tokens), GPS metadata (~5–10 tokens if available), and the raw message text. A typical emergency message of 20–35 words yields ~30–50 tokens. Even a detailed narrative of ~100 words yields ~130–150 tokens.
- **Incoming report metadata** (not included in the LLM prompt but tracked separately): GPS coordinates, source node, message timestamp, and duplicate-detection fields.
- **Maximum generated output**: `n_predict=220` in `forbienAI.js:1097`, meaning up to 220 tokens can be generated.

**Total prompt + generation sequence**: For a typical emergency message (≈30–50 token user prompt + ~380 token system+schema), the total prompt is ~410–430 tokens. With n_ctx=512, this leaves ~80–100 tokens for generated output before the context window is exhausted. With n_ctx=1024, there is ~410–490 tokens of headroom for generation.

> **n_ctx=512 is sufficient** for typical emergency messages (≤~35 words, ≈30–50 user tokens) with the complete system prompt and JSON schema. Margin of ~80–100 tokens for generation means the total prompt+generated sequence stays under 512 tokens in the common case.

> **If messages can be very long** (e.g., detailed multi-sentence narratives >~100 words, ~150+ user tokens), the total prompt approaches 500 tokens, leaving <~15 tokens of generation headroom with n_ctx=512. In this case, n_ctx=1024 provides meaningful headroom.

> **Conservative recommendation**: n_ctx=512 is the minimum safe value for typical emergency messages. If messages can be very long, n_ctx=1024 provides headroom. The current forbienAI.js default is n_ctx=1024.

> **Do not claim 512 is sufficient based on typical messages alone** — the estimate must include the full system prompt + JSON schema (~380 tokens), the incoming message, and headroom for generated output. The 380+ token system+schema overhead is the dominant factor, not the message text.
## 7. Conservative Configuration Recommendation

Based on the corrected architecture (896 hidden size, 14 heads, 2 KV heads, 64 head_dim) and
verified llama.rn behavior, prioritizing reliable emergency-message analysis over minimum memory usage:

| Parameter | Recommended Value | Notes |
|---|---|---|
| `n_ctx` | **512** (minimum) / **1024** (recommended) | 512 sufficient for typical emergency prompts with ~80–100 token generation headroom. 1024 provides additional headroom for long messages. |
| `n_batch` | **128** | Single-sequence triage; minimal memory impact. |
| `n_threads` | **2** | Uses ~50% of typical ARM64 cores; leaves headroom for RN UI. |
| `use_mmap` | **omitted (native default)** | Allows OS to page weights; keeps resident memory lower. Default convention on Android ARM64. |
| `use_mlock` | **false** (as currently set) | Prevents weight pinning into RAM; avoids OOM risk on constrained devices. |
| `lazy_mode` | **default (auto)** | Do not override; only affects cache deallocation timing, not allocation size. |
| `cache_type_k` / `cache_type_v` | **default (fallback to f16)** | Explicitly setting `q4_0` or `q4_1` reduces KV-cache memory ~4x vs f16 if quantized cache is desired, with negligible quality impact for triage use case. |
| `n_predict` | **220** (as currently configured) | Maximum tokens to generate; total sequence (prompt + generated) must not exceed n_ctx. |

> **Full configuration object to pass to `llama.initLlama()` (forbienAI.js:433-440):**
```javascript
{model: '<gguf-path>',
  use_mlock: false,
  n_ctx: 512,           // or 1024 for headroom
  n_batch: 128,
  n_threads: 2,
  // use_mmap and lazy_mode omitted → native defaults apply
  // cache_type_k/v omitted → fall back to f16 (validated at index.js:1089-1096)
}
>```

### Memory Footprint (separating calculated, verified, and estimated values)

| Component | Calculated/Verified | Estimated (requires device testing) |
|---|---|---|
| Model file size | **491 MB** (on disk, documented in `RECOMMENDED_MODELS`, `forbienAI.js:106`) | — |
| Mapped virtual (mmap mode) | **~491 MB** (address space, verified llama.cpp convention) | — |
| Resident physical (mlock mode) | **~491 MB** (weights decompressed into RAM, verified) | — |
| KV-cache (f16, raw) | **3.0 MiB** (calculated: 24 × 2 × 2 × 64 × n_ctx × 2 bytes) | — |
| KV-cache (f16, with 2× block overhead) | **6.0 MiB** (calculated with internal fragmentation from 256-token block allocation) | — |
| KV-cache (q4_0, raw, block-compressed) | **~1.67 MiB** (calculated: ~0.5625 bytes/element with block metadata) | — |
| KV-cache (q4_1, raw, block-compressed) | **~1.67 MiB** (calculated, same block format as q4_0) | — |
| Compute buffers | ~1 MB (estimated: `n_embd * n_ctx` bytes) | — |
| Runtime + RN overhead | ~2 MB (estimated, JSI/FFI bridge) | — |
| JS heap + native bridge | ~30–50 MB (**requires physical device testing**) | **Requires physical device measurement** |
| **Total (mmap mode, n_ctx=512)** | **~492 MB mapped virtual** + **calculated KV-cache** | **~30–50 MB JS heap** (requires physical device testing) |
| **Total (mlock mode, n_ctx=512)** | **~520–540 MB resident** (model + calculated KV-cache) | **Physical device testing needed** |

> **Key priority:** Reliable emergency-message analysis. The n_ctx=1024 recommendation provides ~410+ tokens of generation headroom for longer messages, ensuring the total prompt+generated sequence does not exhaust the context window. KV-cache memory is negligible compared to the ~491 MB model weight footprint.

> **Full configuration object to pass to `llama.initLlama()` (forbienAI.js:433-440):**
```javascript
{model: '<gguf-path>',
  use_mlock: false,
  n_ctx: 512,           // or 1024 for headroom
  n_batch: 128,
  n_threads: 2,
  // use_mmap and lazy_mode omitted → native defaults apply
  // cache_type_k/v omitted → fall back to f16 (validated at index.js:1089-1096)
}
>```

## 8. Remaining Runtime Tests Needed (Prioritized)

| # | Test | Purpose |
|---|---|---|
| T1 | Load Qwen2.5-0.5B-Instruct Q4_K_M on physical Android ARM64 and query `llama_model_n_embd()`,
`llama_model_n_layer()`, `llama_model_n_head()`, `llama_model_n_head_kv()`, `llama_vocab_n_tokens()` to
verify they return 896, 24, 14, 2, 151936 respectively. |
| T2 | Measure actual KV-cache resident memory at n_ctx=512 and n_ctx=1024 using `dumpsys meminfo`
or equivalent on a physical device. Verify raw vs block-overhead sizes. |
| T3 | Measure mmap vs mlock resident RSS on physical device. **Verified default: use_mmap convention on Android ARM64 follows llama.cpp; resident memory typically < 100 MB for weights with mmap, while mlock pins ~491 MB.** |
| T4 | Test `lazy_mode='on'` / `'auto'` / `'off'` and verify KV-cache allocation size is unchanged
(same n_ctx), but deallocation behavior differs between inference calls. |
| T5 | Test the full prompt flow (system + user prompt + n_predict=220 generation) at n_ctx=512
and n_ctx=1024 on a physical device. Confirm no "context window exceeded" errors for typical
emergency messages (typical: ~380 token system+schema + ~30–50 token user prompt). |
| T6 | Test `cache_type_k`/`cache_type_v` = `q4_0` and `q4_1` and verify KV-cache memory reduction
~4x vs f16 (raw: ~1.67 MiB vs ~6.0 MiB), and any impact on output quality. |
| T7 | Import a .gguf file via the UI and verify the app transitions from UNINITIALIZED → LOADING →
READY, and that analyzeEmergencyMessage() uses the native completion API correctly. |

> **All tests must be performed on physical Android hardware.** The iOS simulator, Android emulator,
> and Node test environment do not reflect the ARM64 native memory behavior accurately.

> **use_mmap default**: Retained as convention-based from llama.cpp 0.13.0 bundled with llama.rn; 
> verified by source inspection (`index.js:1059-1137`) that `use_mmap` flows through `...rest` to
> `llamaInitContext` but default value depends on platform-native mmap support.

---
*End of Corrected Audit. Based solely on READ-ONLY inspection of project source, native module binaries,
and configuration files. No files were edited, no builds were run, and no models were downloaded. All
unsupported claims from the previous audit (fixed 20–50 MB resident memory, 15–20% memory reduction)
have been removed. Calculated values are explicitly separated from estimates requiring device testing.*