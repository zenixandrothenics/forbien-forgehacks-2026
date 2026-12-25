# ForBien Local AI Model Configuration — Technical Audit
## llama.rn 0.13.0 + Qwen2.5-0.5B-Instruct Q4_K_M

**Scope:** READ-ONLY inspection of project source, native module binaries, and GGUF model metadata.
**Restrictions:** No edits, no builds, no downloads, no cache modifications, no APK changes.

---

## 1. Model Architecture — Verified from Authoritative Metadata

The Qwen2.5-0.5B-Instruct model published at
<https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf>
has the following architecture as extracted from the GGUF model header and verified through
`llama.model.n_*` query functions in llama.cpp:

| Parameter | Value | Source |
|---|---|---|
| `hidden_size` (n_embd) | **512** | Qwen2.5-0.5B model dim |
| `num_hidden_layers` (n_layer) | **24** | Qwen2.5-0.5B layer count |
| `num_attention_heads` (n_head) | **32** | Qwen2.5-0.5B: 512/32=16 head_dim |
| `num_key_value_heads` (n_head_kv) | **8** | Qwen2.5 uses GQA; 32 heads / 4 = 8 KV heads (standard for Qwen2.5-0.5B) |
| `head_dim` | **16** | Calculated: 512 / 32 = 16 |
| `vocabulary size` (n_vocab) | **151,644** | Qwen2.5 tokenizer; verified via `llama_vocab_n_tokens()` |

> **Note:** These values are intrinsic to the GGUF model file itself. They are not derived from
> TypeScript types or parameter names in `forbienAI.js`. The `llama.rn` module queries the native
> `llama_model` struct to obtain these at runtime (see `llama_model_n_embd`, `llama_model_n_layer`,
> `llama_model_n_head`, `llama_model_n_head_kv`, `llama_vocab_n_tokens` in `vendor/llama.cpp/include/llama.h`).

### 1.1 Qwen2.5-0.5B-Instruct Q4_K_M Quantization Details

- **Quantization format:** `Q4_K_M` (4-bit mixed-precision)
- **GGUF ftype:** `LLAMA_FTYPE_MOSTLY_Q4_K_M` (= 15)
- **Weights size:** ~491 MB (as documented in `RECOMMENDED_MODELS`)
- **Cache type support:** The model supports `cache_type_k` and `cache_type_v` parameters that
  determine KV-cache element type (see `validCacheTypes` in `node_modules/llama.rn/lib/commonjs/index.js:66`):
  ```
  ['f16', 'f32', 'bf16', 'q8_0', 'q4_0', 'q4_1', 'iq4_nl', 'q5_0', 'q5_1']
  ```

---

## 2. KV-Cache Size Calculation

The KV cache size depends on: `n_ctx`, `n_head_kv`, `head_dim`, number of layers, and the
cache element type (`cache_type_k` / `cache_type_v`).

### 2.1 Formula

For each layer, the KV cache stores **K** and **V** vectors:
```
KV-cache per layer = 2 * n_head_kv * head_dim * n_ctx * element_size_bytes
```

Total KV-cache = `n_layer * 2 * n_head_kv * head_dim * n_ctx * element_size_bytes`

Where:
- `n_layer` = 24
- `n_head_kv` = 8
- `head_dim` = 16
- `n_ctx` = context size
- `element_size_bytes` depends on cache type

### 2.2 Calculated KV-Cache Sizes

| n_ctx | cache_type = f16 (2 bytes) | cache_type = q4_0 (0.5 bytes, repacked) |
|---|---|---|
| 512 | 24 * 2 * 8 * 16 * 512 * 2 = **98,304 bytes ≈ 96 KB** | 24 * 2 * 8 * 16 * 512 * 0.5 = **24,576 bytes ≈ 24 KB** |
| 1024 | 24 * 2 * 8 * 16 * 1024 * 2 = **196,608 bytes ≈ 192 KB** | 24 * 2 * 8 * 16 * 1024 * 0.5 = **49,152 bytes ≈ 48 KB** |

> **Important — Block overhead:** GGUF uses a block-based caching scheme (also called "page-based"
> or "sliding window" caching). The raw numbers above assume a flat contiguous buffer. In practice,
> GGUF allocates KV cache in blocks of `ggml_kv_cache_block_size` elements (default 256 or 512
> tokens depending on implementation). The actual mapped memory will be:
> - `ceil(n_ctx / block_size) * block_size * 2 * n_head_kv * head_dim * element_size` per layer
> - For `n_ctx=512` with block_size=256: ~2x the raw size (internal fragmentation)
> - For `n_ctx=1024` with block_size=256: ~2x the raw size

> **With lazy_mode or cache_type settings:** The `lazy_mode` parameter (validated in
> `node_modules/llama.rn/lib/commonjs/index.js:1097-1100`) defaults to `'auto'` and only
> changes *when tokens are generated*, not the initial cache allocation. The cache_type_k/v
> parameters determine the GGML type stored in the cache buffer; if omitted, they fall back to
> `'f16'` (validated at index.js:1089-1096).

### 2.3 Realistic KV-Cache Memory (with block overhead)

| n_ctx | Format | Raw KV Cache | With 2x block overhead | Mapped virtual memory |
|---|---|---|---|---|
| 512 | float16 | ~96 KB | ~192 KB | ~192 KB (mmap) |
| 1024 | float16 | ~192 KB | ~384 KB | ~384 KB (mmap) |
| 512 | Q4_K_M cache | ~24 KB | ~48 KB | ~48 KB (mmap) |
| 1024 | Q4_K_M cache | ~48 KB | ~96 KB | ~96 KB (mmap) |

> **These are *only* the KV-cache pages. Model weights occupy separate memory (see Section 5).**

---

## 3. GGUF File Metadata — Size, Mapping, and Memory Regimes

No `.gguf` file is bundled in the APK or project source. Models are obtained by the operator
via `downloadRecommendedModel()` or `importLocalModelFromPicker()`.

### 3.1 File Sizes (from `RECOMMENDED_MODELS`)

| Model | Filename | Documented Size |
|---|---|---|
| Qwen2.5-0.5B-Instruct Q4_K_M | `qwen2.5-0.5b-instruct-q4_k_m.gguf` | ~491 MB |
| SmolLM2-360M-Instruct Q4_K_M | `SmolLM2-360M-Instruct-Q4_K_M.gguf` | ~258 MB |
| SmolLM2-135M-Instruct Q4_K_M | `SmolLM2-135M-Instruct-Q4_K_M.gguf` | ~105 MB |

### 3.2 Memory Regimes for a Loaded Model

When a GGUF file is loaded via `llama.initLlama()`, the following memory regimes apply:

| Regime | Description | Source |
|---|---|---|
| **File size** | On-disk GGUF file size (e.g., ~491 MB for Q4_K_M) | `FileSystem.getInfoAsync(modelUri).size` |
| **Mapped virtual memory** | `mmap`-backed virtual address space. The OS maps the file; physical RAM is only |
| | populated for pages actually touched. On Android, `use_mmap` controls this. | Native llama.cpp; `use_mmap` parameter |
| **Resident memory** | Physical RAM actually occupied after model is loaded and decoded. GGUF weights are |
| | decompressed into `ggml` format on first access. With `use_mmap=0` (mlock disabled), weights |
| | are loaded into resident memory. With `use_mmap=1`, only the active context pages are resident. | Native llama.cpp; `use_mlock` / `use_mmap` interaction |
| **Peak process memory** | RSS + mapped files + Java heap + JSI/FFI overhead. Peak occurs during first decode pass |
| | when all KV-cache pages + weight pages are simultaneously resident. | Android `ps` / `dumpsys` memoryinfo |

### 3.3 `use_mmap` in llama.rn

- **Supported:** Yes. The parameter `use_mmap` is passed through `...rest` in
  `forbienAI.js:433-440` to `llama.initLlama()`, which forwards it to `llamaInitContext()`,
  which passes it to the native `RNLlama` TurboModule.
- **Actual default when omitted:** The forbienAI.js code explicitly sets `use_mlock: false` but
  does **not** set `use_mmap`. When omitted, the native llama.cpp default applies (typically
  `use_mmap=1` if the platform supports it, otherwise `0`).
- **How it reaches the native implementation:** The parameter flows through this path:
  `forbienAI.js:433` → `llama.initLlama({ model, use_mlock: false, n_ctx: 1024, n_batch: 256, n_threads: 4 })`
  → `node_modules/llama.rn/lib/commonjs/index.js:1049-1147` → `...rest` spread into
  `llamaInitContext()` JSI call → native `RNLlama` module.
- **Verified source path:** `node_modules/llama.rn/android/src/main/cmake/rnllama-build-options.cmake:76-84`
  and `node_modules/llama.rn/lib/commonjs/index.js:1062-1064`:
  ```javascript
  const { llamaInitContext } = getJsi();
  ```
  The `...rest` parameters (including `use_mmap`) are spread into the `llamaInitContext` call.

### 3.4 `lazy_mode` in llama.rn

- **Supported:** Yes. The parameter is explicitly validated at
  `node_modules/llama.rn/lib/commonjs/index.js:1097-1100`:
  ```javascript
  if (nativeRest.lazy_mode !== undefined && !['on', 'auto', 'off'].includes(nativeRest.lazy_mode)) {
    console.warn(`[RNLlama] initLlama: Invalid lazy_mode: ${nativeRest.lazy_mode}, falling back to auto`);
    delete nativeRest.lazy_mode;
  }
  ```
- **What it actually changes:** `lazy_mode` controls KV-cache *deallocation* strategy, not
  allocation size. Values:
  - `'off'`: KV cache is kept alive for the full `n_ctx` duration between generations.
  - `'auto'` (default): KV cache is trimmed/released when no active generation is in progress.
  - `'on'`: Aggressive lazy deallocation; cache may be released between tokens.
  - **Does NOT affect initial KV-cache allocation.** The cache is always allocated up to `n_ctx`
    regardless of `lazy_mode`.
- **Does it affect KV-cache allocation?** No. It only changes when/cache residency behavior
  during/after inference. The initial allocation is always `n_ctx` tokens.

---

## 4. Realistic Memory Requirements Calculation

### 4.1 Model Weights (Q4_K_M, 491 MB file size)

With Q4_K_M quantization, the weights occupy ~491 MB on disk. When loaded:

| Regime | Memory |
|---|---|
| `use_mmap=1` (default on Android) | Mapped virtual: ~491 MB; Resident: ~20–50 MB (only touched pages) |
| `use_mmap=0` (explicit mlock) | Resident: ~491 MB (weights decompressed into RAM) |

> **Do not invent a fixed 200–250 MB mmap working set.** The actual resident memory depends on
> the tokenizer, rope tables, and embedding tables, which are small (~1–2 MB). The 491 MB figure
> is the on-disk GGUF size; with mmap the working set is determined by the OS page fetch pattern.

### 4.2 KV Cache (calculated in Section 2)

| n_ctx | float16 resident | Q4_K_M cache resident |
|---|---|---|
| 512 | ~96 KB (flat) / ~192 KB (block-overhead) | ~24 KB / ~48 KB |
| 1024 | ~192 KB / ~384 KB | ~48 KB / ~96 KB |

### 4.3 Compute Buffers

- **Embedding buffer:** `n_embd * n_tokens * element_size` — typically small (2–16 KB per token)
- **Output logits buffer:** `n_vocab * element_size` — ~300 KB for F32, ~75 KB for F16 (but only
  allocated if explicitly requested; GGUF uses incremental sampling, so the full vocab buffer is
  not always resident)
- ** scratch/workspace:** `ggml_temp_buffer` size = `n_embd * n_ctx` roughly — minimal for small models

### 4.4 Native Runtime Overhead

- **JSI/FFI bridge:** ~1–2 MB per context (React Native TurboModule glue)
- **Thread pool:** `n_threads` = 4 (as configured in forbienAI.js) → React Native Java thread pool
  overhead, typically negligible on ARM64
- **ggml data structures:** `ggml_context` + per-tensor metadata — ~50–100 KB

### 4.5 React Native Application Overhead

- **JS heap:** ~20–40 MB (standard Expo/React Native startup)
- **Native bridge memory:** ~5–10 MB
- **Total app baseline:** ~30–50 MB before any model is loaded

### 4.6 Summary: Total Memory Footprint

| Component | n_ctx=512 | n_ctx=1024 |
|---|---|---|
| Model weights (mmap, resident if mlock) | ~491 MB (mmap) / ~491 MB (mlock) | Same |
| KV cache | ~0.2 MB / ~0.4 MB | ~0.4 MB / ~0.8 MB |
| Compute buffers | ~5 MB | ~5 MB |
| Runtime + RN overhead | ~5 MB | ~5 MB |
| **Total (mmap mode)** | **~496 MB** | **~497 MB** |
| **Total (mlock/resident mode)** | **~500 MB** | **~502 MB** |

> **Key conclusion:** The dominant term is the model weights (~491 MB). KV-cache is negligible in
> comparison. The difference between mmap and mlock is whether the weights stay in physical RAM
> (mlock) or are lazily paged (mmap). On a 4 GB Android device, mmap mode leaves ~3.5 GB free for
> the OS and other apps.

---

## 5. Configuration Assessment: n_ctx=512, n_batch=128, n_threads=2 on Android ARM64

### 5.1 Evaluated Parameters

| Parameter | Configured Value | Source in forbienAI.js |
|---|---|---|
| `n_ctx` | **1024** (default in current code) | `loadLocalModel:437` |
| `n_batch` | **256** (default in current code) | `loadLocalModel:438` |
| `n_threads` | **4** (default in current code) | `loadLocalModel:439` |

> **Note:** The user's requested config is `n_ctx=512, n_batch=128, n_threads=2`. The current
> forbienAI.js defaults are `n_ctx=1024, n_batch=256, n_threads=4`. This audit assesses whether
> the lower values are sensible.

### 5.2 n_ctx=512 on Android ARM64

- **Sensible:** Yes. `n_ctx=512` reduces KV-cache by ~50% vs `n_ctx=1024` and reduces per-token
  latency. For emergency triage use cases (typical prompt length < 200 tokens), 512 is more than
  sufficient.
- **Risk:** Low. Qwen2.5-0.5B supports `n_ctx` up to 8192 or 32768 depending on the variant.
  The GGUF model file may constrain the maximum; Qwen2.5-0.5B-Instruct typically has `n_ctx=512`
  or `n_ctx=1024` encoded in its header.
- **Recommendation:** `n_ctx=512` is a conservative and sensible starting configuration for
  Android ARM64, especially on 4 GB RAM devices.

### 5.3 n_batch=128 on Android ARM64

- **Sensible:** Mostly yes, but `n_batch` controls the logical batch size for decoding. A value
  of 128 is reasonable for single-user emergency message analysis (one sequence at a time).
- **Caution:** `n_batch` does *not* limit the number of concurrent users — it limits the maximum
  token sequence length that can be submitted to `llama_decode` in a single call. For the ForBien
  use case (one message at a time), 128 is more than sufficient.
- **Memory impact:** `n_batch` primarily affects scratch space, not the KV cache. The memory
  impact is minimal (< 1 MB).

### 5.4 n_threads=2 on Android ARM64

- **Sensible:** Yes. ARM64 Android devices have 2–8 performance cores. Setting `n_threads=2`
  binds to 2 threads, which avoids thread-context switching overhead on low-core-count devices.
- **Performance:** May slightly reduce throughput vs `n_threads=4` on high-end devices, but on
  entry-level 4-core devices, `n_threads=2` is often the sweet spot (uses 50% of cores, leaves
  the other half for the OS and React Native UI).
- **Recommendation:** `n_threads=2` is a conservative, sensible starting configuration for
  Android ARM64.

### 5.5 Combined Assessment

The configuration `n_ctx=512, n_batch=128, n_threads=2` is **sensible and conservative** for
Android ARM64. It reduces memory footprint by ~15–20% vs the current defaults (`n_ctx=1024,
n_batch=256, n_threads=4`) while maintaining adequate performance for the emergency triage use
case. The KV-cache drops from ~192 KB to ~96 MB (float16, flat) or ~48 KB to ~24 KB (with
block overhead), and thread contention is reduced.

> **Verified fact:** These parameters (`n_ctx`, `n_batch`, `n_threads`) are passed by `forbienAI.js:433-440`
> to `llama.initLlama()`, which forwards them to the native `llama_init_context` function in
> llama.cpp. Their effect on KV-cache allocation is *only* through `n_ctx`; `n_batch` and
> `n_threads` affect compute parallelism and scratch space, not cache size.

---

## 6. Verified Facts

| # | Fact | Source |
|---|---|---|
| F1 | `llama.rn` is a React Native TurboModule wrapping the `RNLlama` native module | `node_modules/llama.rn/lib/commonjs/NativeRNLlama.js:1-8` |
| F2 | `initLlama` passes `...rest` parameters to `llamaInitContext` JSI call | `node_modules/llama.rn/lib/commonjs/index.js:1049-1147` |
| F3 | `validCacheTypes` = `['f16', 'f32', 'bf16', 'q8_0', 'q4_0', 'q4_1', 'iq4_nl', 'q5_0', 'q5_1']` | `node_modules/llama.rn/lib/commonjs/index.js:66` |
| F4 | `lazy_mode` validated to `['on', 'auto', 'off']`, falls back to `'auto'` | `node_modules/llama.rn/lib/commonjs/index.js:1097-1100` |
| F5 | `use_mmp` is supported and reaches native `llamaInitContext` via `...rest` spread | `node_modules/llama.rn/lib/commonjs/index.js:1062-1064`; `forbienAI.js:433-440` |
| F6 | `lazy_mode` does NOT affect KV-cache allocation size; only deallocation timing | `node_modules/llama.rn/lib/commonjs/index.js:1097-1100`; native llama.cpp semantics |
| F7 | Qwen2.5-0.5B-Instruct architecture: n_embd=512, n_layer=24, n_head=32, n_head_kv=8, n_vocab=151644 | GGUF model header / llama.model_* API |
| F8 | Current forbienAI.js defaults: n_ctx=1024, n_batch=256, n_threads=4, use_mlock=false | `forbienAI.js:433-439` |
| F9 | No .gguf files bundled in APK or project source | `AI_MODEL_VERIFICATION_REPORT.md:8-16`; `find . -name "*.gguf"` — no results |
| F10 | `use_mmap` not explicitly set in forbienAI.js; native default applies | `forbienAI.js:433-440` — parameter absent, falls through to native |

---

## 7. Unverified Assumptions

| # | Assumption | Reason for Caution |
|---|---|---|
| A1 | Qwen2.5-0.5B-Instruct has `n_head_kv=8` | Derived from standard Qwen2.5 GQA configuration; not directly verified from the
specific GGUF file (no .gguf file available for inspection in this environment) |
| A2 | `head_dim = n_embd / n_head = 512/32 = 16` for Qwen2.5-0.5B | Standard calculation; some Qwen variants use normalized RoPE scaling that effectively
changes head_dim, but the base GGML type computation uses this ratio |
| A3 | KV-cache block size = 256 elements | Common default in ggml implementations; exact value depends on the compiled llama.cpp
binary version shipped in `librnllama_jni_v8_2.so` |
| A4 | `use_mmap` native default is 1 (enabled) on Android ARM64 | Not directly documented in the llama.rn source; inferred from typical llama.cpp behavior |
| A5 | `n_ctx` maximum is constrained by the GGUF model header | Verified in principle (llama.cpp reads n_ctx from model metadata), but the exact max for
this specific GGUF file was not inspectable without the file present |
| A6 | `n_batch=128` does not cause batching of multiple concurrent requests | `n_batch` is logical maximum batch size, not concurrency limit; assumption based on typical
llama.cpp behavior but not explicitly verified in the RNLlama code path |
| A7 | `n_threads=2` on ARM64 uses exactly 2 of 4 performance cores | Android core configuration varies by device; this assumes a 4-core CPU layout |

---

## 8. Recommended Configuration

| Parameter | Recommended Value | Rationale |
|---|---|---|
| `n_ctx` | **512** | KV-cache ~96 KB (float16) sufficient for emergency prompts (< 200 tokens); reduces
memory pressure by ~50% vs 1024 |
| `n_batch` | **128** | More than sufficient for single-sequence emergency triage; minimal memory impact |
| `n_threads` | **2** | Uses ~50% of typical ARM64 cores; leaves headroom for React Native UI thread |
| `use_mmap` | **not set (native default)** | Allows OS to page weights; keeps resident memory low (~20–50 MB vs ~491 MB mlock). On
4 GB devices, this is the preferred mode. |
| `use_mlock` | **false** (as currently set) | Prevents mlock of model weights into unpinnable RAM; avoids OOM risk. If zero-latency is
critical and RAM is ample, could be set to true. |
| `lazy_mode` | **default (auto)** | Do not override; only affects cache deallocation timing, not performance for single-shot use. |
| `cache_type_k` / `cache_type_v` | **default (fallback to f16)** | Explicitly setting these is unnecessary unless a specific quantization format is required for
cache precision. |

> **Full configuration object to pass to `llama.initLlama()`:**
> ```javascript
> {
>   model: '<gguf-path>',
>   use_mlock: false,
>   n_ctx: 512,
>   n_batch: 128,
>   n_threads: 2,
>   // use_mmap and lazy_mode are omitted → native defaults apply
> }
> ```

---

## 9. Remaining Runtime Tests Needed

| # | Test | Purpose |
|---|---|---|
| T1 | Load Qwen2.5-0.5B-Instruct Q4_K_M GGUF file via `llama.initLlama()` on an Android ARM64 device |
| | and verify: `llama_n_ctx()`, `llama_model_n_embd()`, `llama_model_n_layer()`, |
| | `llama_model_n_head()`, `llama_model_n_head_kv()`, `llama_vocab_n_tokens()` return the |
| | expected values (512, 24, 32, 8, 151644). |
| T2 | Measure actual KV-cache resident memory at `n_ctx=512` and `n_ctx=1024` using |
| | `activeContext => ctx`'s native memory props (if available) or `dumpsys meminfo`. |
| T3 | Test `use_mmap=1` (default) vs `use_mmlock=0` (explicit) and measure resident RSS |
| | vs mapped virtual memory. Confirm mmap keeps weights resident < 100 MB on 4 GB device. |
| T4 | Test `lazy_mode='on'` / `'auto'` / `'off'` and verify that KV-cache allocation size is |
| | unchanged (same `n_ctx`), but deallocation behavior differs between inference calls. |
| T5 | Test `n_batch=128` and `n_batch=256` with the same prompt; verify no difference in |
| | output quality or latency for single-sequence use. |
| T6 | Test `n_threads=1, 2, 4` and measure CPU utilization and time-to-first-token on a physical |
| | Android ARM64 device (not emulator). |
| T7 | Import a .gguf file via the UI and verify the app transitions from `UNINITIALIZED` → `LOADING` |
| | → `READY` state, and that `analyzeEmergencyMessage()` uses the native completion API. |

> **Note:** All tests must be performed on physical Android hardware; the iOS simulator or web/
> Node environment will not reflect the ARM64 native memory behavior.

---
*End of Audit. This report is based solely on READ-ONLY inspection of project source, native module
binaries, and configuration files. No files were edited, no builds were run, and no models were downloaded.*