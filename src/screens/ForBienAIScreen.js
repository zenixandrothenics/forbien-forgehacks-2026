import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { colors } from '../theme/colors';
import { useApp } from '../context/AppContext';
import * as mesh from '../api/meshLogic';
import {
  MODEL_STATES,
  RECOMMENDED_MODELS,
  analyzeEmergencyMessage,
  deleteLocalModel,
  downloadRecommendedModel,
  getModelStatus,
  importLocalModelFromPicker,
  loadLocalModel,
  scanLocalModels,
  unloadModel,
} from '../lib/forbienAI';
import {
  ensureTriageForMessages,
  getTriageSummaryStats,
  loadTriageRecords,
} from '../lib/hqTriageStore';

/**
 * Detect conversational intent from user input.
 * Returns a labeled intent and any extracted entities.
 */
function detectConversationalIntent(text) {
  if (!text) return { intent: 'unknown', entities: {} };

  const t = text.trim().toLowerCase();

  // Greetings
  if (/^(hi|hello|hey|hola|namaste|bonjour)\b/.test(t)) {
    return { intent: 'greeting', entities: {} };
  }

  // Identity questions
  if (/\b(who are you|what is for bien|what's for bien|explain yourself)\b/.test(t)) {
    return { intent: 'identity', entities: {} };
  }

  // Questions about received reports / summaries
  if (/\b(how many|how much|summary|summarize|reports|messages|what reports|what did|what messages)\b/.test(t)) {
    return { intent: 'reportSummary', entities: {} };
  }

  // Emergency report analysis (explicit emergency keywords)
  if (
    /\b(trapped|rescue|help|sos|emergency|fire|bleeding|injured|burning|flood|earthquake|attack|missing)\b/.test(t) ||
    /\b(fasa|bachao|madad|madadgar|ayuda|socorro)\b/.test(t)
  ) {
    return { intent: 'emergencyReport', entities: {} };
  }

  // Clarification/very short text
  if (t.length <= 3) {
    return { intent: 'shortText', entities: {} };
  }

  return { intent: 'unknown', entities: {} };
}

/**
 * Build a conversational response based on intent and the real received messages.
 * Never invents emergency details; reports when nothing matches.
 */
function buildConversationalResponse(intent, text, messages) {
  switch (intent.intent) {
    case 'greeting': {
      return {
        response:
          "Hello. I'm ForBien AI. I can help organize received emergency reports and answer questions about available messages.",
        type: 'conversational',
      };
    }

    case 'identity': {
      return {
        response:
          'I am ForBien AI, an offline emergency triage assistant for HQ operators. I read the BLE mesh messages already received on this device, extract only what those reports state, and help operators spot duplicates, conflicts, and missing information. Every classification is a suggestion until an HQ operator confirms it. I run 100% offline on-device using a local language model, or a deterministic rule fallback when no model is loaded.',
        type: 'conversational',
      };
    }

    case 'reportSummary': {
      if (!messages || messages.length === 0) {
        return {
          response: 'No matching information was found in the received messages.',
          type: 'conversational',
        };
      }
      const shown = messages.slice(0, 10).map((m, i) => {
        const time = m.ts ? new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'unknown time';
        const from = m.sourceNodeId || 'unknown node';
        return `${i + 1}. "${m.text}" — ${from}, ${time} (id ${m.id})`;
      });
      const header = `Found ${messages.length} received ${messages.length === 1 ? 'message' : 'messages'}:`;
      const more = messages.length > 10 ? `\n…and ${messages.length - 10} more.` : '';
      return {
        response: `${header}\n${shown.join('\n')}${more}`,
        type: 'conversational',
      };
    }

    case 'shortText': {
      return {
        response:
          'I did not catch that. Could you provide more details about the emergency, or ask me to search the received messages?',
        type: 'conversational',
      };
    }

    case 'unknown':
    default: {
      if (!text || text.trim().length === 0) {
        return {
          response:
            'I did not receive any text. Please type a greeting, a question about received messages, or an emergency report to analyze.',
          type: 'conversational',
        };
      }
      return {
        response:
          "I'm not sure how to interpret that. I can help organize received emergency reports, answer questions about available messages, or analyze a new emergency report. What would you like to do?",
        type: 'conversational',
      };
    }
  }
}

/**
 * Format an analysis result for display, attaching source evidence (message IDs)
 * and separating confirmed facts from missing information.
 */
function formatAnalysisForDisplay(analysis, messages) {
  const a = analysis || {};
  const ext = a.extracted || {};
  const conf = a.confirmedFields || {};
  const rf = a.reportedFacts || {};
  const dup = a.duplicateAnalysis || {};

  // Build source reference list
  const sourceRefs = [];
  if (a.sourceMessageId) {
    sourceRefs.push(`Source message ID: ${a.sourceMessageId}`);
  }
  if (Array.isArray(a.sourceMessageIds) && a.sourceMessageIds.length > 0) {
    sourceRefs.push(`Source message IDs: ${a.sourceMessageIds.join(', ')}`);
  }

  // Find the original message text for reference
  let sourceTextRef = '';
  if (a.sourceMessageId && Array.isArray(messages)) {
    const msg = messages.find((m) => m && m.id === a.sourceMessageId);
    if (msg) {
      sourceTextRef = `Original text: "${msg.text}"`;
    }
  }

  const hazards = (rf.reportedHazards && rf.reportedHazards.length ? rf.reportedHazards : ext.hazards) || [];

  return {
    displayCategory: a.categoryLabel || a.category || 'Unknown',
    displayUrgency: a.urgency || 'Unknown',
    displayLanguage: a.detectedLanguage || 'unknown',
    summary: a.summary || 'Emergency report received — operator review required.',
    peopleAffectedDisplay: rf.peopleAffected || ext.peopleAffected || 'Not specified',
    injuredOrTrappedDisplay:
      ext.injuredOrTrapped === true ? 'Yes' : ext.injuredOrTrapped === false ? 'No' : 'Unknown',
    hazardsDisplay: hazards.length ? hazards.join(', ') : 'None reported',
    requestedAidDisplay:
      ext.requestedAid && ext.requestedAid.length ? ext.requestedAid.join(', ') : 'Not specified',
    hasGps: !!conf.hasGpsCoordinates,
    gpsDisplay: conf.hasGpsCoordinates
      ? `${Number(conf.latitude).toFixed(5)}, ${Number(conf.longitude).toFixed(5)}`
      : null,
    hasTextClue: !!conf.hasTextLocationClue,
    textClueDisplay: ext.locationCluesFromText || null,
    missingFields: a.missingFields || [],
    isSuggestionOnly: a.safety?.isSuggestionOnly === true,
    analysisSource: a.analysisSource || null,
    sourceEvidence: sourceRefs.join(' | '),
    originalTextRef: sourceTextRef,
    dup,
  };
}

const SAMPLE_PROMPTS = [
  {
    id: 'en_rescue',
    label: 'EN · Rescue',
    text: '3 people trapped on 2nd floor at Sector 7 warehouse, smoke rising, need rescue team',
    gps: true,
  },
  {
    id: 'es_medical',
    label: 'ES · Medical',
    text: 'Dos personas heridas y sangrando cerca del puente Norte, necesitamos ambulancia urgente',
    gps: true,
  },
  {
    id: 'hi_fire',
    label: 'HI · Fire',
    text: 'बाजार में भारी आग लगी है, कई लोग फंसे हैं, जल्दी मदद भेजो',
    gps: false,
  },
  {
    id: 'ar_flood',
    label: 'AR · Flood',
    text: 'فيضان كبير والمياه ترتفع بسرعة في الحي الشرقي نحتاج إخلاء فوري',
    gps: false,
  },
];

export function ForBienAIScreen({ navigation }) {
  const { nodeRole } = useApp();
  const isHQ = nodeRole === 'HQ';

  const [aiModel, setAiModel] = useState(getModelStatus());
  const [localModels, setLocalModels] = useState([]);
  const [modelBusy, setModelBusy] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);

  const [draftText, setDraftText] = useState(SAMPLE_PROMPTS[0].text);
  const [includeSampleGps, setIncludeSampleGps] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [lastResult, setLastResult] = useState(null);

  const [hqStats, setHqStats] = useState(null);
  const [hqMessages, setHqMessages] = useState([]);

  const refreshModels = useCallback(async () => {
    const models = await scanLocalModels();
    setLocalModels(models);
  }, []);

  const refreshHQSummary = useCallback(async () => {
    try {
      const msgs = await mesh.loadHQReceivedMessages();
      setHqMessages(msgs);
      if (msgs.length > 0) {
        const records = isHQ
          ? await ensureTriageForMessages(msgs)
          : await loadTriageRecords();
        setHqStats(getTriageSummaryStats(msgs, records));
      } else {
        setHqStats(getTriageSummaryStats([], {}));
      }
    } catch {
      // Non-fatal in UI summary
    }
  }, [isHQ]);

  // Auto‑loading is intentionally not performed on screen focus. Operator‑initiated
// actions (Download, Import, Load) are the only way to change model state. This
// prevents simultaneous initiation races and system freezes on constrained devices.

  useFocusEffect(
    useCallback(() => {
      refreshModels();
      refreshHQSummary();
    }, [refreshModels, refreshHQSummary])
  );

  const handleImportModel = async () => {
    setModelBusy(true);
    try {
      const res = await importLocalModelFromPicker();
      if (res.ok) {
        await refreshModels();
        const loadRes = await loadLocalModel(res.model.uri);
        if (loadRes.ok) {
          Alert.alert('Model Ready', `${res.model.name} is loaded for 100% offline AI triage.`);
        } else {
          Alert.alert(
            'Model Saved (Fallback Active)',
            loadRes.error || 'Model saved locally; deterministic offline fallback remains active.'
          );
        }
      } else if (!res.canceled) {
        Alert.alert('Import Failed', res.error || 'Could not import .gguf file');
      }
    } finally {
      setModelBusy(false);
    }
  };

  const handleDownloadModel = async (spec) => {
    setModelBusy(true);
    setDownloadProgress(0);
    try {
      const res = await downloadRecommendedModel(spec, (pct) => setDownloadProgress(pct));
      if (!res.ok) {
        Alert.alert('Download Failed', res.error || 'Check network or import a .gguf file offline.');
        return;
      }
      await refreshModels();
      const loadRes = await loadLocalModel(res.model.uri);
      if (!loadRes.ok) {
        Alert.alert('Load Notice', loadRes.error || 'Using offline fallback engine.');
      } else {
        Alert.alert('Model Ready', `${spec.name} downloaded and loaded locally.`);
      }
    } finally {
      setModelBusy(false);
      setDownloadProgress(0);
    }
  };

  const handleLoadModel = async (uri) => {
    setModelBusy(true);
    try {
      const res = await loadLocalModel(uri);
      if (!res.ok) {
        Alert.alert('Load Notice', res.error || 'Using offline fallback engine.');
      }
    } finally {
      setModelBusy(false);
    }
  };

  const handleDeleteModel = async (uri) => {
    setModelBusy(true);
    try {
      await deleteLocalModel(uri);
      await refreshModels();
    } finally {
      setModelBusy(false);
    }
  };

  const handleUnload = async () => {
    await unloadModel();
  };

  const handleRunAnalysis = async () => {
    const trimmed = draftText.trim();
    if (!trimmed) {
      Alert.alert('Message Required', 'Enter or pick a sample emergency message to analyze.');
      return;
    }

    // Conversational intents never produce emergency analysis or incidents.
    const intent = detectConversationalIntent(trimmed);
    if (intent.intent === 'greeting' || intent.intent === 'identity' || intent.intent === 'shortText') {
      const response = buildConversationalResponse(intent, trimmed, hqMessages);
      setLastResult({
        mode: 'conversation',
        response: response.response,
        analysis: null,
        warning: null,
        latencyMs: null,
        sourceMessages: hqMessages,
      });
      return;
    }

    if (intent.intent === 'reportSummary') {
      const response = buildConversationalResponse(intent, trimmed, hqMessages);
      setLastResult({
        mode: 'conversation',
        response: response.response,
        analysis: null,
        warning: null,
        latencyMs: null,
        sourceMessages: hqMessages,
      });
      return;
    }

    // Emergency report analysis (grounded in the received-message store for duplicates).
    setAnalyzing(true);
    try {
      const sampleMessage = {
        id: `conv-${Date.now()}`,
        text: trimmed,
        ts: Date.now(),
        sourceNodeId: 'CONVERSATIONAL',
        destinationNodeId: 'FORBIEN-HQ-01',
        meta: includeSampleGps
          ? {
              message: trimmed,
              latitude: 12.9716,
              longitude: 77.5946,
              locationAvailable: true,
            }
          : {
              message: trimmed,
              locationAvailable: false,
            },
      };
      const res = await analyzeEmergencyMessage(sampleMessage, hqMessages);
      setLastResult({
        mode: 'analysis',
        response: null,
        analysis: res.analysis || null,
        warning: res.warning || null,
        latencyMs: res.latencyMs,
        sourceMessages: hqMessages,
      });
    } catch (err) {
      console.error('[AI Analysis Error]', err);
      setLastResult({
        mode: 'error',
        response: 'Failed to analyze emergency message. Please try again.',
        analysis: null,
        warning: null,
        latencyMs: null,
        sourceMessages: hqMessages,
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const openHQCommand = () => {
    const parent = navigation.getParent?.();
    if (parent) parent.navigate('EmergencyHQ');
    else navigation.navigate('EmergencyHQ');
  };

  const isLLMReady = aiModel.state === MODEL_STATES.READY;
  const statusColor = isLLMReady
    ? colors.success
    : aiModel.state === MODEL_STATES.ERROR
    ? colors.neonRed
    : aiModel.state === MODEL_STATES.UNAVAILABLE
    ? colors.warning
    : colors.warning;

  const a = lastResult?.mode === 'analysis' ? lastResult.analysis : null;
  const formatted = formatAnalysisForDisplay(a, hqMessages);
  const dup = formatted.dup || {};

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.topBar}>
          <View>
            <Text style={styles.title}>FORBIEN AI</Text>
            <Text style={styles.subtitle}>On-Device Emergency Intelligence</Text>
          </View>
          <View style={[styles.badge, { borderColor: statusColor }]}>
            <Text style={[styles.badgeText, { color: statusColor }]}>
              {isLLMReady ? 'LOCAL LLM READY' : 'RULE-BASED FALLBACK'}
            </Text>
          </View>
        </View>

        <View style={styles.safetyBanner}>
          <Text style={styles.safetyTitle}>100% OFFLINE · ADVISORY ONLY</Text>
          <Text style={styles.safetyText}>
            Runs locally without cloud access. AI never dismisses reports, preserves original messages, separates confirmed facts from missing info, and marks outputs as suggestions until verified by HQ.
          </Text>
        </View>

        {/* HQ INTELLIGENCE BRIDGE */}
        <View style={styles.card}>
          <View style={styles.cardHeadRow}>
            <Text style={styles.cardTitle}>HQ Intelligence Queue</Text>
            <Text style={styles.roleTag}>{isHQ ? 'HQ OPERATOR' : `${nodeRole} NODE`}</Text>
          </View>
          {hqStats && hqStats.total > 0 ? (
            <View style={styles.statsGrid}>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{hqStats.total}</Text>
                <Text style={styles.statLbl}>Total</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statNum, { color: colors.warning }]}>{hqStats.unreviewed}</Text>
                <Text style={styles.statLbl}>Unreviewed</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statNum, { color: colors.accentMuted }]}>{hqStats.dispatched}</Text>
                <Text style={styles.statLbl}>Dispatched</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statNum, { color: colors.success }]}>{hqStats.resolved}</Text>
                <Text style={styles.statLbl}>Resolved</Text>
              </View>
            </View>
          ) : (
            <Text style={styles.mutedLine}>
              {isHQ
                ? 'No incoming BLE SOS reports in the HQ inbox yet.'
                : 'Switch to HQ Mode to review incoming BLE mesh emergency triage queues.'}
            </Text>
          )}
          <Pressable onPress={openHQCommand} style={styles.hqLinkBtn}>
            <Text style={styles.hqLinkBtnText}>OPEN HQ INTELLIGENCE & COMMAND</Text>
          </Pressable>
        </View>

        {/* INTERACTIVE TRIAGE SANDBOX */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Local AI Triage Tester</Text>
          <Text style={styles.helperText}>
            Ask about received messages (e.g. &quot;how many reports?&quot;) or type an emergency report to analyze. Classification, extraction, summarization, and duplicate detection run offline.
          </Text>

          <View style={styles.chipsWrap}>
            {SAMPLE_PROMPTS.map((sample) => (
              <Pressable
                key={sample.id}
                onPress={() => {
                  setDraftText(sample.text);
                  setIncludeSampleGps(sample.gps);
                }}
                style={styles.sampleChip}
              >
                <Text style={styles.sampleChipText}>{sample.label}</Text>
              </Pressable>
            ))}
          </View>

          <TextInput
            value={draftText}
            onChangeText={setDraftText}
            placeholder="Type a greeting, a question about received messages, or an emergency report..."
            placeholderTextColor={colors.silverDim}
            style={styles.textInput}
            multiline
          />

          <View style={styles.toggleRow}>
            <Pressable
              onPress={() => setIncludeSampleGps((v) => !v)}
              style={[styles.gpsToggle, includeSampleGps && styles.gpsToggleOn]}
            >
              <Text style={styles.gpsToggleText}>
                {includeSampleGps ? 'Sample GPS: Attached' : 'Sample GPS: Missing / Unavailable'}
              </Text>
            </Pressable>
          </View>

          <Pressable
            onPress={handleRunAnalysis}
            disabled={analyzing}
            style={[styles.primaryBtn, analyzing && styles.btnDisabled]}
          >
            {analyzing ? (
              <ActivityIndicator color={colors.silver} />
            ) : (
              <Text style={styles.primaryBtnText}>RUN LOCAL AI ANALYSIS</Text>
            )}
          </Pressable>

          {lastResult ? (
            <View style={styles.resultBox}>
              <View style={styles.resultHead}>
                <Text style={styles.resultTag}>
                  {lastResult.mode === 'analysis' ? 'SUGGESTION ONLY · UNVERIFIED' : 'CONVERSATIONAL'}
                </Text>
                <Text style={styles.resultMeta}>
                  {lastResult.mode === 'analysis'
                    ? `${formatted.analysisSource === 'local_llm' ? 'ON-DEVICE LLM' : 'RULE-BASED FALLBACK'}${lastResult.latencyMs != null ? ` · ${lastResult.latencyMs}ms` : ''}`
                    : 'Rule-based assistant'}
                </Text>
              </View>

              {lastResult.mode === 'error' ? (
                <Text style={styles.warningLine}>{lastResult.response}</Text>
              ) : null}

              {lastResult.mode === 'conversation' ? (
                <Text style={styles.summaryText}>{lastResult.response}</Text>
              ) : null}

              {lastResult.mode === 'analysis' && a ? (
                <>
                  {lastResult.warning ? (
                    <Text style={styles.warningLine}>{lastResult.warning}</Text>
                  ) : null}

                  <Text style={styles.subHeader}>INFERRED SUGGESTIONS (UNVERIFIED)</Text>
                  <Text style={styles.summaryText}>{formatted.summary}</Text>

                  <View style={styles.row}>
                    <Text style={styles.rowLbl}>Suggested Category</Text>
                    <Text style={styles.rowVal}>{formatted.displayCategory}</Text>
                  </View>
                  <View style={styles.row}>
                    <Text style={styles.rowLbl}>Suggested Urgency</Text>
                    <Text
                      style={[
                        styles.rowVal,
                        formatted.displayUrgency === 'CRITICAL' && { color: colors.neonRed },
                      ]}
                    >
                      {formatted.displayUrgency}
                    </Text>
                  </View>
                  <View style={styles.row}>
                    <Text style={styles.rowLbl}>Detected Language</Text>
                    <Text style={styles.rowVal}>{formatted.displayLanguage}</Text>
                  </View>

                  <Text style={styles.subHeader}>REPORTED FACTS (FROM MESSAGE)</Text>
                  <View style={styles.row}>
                    <Text style={styles.rowLbl}>People Affected</Text>
                    <Text style={styles.rowVal}>{formatted.peopleAffectedDisplay}</Text>
                  </View>
                  <View style={styles.row}>
                    <Text style={styles.rowLbl}>Injured / Trapped</Text>
                    <Text style={styles.rowVal}>{formatted.injuredOrTrappedDisplay}</Text>
                  </View>
                  <View style={styles.row}>
                    <Text style={styles.rowLbl}>Hazards</Text>
                    <Text style={styles.rowVal}>{formatted.hazardsDisplay}</Text>
                  </View>
                  <View style={styles.row}>
                    <Text style={styles.rowLbl}>Requested Aid</Text>
                    <Text style={styles.rowVal}>{formatted.requestedAidDisplay}</Text>
                  </View>

                  <Text style={styles.subHeader}>CONFIRMED VS MISSING INFO</Text>
                  <Text style={formatted.hasGps ? styles.confirmedLine : styles.missingLine}>
                    {formatted.hasGps
                      ? `Confirmed GPS: ${formatted.gpsDisplay}`
                      : 'Missing: GPS coordinates unavailable (never invented)'}
                  </Text>
                  <Text style={formatted.hasTextClue ? styles.confirmedLine : styles.missingLine}>
                    {formatted.hasTextClue
                      ? `Confirmed Text Clue: ${formatted.textClueDisplay}`
                      : 'Missing: No location clue in message text'}
                  </Text>
                  {formatted.missingFields.length > 0 ? (
                    <Text style={styles.missingLine}>
                      Missing fields: {formatted.missingFields.join(', ')}
                    </Text>
                  ) : null}

                  {formatted.sourceEvidence ? (
                    <Text style={styles.missingLine}>{formatted.sourceEvidence}</Text>
                  ) : null}
                  {formatted.originalTextRef ? (
                    <Text style={styles.missingLine}>{formatted.originalTextRef}</Text>
                  ) : null}

                  {dup.isPotentialDuplicate ? (
                    <View style={styles.dupBox}>
                      <Text style={styles.dupTitle}>POTENTIAL DUPLICATE DETECTED</Text>
                      <Text style={styles.dupText}>{dup.reason}</Text>
                      <Text style={styles.dupText}>Not dismissed — operator must decide.</Text>
                    </View>
                  ) : null}
                </>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* LOCAL GGUF MODEL ENGINE */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Compact Language Model Engine</Text>

          <View style={styles.row}>
            <Text style={styles.rowLbl}>Native Runtime</Text>
            <Text style={styles.rowVal}>
              {aiModel.runtimeAvailable ? 'llama.rn (GGUF on-device)' : 'Unavailable — fallback active'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLbl}>Model State</Text>
            <Text style={[styles.rowVal, { color: statusColor }]}>
              {aiModel.state}{aiModel.modelName ? ` · ${aiModel.modelName}` : ''}
            </Text>
          </View>
          {aiModel.backendInfo ? (
            <View style={styles.row}>
              <Text style={styles.rowLbl}>Hardware Backend</Text>
              <Text style={styles.rowVal}>{aiModel.backendInfo}</Text>
            </View>
          ) : null}
          {aiModel.state === MODEL_STATES.LOADING ? (
            <Text style={styles.helperText}>Loading local model… {Math.round(aiModel.loadProgress || 0)}%</Text>
          ) : null}
          {aiModel.lastError ? (
            <Text style={styles.warningLine}>{aiModel.lastError}</Text>
          ) : null}

          {localModels.length > 0 ? (
            <View style={styles.sectionBlock}>
              <Text style={styles.subHeader}>LOCAL GGUF FILES ON DEVICE</Text>
              {localModels.map((m) => (
                <View key={m.uri} style={styles.modelRow}>
                  <Text style={styles.modelName} numberOfLines={1}>
                    {m.name} · {(m.sizeBytes / (1024 * 1024)).toFixed(0)} MB
                  </Text>
                  <View style={styles.modelActions}>
                    <Pressable
                      onPress={() => handleLoadModel(m.uri)}
                      disabled={modelBusy}
                      style={styles.miniBtn}
                    >
                      <Text style={styles.miniBtnText}>Load</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleDeleteModel(m.uri)}
                      disabled={modelBusy}
                      style={styles.miniBtn}
                    >
                      <Text style={styles.miniBtnText}>Delete</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.btnRow}>
            <Pressable
              onPress={handleImportModel}
              disabled={modelBusy}
              style={[styles.secondaryBtn, styles.btnHalf]}
            >
              <Text style={styles.secondaryBtnText}>IMPORT .GGUF FILE</Text>
            </Pressable>
            <Pressable
              onPress={handleUnload}
              disabled={modelBusy || !isLLMReady}
              style={[styles.ghostBtn, styles.btnHalf, (!isLLMReady || modelBusy) && styles.btnDisabled]}
            >
              <Text style={styles.ghostBtnText}>UNLOAD MODEL</Text>
            </Pressable>
          </View>

          <Text style={styles.subHeader}>RECOMMENDED COMPACT MODELS (OPTIONAL ONLINE FETCH)</Text>
          {RECOMMENDED_MODELS.map((spec) => (
            <View key={spec.id} style={styles.modelRow}>
              <View style={styles.modelInfo}>
                <Text style={styles.modelName}>{spec.name}</Text>
                <Text style={styles.modelMeta}>
                  {spec.sizeLabel} · {spec.multilingual ? spec.languages : 'English-focused'}
                </Text>
              </View>
              <Pressable
                onPress={() => handleDownloadModel(spec)}
                disabled={modelBusy}
                style={styles.miniBtn}
              >
                <Text style={styles.miniBtnText}>Download</Text>
              </Pressable>
            </View>
          ))}

          {modelBusy && downloadProgress > 0 ? (
            <Text style={styles.helperText}>Downloading model… {downloadProgress}%</Text>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgDeep },
  scroll: { paddingBottom: 28 },
  topBar: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { color: colors.silver, fontSize: 22, fontWeight: '900', letterSpacing: 1.5 },
  subtitle: { color: colors.silverDim, fontSize: 12, fontWeight: '600', marginTop: 2 },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: colors.bgPanel,
  },
  badgeText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  safetyBanner: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(37, 99, 235, 0.12)',
    borderWidth: 1,
    borderColor: colors.accent,
  },
  safetyTitle: { color: colors.silverBlue, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  safetyText: { color: colors.silver, fontSize: 12, lineHeight: 17, marginTop: 4 },
  card: {
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardHeadRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardTitle: { color: colors.silver, fontSize: 16, fontWeight: '800', marginBottom: 6 },
  roleTag: { color: colors.neonRed, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  helperText: { color: colors.silverDim, fontSize: 12, lineHeight: 17, marginBottom: 10 },
  mutedLine: { color: colors.silverDim, fontSize: 12, lineHeight: 18, marginBottom: 10 },
  statsGrid: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  statBox: {
    flex: 1,
    marginHorizontal: 3,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  statNum: { color: colors.silver, fontSize: 17, fontWeight: '900' },
  statLbl: { color: colors.silverDim, fontSize: 10, fontWeight: '700', marginTop: 2 },
  hqLinkBtn: {
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 0, 51, 0.12)',
    borderWidth: 1,
    borderColor: colors.neonRed,
    alignItems: 'center',
  },
  hqLinkBtnText: { color: colors.neonRed, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  sampleChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: 6,
    marginBottom: 6,
  },
  sampleChipText: { color: colors.silverBlue, fontSize: 11, fontWeight: '700' },
  textInput: {
    minHeight: 84,
    padding: 12,
    borderRadius: 10,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.silver,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  toggleRow: { marginTop: 8, marginBottom: 10 },
  gpsToggle: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
  },
  gpsToggleOn: { borderColor: colors.success, backgroundColor: 'rgba(34, 197, 94, 0.12)' },
  gpsToggleText: { color: colors.silver, fontSize: 11, fontWeight: '700' },
  primaryBtn: {
    paddingVertical: 13,
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: 'center',
  },
  primaryBtnText: { color: colors.silver, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  btnDisabled: { opacity: 0.5 },
  resultBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.4)',
  },
  resultHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  resultTag: { color: colors.warning, fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  resultMeta: { color: colors.silverDim, fontSize: 10, fontWeight: '700' },
  warningLine: { color: colors.warning, fontSize: 11, marginVertical: 4 },
  summaryText: { color: colors.silver, fontSize: 13, lineHeight: 19, marginBottom: 8, fontWeight: '600' },
  subHeader: { color: colors.silverDim, fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 10, marginBottom: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  rowLbl: { color: colors.silverDim, fontSize: 12, fontWeight: '600', marginRight: 8 },
  rowVal: { color: colors.silver, fontSize: 12, fontWeight: '700', flexShrink: 1, textAlign: 'right' },
  confirmedLine: { color: colors.success, fontSize: 12, fontWeight: '700', marginVertical: 2 },
  missingLine: { color: colors.warning, fontSize: 12, marginVertical: 2 },
  dupBox: {
    marginTop: 8,
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderWidth: 1,
    borderColor: colors.warning,
  },
  dupTitle: { color: colors.warning, fontSize: 10, fontWeight: '900' },
  dupText: { color: colors.silver, fontSize: 11, marginTop: 2 },
  sectionBlock: { marginTop: 8 },
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  modelInfo: { flex: 1, marginRight: 8 },
  modelName: { color: colors.silver, fontSize: 12, fontWeight: '700', flexShrink: 1 },
  modelMeta: { color: colors.silverDim, fontSize: 10, marginTop: 2 },
  modelActions: { flexDirection: 'row' },
  miniBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    marginLeft: 6,
  },
  miniBtnText: { color: colors.silver, fontSize: 11, fontWeight: '800' },
  btnRow: { flexDirection: 'row', marginTop: 12, marginBottom: 6 },
  btnHalf: { flex: 1 },
  secondaryBtn: {
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
    borderWidth: 1,
    borderColor: colors.success,
    alignItems: 'center',
    marginRight: 6,
  },
  secondaryBtnText: { color: colors.success, fontSize: 11, fontWeight: '900', letterSpacing: 0.8 },
  ghostBtn: {
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    marginLeft: 6,
  },
  ghostBtnText: { color: colors.silver, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
});
