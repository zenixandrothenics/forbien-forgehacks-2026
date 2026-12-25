/**
 * HQ Intelligence Triage & Operator Verification Store
 *
 * Persists AI triage suggestions alongside HQ operator verifications and
 * message processing status without modifying underlying BLE mesh packets
 * or discarding original emergency messages.
 */

import {
  analyzeEmergencyMessage,
  EMERGENCY_CATEGORIES,
} from './forbienAI.js';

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

export const PROCESSING_STATUSES = {
  NEW: 'NEW',
  ACKNOWLEDGED: 'ACKNOWLEDGED',
  DISPATCHED: 'DISPATCHED',
  RESOLVED: 'RESOLVED',
};

export const PROCESSING_STATUS_LABELS = {
  NEW: 'New · Unreviewed',
  ACKNOWLEDGED: 'Acknowledged',
  DISPATCHED: 'Units Dispatched',
  RESOLVED: 'Resolved',
};

const HQ_TRIAGE_STORAGE_KEY = 'forbien_hq_triage_records';

// In-memory cache so synchronous/test environments also stay consistent
let memoryCache = {};

export function _TEST_setAsyncStorage(mockStorage) {
  if (mockStorage) AsyncStorage = mockStorage;
}

export function _TEST_resetTriageCache() {
  memoryCache = {};
}

export async function loadTriageRecords() {
  try {
    const raw = await AsyncStorage.getItem(HQ_TRIAGE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        memoryCache = parsed;
        return { ...memoryCache };
      }
    }
  } catch (err) {
    console.warn('[HQ Triage] Failed to load triage records:', err.message);
  }
  return { ...memoryCache };
}

export async function saveTriageRecords(records) {
  memoryCache = { ...(records || {}) };
  try {
    await AsyncStorage.setItem(HQ_TRIAGE_STORAGE_KEY, JSON.stringify(memoryCache));
  } catch (err) {
    console.warn('[HQ Triage] Failed to save triage records:', err.message);
  }
}

export async function ensureTriageForMessages(messages = []) {
  const records = await loadTriageRecords();
  let changed = false;

  for (const msg of messages) {
    if (!msg || !msg.id) continue;
    if (!records[msg.id]) {
      const res = await analyzeEmergencyMessage(msg, messages);
      records[msg.id] = {
        messageId: msg.id,
        processingStatus: PROCESSING_STATUSES.NEW,
        analysis: res.analysis,
        latencyMs: res.latencyMs,
        warning: res.warning || null,
        verification: {
          status: 'SUGGESTED',
          finalCategory: null,
          operatorNote: '',
          verifiedBy: null,
          verifiedAt: null,
        },
        updatedAt: Date.now(),
      };
      changed = true;
    }
  }

  if (changed) {
    await saveTriageRecords(records);
  }
  return records;
}

export async function reanalyzeMessageWithAI(message, allMessages = []) {
  if (!message || !message.id) return null;
  const records = await loadTriageRecords();
  const existing = records[message.id];
  const res = await analyzeEmergencyMessage(message, allMessages);

  records[message.id] = {
    messageId: message.id,
    processingStatus: existing?.processingStatus || PROCESSING_STATUSES.NEW,
    analysis: res.analysis,
    latencyMs: res.latencyMs,
    warning: res.warning || null,
    verification: existing?.verification || {
      status: 'SUGGESTED',
      finalCategory: null,
      operatorNote: '',
      verifiedBy: null,
      verifiedAt: null,
    },
    updatedAt: Date.now(),
  };

  await saveTriageRecords(records);
  return records[message.id];
}

export async function confirmAIClassification(messageId, operatorNote = '') {
  const records = await loadTriageRecords();
  const rec = records[messageId];
  if (!rec) return null;

  const suggestedCat = rec.analysis?.category || 'GENERAL_SOS';
  const nextStatus =
    rec.processingStatus === PROCESSING_STATUSES.NEW
      ? PROCESSING_STATUSES.ACKNOWLEDGED
      : rec.processingStatus;

  const updated = {
    ...rec,
    processingStatus: nextStatus,
    analysis: {
      ...rec.analysis,
      safety: {
        ...(rec.analysis?.safety || {}),
        isSuggestionOnly: false,
        canAutoDismiss: false,
        verificationStatus: 'CONFIRMED',
        verifiedCategory: suggestedCat,
        verifiedBy: 'HQ-OPERATOR',
        verifiedAt: Date.now(),
      },
    },
    verification: {
      status: 'CONFIRMED',
      finalCategory: suggestedCat,
      operatorNote: String(operatorNote || rec.verification?.operatorNote || '').trim(),
      verifiedBy: 'HQ-OPERATOR',
      verifiedAt: Date.now(),
    },
    updatedAt: Date.now(),
  };

  records[messageId] = updated;
  await saveTriageRecords(records);
  return updated;
}

export async function correctAIClassification(messageId, correctedCategory, operatorNote = '') {
  if (!EMERGENCY_CATEGORIES.includes(correctedCategory)) {
    throw new Error(`Invalid category: ${correctedCategory}`);
  }
  const records = await loadTriageRecords();
  const rec = records[messageId];
  if (!rec) return null;

  const nextStatus =
    rec.processingStatus === PROCESSING_STATUSES.NEW
      ? PROCESSING_STATUSES.ACKNOWLEDGED
      : rec.processingStatus;

  const updated = {
    ...rec,
    processingStatus: nextStatus,
    analysis: {
      ...rec.analysis,
      safety: {
        ...(rec.analysis?.safety || {}),
        isSuggestionOnly: false,
        canAutoDismiss: false,
        verificationStatus: 'CORRECTED',
        verifiedCategory: correctedCategory,
        verifiedBy: 'HQ-OPERATOR',
        verifiedAt: Date.now(),
      },
    },
    verification: {
      status: 'CORRECTED',
      finalCategory: correctedCategory,
      operatorNote: String(operatorNote || rec.verification?.operatorNote || '').trim(),
      verifiedBy: 'HQ-OPERATOR',
      verifiedAt: Date.now(),
    },
    updatedAt: Date.now(),
  };

  records[messageId] = updated;
  await saveTriageRecords(records);
  return updated;
}

export async function updateProcessingStatus(messageId, nextStatus, operatorNote) {
  if (!PROCESSING_STATUSES[nextStatus]) {
    throw new Error(`Invalid processing status: ${nextStatus}`);
  }
  const records = await loadTriageRecords();
  const rec = records[messageId];
  if (!rec) return null;

  const updated = {
    ...rec,
    processingStatus: nextStatus,
    verification: {
      ...(rec.verification || {}),
      ...(operatorNote !== undefined ? { operatorNote: String(operatorNote).trim() } : {}),
    },
    updatedAt: Date.now(),
  };

  records[messageId] = updated;
  await saveTriageRecords(records);
  return updated;
}

export async function removeTriageRecord(messageId) {
  const records = await loadTriageRecords();
  if (records[messageId]) {
    delete records[messageId];
    await saveTriageRecords(records);
  }
}

export function getTriageSummaryStats(messages = [], records = {}) {
  const stats = {
    total: 0,
    unreviewed: 0,
    acknowledged: 0,
    dispatched: 0,
    resolved: 0,
    potentialDuplicates: 0,
    llmAnalyzed: 0,
    fallbackAnalyzed: 0,
  };

  for (const msg of messages) {
    if (!msg || !msg.id) continue;
    stats.total += 1;
    const rec = records[msg.id];
    const st = rec?.processingStatus || PROCESSING_STATUSES.NEW;
    if (st === PROCESSING_STATUSES.NEW) stats.unreviewed += 1;
    else if (st === PROCESSING_STATUSES.ACKNOWLEDGED) stats.acknowledged += 1;
    else if (st === PROCESSING_STATUSES.DISPATCHED) stats.dispatched += 1;
    else if (st === PROCESSING_STATUSES.RESOLVED) stats.resolved += 1;

    if (rec?.analysis?.duplicateAnalysis?.isPotentialDuplicate) {
      stats.potentialDuplicates += 1;
    }
    if (rec?.analysis?.analysisSource === 'local_llm') {
      stats.llmAnalyzed += 1;
    } else if (rec?.analysis) {
      stats.fallbackAnalyzed += 1;
    }
  }

  return stats;
}

