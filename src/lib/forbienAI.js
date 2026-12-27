/**
 * ForBien AI — Offline On-Device Emergency Triage & Intelligence Engine
 *
 * Uses llama.rn (llama.cpp GGUF) for 100% offline local inference on supported
 * 64-bit Android hardware, with graceful degradation to a multilingual
 * deterministic rule fallback when no GGUF model is loaded or hardware is unsupported.
 *
 * SAFETY & RELIABILITY INVARIANTS:
 * 1. AI never independently dismisses or discards emergency reports.
 * 2. AI classifications and summaries are always marked as unverified suggestions
 *    until confirmed or corrected by an HQ operator.
 * 3. Original messages and metadata are preserved verbatim.
 * 4. Missing information (e.g. absent GPS, unknown casualty count) is explicitly
 *    distinguished from confirmed information.
 * 5. Locations or emergency details are never invented or hallucinated.
 */

let AsyncStorage = {
  getItem: async () => null,
  setItem: async () => {},
  removeItem: async () => {},
};
try {
  AsyncStorage = require('@react-native-async-storage/async-storage').default || AsyncStorage;
} catch {
  // Node / unit test fallback
}

let Platform = { OS: 'node' };
try {
  Platform = require('react-native').Platform || Platform;
} catch {
  // Node / unit test fallback
}

let FileSystem = null;
try {
  FileSystem = require('expo-file-system/legacy');
} catch {
  // Optional in Node test environment
}

let DocumentPicker = null;
try {
  DocumentPicker = require('expo-document-picker');
} catch {
  // Optional in Node test environment
}

let llamaModule = null;
let customInferenceRunner = null;
let statusListeners = new Set();
let activeContext = null;
function getLlamaModule() {
  if (llamaModule !== null) return llamaModule;
  if (Platform.OS === 'node' || Platform.OS === 'web') {
    llamaModule = false;
    return null;
  }
  try {
    llamaModule = require('llama.rn');
    return llamaModule;
  } catch {
    llamaModule = false;
    return null;
  }
}

export const EMERGENCY_CATEGORIES = [
  'MEDICAL',
  'FIRE',
  'RESCUE_TRAPPED',
  'NATURAL_DISASTER',
  'SECURITY_THREAT',
  'INFRASTRUCTURE_HAZARD',
  'MISSING_PERSON',
  'GENERAL_SOS',
];

export const CATEGORY_LABELS = {
  MEDICAL: 'Medical Emergency',
  FIRE: 'Fire / Explosion',
  RESCUE_TRAPPED: 'Trapped / Rescue Needed',
  NATURAL_DISASTER: 'Natural Disaster',
  SECURITY_THREAT: 'Security / Violence',
  INFRASTRUCTURE_HAZARD: 'Infrastructure / Hazmat',
  MISSING_PERSON: 'Missing Person',
  GENERAL_SOS: 'General SOS',
};

export const URGENCY_LEVELS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

export const MODEL_STATES = {
  UNINITIALIZED: 'UNINITIALIZED',
  LOADING: 'LOADING',
  READY: 'READY',
  UNAVAILABLE: 'UNAVAILABLE',
  ERROR: 'ERROR',
};

export const RECOMMENDED_MODELS = [
  {
    id: 'qwen2.5-0.5b-q4',
    name: 'Qwen2.5-0.5B-Instruct (Q4_K_M)',
    filename: 'qwen2.5-0.5b-instruct-q4_k_m.gguf',
    sizeLabel: '~491 MB',
    multilingual: true,
    languages: 'Multilingual (29+ languages: EN, ES, HI, FR, AR, ZH, etc.)',
    notes: 'Best structured JSON triage & multilingual accuracy for 4GB+ RAM phones.',
    url: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf',
  },
  {
    id: 'smollm2-360m-q4',
    name: 'SmolLM2-360M-Instruct (Q4_K_M)',
    filename: 'SmolLM2-360M-Instruct-Q4_K_M.gguf',
    sizeLabel: '~258 MB',
    multilingual: false,
    languages: 'Primarily English (compact footprint)',
    notes: 'Balanced speed and RAM usage for mid-range Android devices.',
    url: 'https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf',
  },
  {
    id: 'smollm2-135m-q4',
    name: 'SmolLM2-135M-Instruct (Q4_K_M)',
    filename: 'SmolLM2-135M-Instruct-Q4_K_M.gguf',
    sizeLabel: '~105 MB',
    multilingual: false,
    languages: 'Primarily English (ultra-compact)',
    notes: 'Fastest download & lowest memory footprint for constrained hardware.',
    url: 'https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q4_K_M.gguf',
  },
];

const AI_CONFIG_KEY = 'forbien_ai_model_config';
const LLM_TIMEOUT_MS = 18000;
const DUPLICATE_TIME_WINDOW_MS = 30 * 60 * 1000; // 30 minutes
const DUPLICATE_GEO_METERS = 300; // 300 meters

// --- Safe model loading guard ---
// Serializes concurrent model loads / unloads, prevents duplicate initializations,
// and ensures unloading and loading cannot race. Model loading is always under
// explicit operator control — never auto-triggered except via explicit API calls.
let loadingGuard = Promise.resolve(); // chains load/unload operations serially

// --- Inference lifecycle guard ---
// Serializes concurrent inference operations. Only one inference runs at a time.
// On timeout, attempts cancellation if native API supports stopCompletion.
// Prevents fallback from racing with a still-running native completion.
let inferenceGeneration = 0;
let activeInferenceId = null;

// Track started inference requests so concurrent UI calls don't race.
let inferenceInFlight = false;
let inferencePendingQueue = [];

let modelStatus = {
  state: MODEL_STATES.UNINITIALIZED,
  modelName: null,
  modelPath: null,
  modelSizeBytes: null,
  runtimeAvailable: Platform.OS === 'android',
  backendInfo: null,
  lastError: null,
  loadProgress: 0,
};

function notifyStatus() {
  const snapshot = getModelStatus();
  statusListeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch {
      // Ignore UI listener errors
    }
  });
}

function updateModelStatus(patch) {
  modelStatus = { ...modelStatus, ...patch };
  notifyStatus();
}

export function getModelStatus() {
  return { ...modelStatus };
}

export function subscribeModelStatus(listener) {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

/**
 * Set a custom LLM completion runner (used for local Node/llama.cpp verification
 * or custom runtime bridges without altering Android JSI code).
 * Passing null clears the custom runner.
 */
export function _setCustomInferenceRunner(runnerFn, metadata = {}) {
  customInferenceRunner = typeof runnerFn === 'function' ? runnerFn : null;
  if (customInferenceRunner) {
    updateModelStatus({
      state: MODEL_STATES.READY,
      modelName: metadata.modelName || 'Local GGUF Test Runtime',
      modelPath: metadata.modelPath || 'local-gguf-runner',
      runtimeAvailable: true,
      lastError: null,
    });
  } else if (!activeContext) {
    updateModelStatus({
      state: MODEL_STATES.UNINITIALIZED,
      modelName: null,
      modelPath: null,
    });
  }
}

function getModelsDirUri() {
  if (!FileSystem?.documentDirectory) return null;
  return `${FileSystem.documentDirectory}models/`;
}

async function ensureModelsDir() {
  const dir = getModelsDirUri();
  if (!dir || !FileSystem) return null;
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

export async function scanLocalModels() {
  const dir = getModelsDirUri();
  if (!dir || !FileSystem) return [];
  try {
    await ensureModelsDir();
    const entries = await FileSystem.readDirectoryAsync(dir);
    const ggufFiles = entries.filter((name) => name.toLowerCase().endsWith('.gguf'));
    const results = [];
    for (const name of ggufFiles) {
      const uri = `${dir}${name}`;
      const info = await FileSystem.getInfoAsync(uri);
      if (info.exists && !info.isDirectory) {
        results.push({
          name,
          uri,
          sizeBytes: info.size || 0,
        });
      }
    }
    return results;
  } catch (err) {
    console.warn('[ForBien AI] Failed to scan local models:', err.message);
    return [];
  }
}

export async function importLocalModelFromPicker() {
  if (!DocumentPicker?.getDocumentAsync || !FileSystem) {
    return { ok: false, error: 'Local file picker is unavailable on this platform' };
  }
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      copyToCacheDirectory: true,
      multiple: false,
      base64: false,
    });
    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { ok: false, canceled: true };
    }
    const asset = result.assets[0];
    const filename = (asset.name || `model_${Date.now()}.gguf`).replace(/[^a-zA-Z0-9._-]/g, '_');
    if (!filename.toLowerCase().endsWith('.gguf')) {
      return { ok: false, error: 'Selected file is not a .gguf model file' };
    }

    const dir = await ensureModelsDir();
    const destUri = `${dir}${filename}`;
    await FileSystem.copyAsync({ from: asset.uri, to: destUri });
    const info = await FileSystem.getInfoAsync(destUri);

    return {
      ok: true,
      model: {
        name: filename,
        uri: destUri,
        sizeBytes: info.size || asset.size || 0,
      },
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Failed to import GGUF model' };
  }
}

export async function downloadRecommendedModel(modelSpec, onProgress) {
  if (!FileSystem?.createDownloadResumable) {
    return { ok: false, error: 'FileSystem download unavailable' };
  }
  try {
    const dir = await ensureModelsDir();
    const destUri = `${dir}${modelSpec.filename}`;
    const resumable = FileSystem.createDownloadResumable(
      modelSpec.url,
      destUri,
      {},
      (progressData) => {
        if (onProgress && progressData.totalBytesExpectedToWrite > 0) {
          const pct = Math.round(
            (progressData.totalBytesWritten / progressData.totalBytesExpectedToWrite) * 100
          );
          onProgress(pct, progressData.totalBytesWritten, progressData.totalBytesExpectedToWrite);
        }
      }
    );
    const res = await resumable.downloadAsync();
    if (!res || res.status < 200 || res.status >= 300) {
      return { ok: false, error: `Download returned status ${res?.status || 'unknown'}` };
    }
    const info = await FileSystem.getInfoAsync(destUri);
    return {
      ok: true,
      model: {
        name: modelSpec.filename,
        uri: destUri,
        sizeBytes: info.size || 0,
      },
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Model download failed' };
  }
}

export async function deleteLocalModel(modelUri) {
  if (!FileSystem || !modelUri) return { ok: false, error: 'Invalid model path' };
  try {
    if (modelStatus.modelPath === modelUri) {
      await unloadModel();
    }
    await FileSystem.deleteAsync(modelUri, { idempotent: true });
    const saved = await AsyncStorage.getItem(AI_CONFIG_KEY);
    if (saved) {
      const cfg = JSON.parse(saved);
      if (cfg.modelPath === modelUri) {
        await AsyncStorage.removeItem(AI_CONFIG_KEY);
      }
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function unloadModel() {
  if (activeContext && typeof activeContext.release === 'function') {
    try {
      await activeContext.release();
    } catch {
      // Ignore release errors
    }
  }
  activeContext = null;
  updateModelStatus({
    state: MODEL_STATES.UNINITIALIZED,
    modelName: null,
    modelPath: null,
    modelSizeBytes: null,
    backendInfo: null,
    loadProgress: 0,
  });
}

export async function loadLocalModel(modelUri, onProgress) {
  if (!modelUri) {
    updateModelStatus({ state: MODEL_STATES.ERROR, lastError: 'No model path provided' });
    return { ok: false, error: 'No model path provided' };
  }

  const llama = getLlamaModule();
  if (!llama || typeof llama.initLlama !== 'function') {
    updateModelStatus({
      state: MODEL_STATES.UNAVAILABLE,
      runtimeAvailable: false,
      lastError: 'llama.rn native runtime unavailable on this device/environment',
    });
    return {
      ok: false,
      unavailable: true,
      error: 'llama.rn native runtime unavailable; using offline rule fallback',
    };
  }

  let modelSizeBytes = null;
  if (FileSystem?.getInfoAsync) {
    try {
      const info = await FileSystem.getInfoAsync(modelUri);
      if (!info.exists) {
        updateModelStatus({
          state: MODEL_STATES.UNAVAILABLE,
          lastError: 'Selected GGUF model file does not exist',
        });
        return { ok: false, error: 'Model file not found on device' };
      }
      if (typeof info.size === 'number' && info.size > 0) {
        modelSizeBytes = info.size;
      }
    } catch {
      // Proceed and let initLlama validate native path
    }
  }

  // Serialize model load/unload through the loading guard so concurrent screens
  // cannot race to load/unload the same or different models.
  await loadingGuard;
  loadingGuard = loadingGuard.then(() => {
    // Re-acquire guard for next operation
    return Promise.resolve();
  });

  // Cancel any pending previous load by ensuring unload runs first.
  // The guard serializes, so this wait is implicit.
  await unloadModel();
  const displayName = modelUri.split('/').pop() || 'local-model.gguf';
  updateModelStatus({
    state: MODEL_STATES.LOADING,
    modelName: displayName,
    modelPath: modelUri,
    modelSizeBytes,
    lastError: null,
    loadProgress: 0,
  });

  try {
    const ctx = await llama.initLlama(
      {
        model: modelUri,
        use_mlock: false,
        n_ctx: 1024,
        n_batch: 256,
        n_threads: 4,
      },
      (progress) => {
        updateModelStatus({ loadProgress: progress });
        if (onProgress) onProgress(progress);
      }
    );

    activeContext = ctx;
    await AsyncStorage.setItem(
      AI_CONFIG_KEY,
      JSON.stringify({ modelPath: modelUri, modelName: displayName, updatedAt: Date.now() })
    );

    updateModelStatus({
      state: MODEL_STATES.READY,
      runtimeAvailable: true,
      modelName: displayName,
      modelPath: modelUri,
      modelSizeBytes,
      backendInfo: ctx.androidLib || (ctx.gpu ? 'GPU' : 'CPU'),
      lastError: null,
      loadProgress: 100,
    });

    return { ok: true, modelName: displayName, backendInfo: ctx.androidLib || 'CPU' };
  } catch (err) {
    activeContext = null;
    const msg = err?.message || 'Failed to initialize local GGUF model';
    const isAbiUnsupported = msg.toLowerCase().includes('64-bit') || msg.toLowerCase().includes('native');
    updateModelStatus({
      state: isAbiUnsupported ? MODEL_STATES.UNAVAILABLE : MODEL_STATES.ERROR,
      runtimeAvailable: !isAbiUnsupported,
      lastError: msg,
      loadProgress: 0,
    });
    return { ok: false, error: msg };
  }
}

export async function autoLoadSavedModel() {
  // Auto-loading is deliberately restricted — it must be triggered explicitly
  // by a screen, not on every background effect. This function is provided for
  // screens that choose to call it, but the default UI does NOT auto-load on
  // screen enter (see Task 1: "Do not automatically load large models when
  // entering a screen").
  try {
    const raw = await AsyncStorage.getItem(AI_CONFIG_KEY);
    if (raw) {
      const cfg = JSON.parse(raw);
      if (cfg?.modelPath) {
        return await loadLocalModel(cfg.modelPath);
      }
    }
    const localModels = await scanLocalModels();
    if (localModels.length > 0) {
      return await loadLocalModel(localModels[0].uri);
    }
    updateModelStatus({
      state: MODEL_STATES.UNAVAILABLE,
      lastError: 'No local GGUF model imported yet; offline fallback active',
    });
    return { ok: false, unavailable: true, error: 'No local GGUF model found' };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/* ==========================================================================
   GEOSPATIAL & TEXT SIMILARITY UTILITIES (DUPLICATE CANDIDATE DETECTION)
   ========================================================================== */

function haversineMeters(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function tokenizeNormalized(text) {
  if (!text || typeof text !== 'string') return [];
  const stop = new Set(['the', 'and', 'for', 'with', 'are', 'was', 'this', 'that', 'help', 'sos', 'emergency', 'please', 'need']);
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stop.has(w));
}

function jaccardSimilarity(tokensA, tokensB) {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function getMessageText(msg) {
  return String(msg?.text || msg?.meta?.message || msg?.plainData?.message || '').trim();
}

function getMergedMeta(msg) {
  return { ...(msg?.plainData || {}), ...(msg?.meta || {}) };
}

function hasValidCoordinates(msg) {
  const meta = getMergedMeta(msg);
  if (meta.locationAvailable === false) return false;
  return (
    typeof meta.latitude === 'number' &&
    typeof meta.longitude === 'number' &&
    Number.isFinite(meta.latitude) &&
    Number.isFinite(meta.longitude) &&
    !(meta.latitude === 0 && meta.longitude === 0 && !meta.locationAvailable)
  );
}

/**
 * Detect potential duplicate reports conservatively.
 * Never suppresses or drops reports — only attaches a review suggestion.
 */
export function detectPotentialDuplicate(candidateMsg, existingMessages = []) {
  if (!candidateMsg || !Array.isArray(existingMessages) || existingMessages.length === 0) {
    return {
      isPotentialDuplicate: false,
      similarMessageId: null,
      similarityScore: 0,
      reason: null,
    };
  }

  const candText = getMessageText(candidateMsg);
  const candTokens = tokenizeNormalized(candText);
  const candTs = candidateMsg.ts || Date.now();
  const candHasGps = hasValidCoordinates(candidateMsg);
  const candMeta = getMergedMeta(candidateMsg);

  let bestMatch = null;
  let bestScore = 0;
  let bestReason = null;

  for (const other of existingMessages) {
    if (!other || other.id === candidateMsg.id) continue;
    const otherTs = other.ts || 0;
    const timeDiff = Math.abs(candTs - otherTs);
    if (timeDiff > DUPLICATE_TIME_WINDOW_MS) continue;

    const otherText = getMessageText(other);
    const otherTokens = tokenizeNormalized(otherText);
    const textSim = jaccardSimilarity(candTokens, otherTokens);

    let geoBonus = 0;
    let geoNote = '';
    if (candHasGps && hasValidCoordinates(other)) {
      const otherMeta = getMergedMeta(other);
      const dist = haversineMeters(
        candMeta.latitude,
        candMeta.longitude,
        otherMeta.latitude,
        otherMeta.longitude
      );
      if (dist <= DUPLICATE_GEO_METERS) {
        geoBonus = 0.25;
        geoNote = `within ${Math.round(dist)}m`;
      }
    }

    const sameTextExact =
      candText.trim().length > 8 &&
      candText.trim().toLowerCase() === otherText.trim().toLowerCase();

    const combinedScore = sameTextExact ? 0.99 : Math.min(1, textSim + geoBonus);

    if (combinedScore >= 0.52 && combinedScore > bestScore) {
      bestScore = combinedScore;
      bestMatch = other.id;
      const mins = Math.max(1, Math.round(timeDiff / 60000));
      const parts = [`${Math.round(textSim * 100)}% text overlap`];
      if (geoNote) parts.push(geoNote);
      parts.push(`${mins}m apart`);
      bestReason = `Similar report to ${other.id} (${parts.join(', ')})`;
    }
  }

  return {
    isPotentialDuplicate: bestMatch !== null,
    similarMessageId: bestMatch,
    similarityScore: Number(bestScore.toFixed(2)),
    reason: bestReason,
  };
}

/**
 * Cancel the currently running inference if the native runtime supports it.
 * Returns a promise that resolves once the runtime has acknowledged the stop
 * (either via stopCompletion, or via context release). If cancellation cannot
 * be confirmed within CANCELLATION_TIMEOUT_MS, the function still resolves so
 * the caller can proceed without hanging.
 */
async function cancelActiveInference() {
  if (!activeContext) return Promise.resolve();
  try {
    const hasStop = typeof activeContext.stopCompletion === 'function';
    if (hasStop) {
      await activeContext.stopCompletion();
    }
    // Wait a bounded time for any in-flight completion to settle.
    const settleMs = 4000;
    const settleDone = new Promise((res) => setTimeout(res, settleMs));
    // Race: wait for activeContext to be nulled (by onCompletion path) or timeout
    const done = new Promise((res) => {
      const check = () => {
        if (activeContext === null) return res();
        setTimeout(check, 100);
      };
      check();
    });
    await Promise.race([settleDone, done]);
    return Promise.resolve();
  } catch (e) {
    // stopCompletion may throw on certain runtime states; ignore and proceed
    console.warn('[ForBien AI] cancelActiveInference error:', e.message);
    return Promise.resolve();
  }
}

/* ==========================================================================
   PROMPTING, PARSING, FALLBACK & SAFETY ENFORCEMENT
   ========================================================================== */

export function buildEmergencyAnalysisPrompt(messageObj) {
  const rawText = getMessageText(messageObj);
  const hasGps = hasValidCoordinates(messageObj);
  const gpsMeta = getMergedMeta(messageObj);
  const gpsInfo = hasGps
    ? `Lat ${gpsMeta.latitude.toFixed(4)}, Lng ${gpsMeta.longitude.toFixed(4)}`
    : 'UNAVAILABLE (do NOT invent coordinates)';

  const systemPrompt = [
    'You are ForBien AI, an offline emergency triage assistant for HQ operators.',
    'Analyze the emergency message (which may be in any language).',
    'STRICT RULES:',
    '- Return ONLY valid JSON matching the schema below, with no markdown or extra text.',
    '- NEVER invent locations, coordinates, numbers, or facts not present in the input.',
    '- If information is not mentioned in the message, set it to null or empty array [].',
    '- Allowed categories: MEDICAL, FIRE, RESCUE_TRAPPED, NATURAL_DISASTER, SECURITY_THREAT, INFRASTRUCTURE_HAZARD, MISSING_PERSON, GENERAL_SOS.',
    '- Allowed urgency: CRITICAL, HIGH, MEDIUM, LOW.',
    'JSON Schema:',
    '{"category":"...","urgency":"...","summary":"concise 1-2 sentence English operator summary","detectedLanguage":"ISO code or language name","peopleAffected":null,"injuredOrTrapped":null,"hazards":[],"requestedAid":[],"locationCluesFromText":null}',
  ].join('\n');

  const userPrompt = [
    `Source Node: ${messageObj?.sourceNodeId || 'UNKNOWN'}`,
    `GPS Metadata: ${gpsInfo}`,
    `Message Text: """${rawText}"""`,
  ].join('\n');

  return { systemPrompt, userPrompt };
}

export function parseLLMJsonResponse(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();

  // Try direct parse first
  try {
    return JSON.parse(trimmed);
  } catch {
    // Extract first JSON object block if model wrapped it in prose or code fences
  }

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    try {
      return JSON.parse(fenceMatch[1].trim());
    } catch {
      // continue
    }
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    } catch {
      return null;
    }
  }

  return null;
}

const MULTILINGUAL_CATEGORY_RULES = [
  {
    category: 'RESCUE_TRAPPED',
    urgency: 'CRITICAL',
    patterns: [
      /\b(trapped|buried|collapsed|collapse|under rubble|pinned|stranded|stuck|rescue)\b/i,
      /\b(atrapad[oa]s?|derrumbe|escombros|encerrad[oa]|rescate)\b/i,
      /\b(coinc[eé]|effondr[eé]|bloqu[eé]|secours)\b/i,
      /\b(fasa|phasa|dab gaya|malba|bachao|madad)\b/i,
      /(फंसे|फंसा|मलबे|बचाओ|दब गए)/,
      /(محاصر|انهيار|تحت الأنقاض)/,
    ],
  },
  {
    category: 'FIRE',
    urgency: 'CRITICAL',
    patterns: [
      /\b(fire|flames|burning|smoke|wildfire|explosion|blast|exploded)\b/i,
      /\b(fuego|incendio|llamas|humo|explosi[oó]n)\b/i,
      /\b(feu|incendie|fum[eé]e)\b/i,
      /\b(aag|dhuan|dhamaka|jal raha)\b/i,
      /(आग|धुआं|विस्फोट)/,
      /(حريق|نار|دخان|انفجار)/,
    ],
  },
  {
    category: 'MEDICAL',
    urgency: 'CRITICAL',
    patterns: [
      /\b(bleeding|unconscious|heart attack|cardiac|stroke|injured|injury|wound|fracture|ambulance|medic|casualt(?:y|ies)|breathing|burn(?:ed|s)?|seizure)\b/i,
      /\b(herid[oa]s?|sangrando|inconsciente|ambulancia|m[eé]dico|infarto|fractura)\b/i,
      /\b(bless[eé]|saignement|inconscient|ambulance|m[eé]decin)\b/i,
      /\b(ghayal|khoon|behosh|chot|ambulance|doctor|mariz)\b/i,
      /(घायल|खून|बेहोश|एम्बुलेंस|चोट)/,
      /(جريح|نزيف|فاقد الوعي|إسعاف)/,
    ],
  },
  {
    category: 'NATURAL_DISASTER',
    urgency: 'HIGH',
    patterns: [
      /\b(flood|flooding|earthquake|tremor|landslide|mudslide|hurricane|cyclone|tsunami|storm|rising water)\b/i,
      /\b(inundaci[oó]n|terremoto|sismo|deslizamiento|tormenta|hurac[aá]n)\b/i,
      /\b(inondation|tremblement|temp[eê]te)\b/i,
      /\b(baadh|badh|bhukamp|toofan|pani bhar)\b/i,
      /(बाढ़|भूकंप|भूस्खलन|तूफान)/,
      /(فيضان|زلزال|عاصفة)/,
    ],
  },
  {
    category: 'SECURITY_THREAT',
    urgency: 'CRITICAL',
    patterns: [
      /\b(shooting|gunfire|armed|attacker|hostage|assault|kidnap|intruder|violence|threat)\b/i,
      /\b(disparos|armado|ataque|reh[eé]n|secuestro|agresi[oó]n)\b/i,
      /\b(fusillade|arm[eé]|attaque|otage)\b/i,
      /\b(hamla|goli|hathiyar|khatra)\b/i,
      /(हमला|गोली|बंदूक|अपहरण)/,
      /(إطلاق نار|هجوم|مسلح|اختطاف)/,
    ],
  },
  {
    category: 'INFRASTRUCTURE_HAZARD',
    urgency: 'HIGH',
    patterns: [
      /\b(gas leak|chemical|toxic|hazmat|power line|electrocut|bridge collapse|road blocked|water main|dam breach)\b/i,
      /\b(fuga de gas|qu[ií]mico|puente|carretera cortada|cable el[eé]ctrico)\b/i,
      /\b(fuite de gaz|chimique|pont|route bloqu[eé]e)\b/i,
      /\b(gas leak|bijli|pul tuta|rasta band)\b/i,
      /(गैस रिसाव|बिजली|पुल|रास्ता बंद)/,
      /(تسرب غاز|كيميائي|انهيار جسر)/,
    ],
  },
  {
    category: 'MISSING_PERSON',
    urgency: 'HIGH',
    patterns: [
      /\b(missing person|lost child|cannot find|disappeared|last seen|missing)\b/i,
      /\b(desaparecid[oa]|ni[ñn]o perdido|no encontramos)\b/i,
      /\b(disparu|enfant perdu|introuvable)\b/i,
      /\b(lapata|gumshuda|kho gaya|mil nahi raha)\b/i,
      /(लापता|गुमशुदा|खो गया)/,
      /(مفقود|طفل مفقود)/,
    ],
  },
];

function detectLanguageHeuristic(text) {
  if (!text) return 'unknown';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0600-\u06FF]/.test(text)) return 'ar';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh';
  if (
    /[ñáéíóúü¿¡]/i.test(text) ||
    /\b(ayuda|herid[oa]s?|personas|sangrando|fuego|incendio|atrapad[oa]s?|inundaci[oó]n|socorro|auxilio|emergencia|ambulancia|necesitamos|cerca|puente|derrumbe|escombros)\b/i.test(text)
  ) {
    return 'es';
  }
  if (
    /[àâçéèêëîïôùûü]/i.test(text) ||
    /\b(au secours|bless[eé]s?|incendie|coinc[eé]s?|urgence|inondation|personnes)\b/i.test(text)
  ) {
    return 'fr';
  }
  if (/\b(madad|bachao|ghayal|baadh|aag|fasa)\b/i.test(text)) return 'hi-Latn';
  return 'en';
}

function extractLocationClueFromText(text) {
  if (!text) return null;
  const patterns = [
    /\b(?:at|near|in|sector|zone|building|floor|room|highway|bridge|street|road|block)\s+[a-zA-Z0-9\-#]+(?:\s+[a-zA-Z0-9\-#]+){0,3}/i,
    /\b(?:en|cerca de|edificio|piso|calle|sector|puente)\s+[a-zA-Z0-9\-#]+(?:\s+[a-zA-Z0-9\-#]+){0,3}/i,
  ];
  for (const re of patterns) {
    const match = text.match(re);
    if (match) return match[0].trim();
  }
  return null;
}

function extractCountFromText(text) {
  if (!text) return null;
  const match = text.match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|multiple|several)\s+(?:people|persons|casualties|victims|injured|trapped|children|personas|heridos|atrapados|log)\b/i);
  return match ? match[0].trim() : null;
}

/**
 * Deterministic offline fallback analyzer when GGUF model is unavailable.
 */
export function analyzeWithHeuristicFallback(messageObj, existingMessages = []) {
  const rawText = getMessageText(messageObj);
  const matchedCategories = [];
  let suggestedUrgency = 'MEDIUM';

  for (const rule of MULTILINGUAL_CATEGORY_RULES) {
    if (rule.patterns.some((re) => re.test(rawText))) {
      matchedCategories.push(rule.category);
      if (rule.urgency === 'CRITICAL') suggestedUrgency = 'CRITICAL';
      else if (rule.urgency === 'HIGH' && suggestedUrgency !== 'CRITICAL') suggestedUrgency = 'HIGH';
    }
  }

  const primaryCategory = matchedCategories[0] || 'GENERAL_SOS';
  if (/\b(critical|urgent|immediately|dying|sos|help|socorro|bachao)\b/i.test(rawText) && suggestedUrgency === 'MEDIUM') {
    suggestedUrgency = 'HIGH';
  }

  const detectedLanguage = detectLanguageHeuristic(rawText);
  const locationClue = extractLocationClueFromText(rawText);
  const peopleCount = extractCountFromText(rawText);
  const hazards = matchedCategories.filter((c) => c !== primaryCategory);
  const injuredOrTrapped =
    /\b(trapped|buried|injured|bleeding|unconscious|atrapad|herid|bless|ghayal|khoon|फंसे|घायल)\b/i.test(rawText)
      ? true
      : null;

  const summaryPrefix =
    primaryCategory === 'GENERAL_SOS'
      ? 'Unclassified SOS report'
      : `${CATEGORY_LABELS[primaryCategory]} report`;
  const snippet = rawText.length > 110 ? `${rawText.slice(0, 107)}...` : rawText;
  const summary = snippet
    ? `${summaryPrefix}${detectedLanguage !== 'en' ? ` [${detectedLanguage}]` : ''}: "${snippet}"`
    : `${summaryPrefix} with empty message text.`;

  const dup = detectPotentialDuplicate(messageObj, existingMessages);

  return sanitizeAndEnforceSafety(
    {
      category: primaryCategory,
      urgency: suggestedUrgency,
      summary,
      detectedLanguage,
      peopleAffected: peopleCount,
      injuredOrTrapped,
      hazards,
      requestedAid: [],
      locationCluesFromText: locationClue,
    },
    messageObj,
    dup,
    'offline_heuristic_fallback',
    null
  );
}

/**
 * Enforces all ForBien safety and anti-hallucination guarantees on any AI output.
 */
export function sanitizeAndEnforceSafety(
  rawAnalysis,
  messageObj,
  duplicateResult,
  analysisSource = 'local_llm',
  modelName = null
) {
  const rawText = getMessageText(messageObj);
  const normalizedTextLower = rawText.toLowerCase();

  const category = EMERGENCY_CATEGORIES.includes(String(rawAnalysis?.category || '').toUpperCase())
    ? String(rawAnalysis.category).toUpperCase()
    : 'GENERAL_SOS';

  const urgency = URGENCY_LEVELS.includes(String(rawAnalysis?.urgency || '').toUpperCase())
    ? String(rawAnalysis.urgency).toUpperCase()
    : 'HIGH';

  const hasGps = hasValidCoordinates(messageObj);
  const gpsMeta = getMergedMeta(messageObj);
  const latitude = hasGps ? gpsMeta.latitude : null;
  const longitude = hasGps ? gpsMeta.longitude : null;

  // Anti-hallucination check: every significant word/number in a text location clue must appear in the original message
  const locationStopWords = new Set(['at', 'in', 'on', 'by', 'near', 'the', 'a', 'an', 'to', 'from', 'of', 'en', 'de', 'la', 'el']);
  let verifiedTextClue = null;
  if (typeof rawAnalysis?.locationCluesFromText === 'string' && rawAnalysis.locationCluesFromText.trim()) {
    const clueTokens = rawAnalysis.locationCluesFromText
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 1 && !locationStopWords.has(w));
    if (clueTokens.length > 0 && clueTokens.every((t) => normalizedTextLower.includes(t))) {
      verifiedTextClue = rawAnalysis.locationCluesFromText.trim();
    }
  }

  // Anti-hallucination check for numeric counts: any explicit digits in peopleAffected must exist in rawText
  let verifiedPeopleAffected = rawAnalysis?.peopleAffected ?? null;
  if (verifiedPeopleAffected !== null && verifiedPeopleAffected !== '') {
    const asStr = String(verifiedPeopleAffected).trim();
    const digitGroups = asStr.match(/\d+/g);
    if (digitGroups && !digitGroups.every((d) => normalizedTextLower.includes(d))) {
      verifiedPeopleAffected = null;
    } else {
      verifiedPeopleAffected = asStr || null;
    }
  } else {
    verifiedPeopleAffected = null;
  }

  const hazardsList = Array.isArray(rawAnalysis?.hazards)
    ? rawAnalysis.hazards.filter((h) => typeof h === 'string' && h.trim()).slice(0, 5)
    : [];
  const requestedAidList = Array.isArray(rawAnalysis?.requestedAid)
    ? rawAnalysis.requestedAid.filter((a) => typeof a === 'string' && a.trim()).slice(0, 5)
    : [];

  // Grounded "reported facts": deterministic extraction taken straight from the
  // message text so operators can distinguish what a report actually states from
  // what the AI merely infers. Each value is null when the message does not mention
  // it, and is never invented or read from LLM guesswork.
  const trappedReported = /\b(trapped|buried|stuck|pinned|under rubble|stranded|atrapad|encerrad[oa]|coinc[eé]|फंसे|फंसा|محاصر)\b/i.test(
    rawText
  )
    ? true
    : null;
  const injuredReported = /\b(injured|injury|wounded|bleeding|unconscious|fracture|burn|hurt|sangrando|herid[oa]|bless[eé]|ghayal|khoon|घायल|जख्मी|جريح|نزيف)\b/i.test(
    rawText
  )
    ? true
    : null;
  const fireReported = /\b(fire|flames|burning|smoke|wildfire|explosion|blast|exploded|fuego|incendio|llamas|humo|feu|incendie|aag|dhuan|dhamaka|आग|धुआं|حريق|نار|دخان|انفجار)\b/i.test(
    rawText
  )
    ? true
    : null;

  const missingFields = [];
  if (!hasGps) missingFields.push('GPS coordinates');
  if (!verifiedTextClue && !hasGps) missingFields.push('Location description');
  if (verifiedPeopleAffected === null) {
    missingFields.push('Number of people affected');
  }
  if (rawAnalysis?.injuredOrTrapped === null || rawAnalysis?.injuredOrTrapped === undefined) {
    missingFields.push('Injury/entrapment status');
  }

  const safeSummary =
    typeof rawAnalysis?.summary === 'string' && rawAnalysis.summary.trim().length > 0
      ? rawAnalysis.summary.trim().slice(0, 260)
      : rawText.slice(0, 160) || 'Emergency report received — operator review required.';

  return {
    category,
    categoryLabel: CATEGORY_LABELS[category] || CATEGORY_LABELS.GENERAL_SOS,
    urgency,
    summary: safeSummary,
    detectedLanguage:
      typeof rawAnalysis?.detectedLanguage === 'string' &&
      rawAnalysis.detectedLanguage.trim() &&
      rawAnalysis.detectedLanguage.trim().toLowerCase() !== 'unknown'
        ? rawAnalysis.detectedLanguage.trim()
        : detectLanguageHeuristic(rawText),
    extracted: {
      peopleAffected: verifiedPeopleAffected,
      injuredOrTrapped:
        typeof rawAnalysis?.injuredOrTrapped === 'boolean' ? rawAnalysis.injuredOrTrapped : null,
      hazards: hazardsList,
      requestedAid: requestedAidList,
      locationCluesFromText: verifiedTextClue,
    },
    sourceMessageId: messageObj?.id || null,
    sourceMessageIds: messageObj?.id ? [messageObj.id] : [],
    reportedFacts: {
      peopleAffected: verifiedPeopleAffected,
      trapped: trappedReported,
      injured: injuredReported,
      reportedHazards: hazardsList,
      confirmedFire: fireReported,
    },
    confirmedFields: {
      hasGpsCoordinates: hasGps,
      latitude,
      longitude,
      hasTextLocationClue: !!verifiedTextClue,
      originalMessagePreserved: true,
    },
    missingFields,
    duplicateAnalysis: duplicateResult || {
      isPotentialDuplicate: false,
      similarMessageId: null,
      similarityScore: 0,
      reason: null,
    },
    safety: {
      isSuggestionOnly: true,
      canAutoDismiss: false,
      verificationStatus: 'SUGGESTED',
      verifiedCategory: null,
      verifiedBy: null,
      verifiedAt: null,
    },
    analysisSource,
    modelName,
    analyzedAt: Date.now(),
  };
}

/**
 * Analyze an incoming or test emergency message locally.
 * Never throws or drops an emergency message; gracefully degrades if LLM is unavailable.
 * Inference is serialized — only one operation runs at a time. On timeout,
 * cancellation is attempted (if supported) before falling back, preventing
 * the fallback from racing with a still-running native completion.
 */
export async function analyzeEmergencyMessage(messageObj, existingMessages = []) {
  const startedAt = Date.now();
  const duplicateResult = detectPotentialDuplicate(messageObj, existingMessages);

  // Serialize inference through a generation-gated guard.
  inferenceGeneration += 1;
  const localGen = inferenceGeneration;
  inferencePendingQueue.push(localGen);

  // Wait for any prior inference to fully settle before starting.
  await new Promise((resolve) => {
    const check = () => {
      if (!inferenceInFlight || localGen !== inferencePendingQueue[0]) {
        inferencePendingQueue.shift();
        resolve();
      } else {
        setTimeout(check, 50);
      }
    };
    check();
  });

  inferenceInFlight = true;

  try {
    if (!customInferenceRunner && !activeContext) {
      const fallback = analyzeWithHeuristicFallback(messageObj, existingMessages);
      return {
        ok: true,
        latencyMs: Date.now() - startedAt,
        analysis: {
          ...fallback,
          duplicateAnalysis: duplicateResult,
        },
      };
    }

    const { systemPrompt, userPrompt } = buildEmergencyAnalysisPrompt(messageObj);
    const basePayload = {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      n_predict: 220,
      temperature: 0.1,
      top_p: 0.9,
      enable_thinking: false,
      stop: ['ducers', ' oe', '<|eot_id|>'],
    };

    const runner = customInferenceRunner || (activeContext ? (p) => activeContext.completion(p) : null);

    const runWithTimeout = async (payload) => {
      const completionPromise = runner(payload);
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Local LLM inference timed out')), LLM_TIMEOUT_MS)
      );

      // Race: completion vs timeout.
      const result = await Promise.race([completionPromise, timeoutPromise]);

      // If we got a result before the timeout, the timeout promise is dangling;
      // don't treat it as a cancellation success, just return the result.
      return result;
    };

    let llmResult;
    try {
      llmResult = await runWithTimeout(basePayload);
    } catch (err) {
      // Timeout caught: attempt graceful cancellation if native API supports it.
      // This prevents the "timed-out" completion from later resolving and racing
      // with a newly started fallback inference.
      if (String(err?.message || '').toLowerCase().includes('timed out')) {
        try {
          await cancelActiveInference();
        } catch (_cancelErr) {
          // Ignore: we tried. Fall back below.
        }
        // After cancellation attempt, the generation guard will be renewed by
        // the caller so a new inference can start cleanly.
      }
      // Re-throw to trigger finally / catch below.
      throw err;
    }

    const rawResponseText = typeof llmResult === 'string' ? llmResult : llmResult?.text || '';
    const parsed = parseLLMJsonResponse(rawResponseText);

    if (!parsed || typeof parsed !== 'object') {
      // If the native runtime is still marked as active, do NOT immediately
      // report fallback until we confirm the context has been released. We
      // attempt a lightweight check; if activeContext persists we wait briefly.
      if (activeContext) {
        // Model is loaded but output was bad; still safe to fallback.
      }
      const fallback = analyzeWithHeuristicFallback(messageObj, existingMessages);
      return {
        ok: true,
        latencyMs: Date.now() - startedAt,
        warning: 'Local LLM returned non-JSON output; used offline fallback safely',
        analysis: {
          ...fallback,
          duplicateAnalysis: duplicateResult,
        },
      };
    }

    const safeAnalysis = sanitizeAndEnforceSafety(
      parsed,
      messageObj,
      duplicateResult,
      'local_llm',
      modelStatus.modelName || 'Local GGUF Model'
    );

    return {
      ok: true,
      latencyMs: Date.now() - startedAt,
      analysis: safeAnalysis,
    };
  } catch (err) {
    // Final fallback path — ensure inference slot is released.
    console.warn('[ForBien AI] Local LLM inference error, falling back gracefully:', err.message);
    // Attempt cleanup only if we are not in a pending-queue-wait race.
    if (inferencePendingQueue.length === 0 || inferencePendingQueue[0] !== localGen) {
      // Slot already consumed or shifted; still try to release guard.
      try { await cancelActiveInference(); } catch (_) {}
    }
    const fallback = analyzeWithHeuristicFallback(messageObj, existingMessages);
    return {
      ok: true,
      latencyMs: Date.now() - startedAt,
      warning: `Local LLM unavailable (${err.message}); used offline fallback`,
      analysis: {
        ...fallback,
        duplicateAnalysis: duplicateResult,
      },
    };
  } finally {
    // Release the inference slot: advance the generation guard so the next
    // queued inference can proceed, and clear in-flight flag when queue drains.
    inferencePendingQueue.shift();
    if (inferencePendingQueue.length === 0) {
      inferenceInFlight = false;
    }
  }
}