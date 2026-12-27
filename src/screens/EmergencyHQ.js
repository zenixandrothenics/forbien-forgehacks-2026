import React, { useMemo, useState, useEffect } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { useApp } from '../context/AppContext';
import * as mesh from '../api/meshLogic';
import {
  initializeGatewayManager,
  getGatewayManager,
  GATEWAY_TYPES,
  GATEWAY_STATES,
} from '../lib/emergencyGatewayManager';
import {
  CATEGORY_LABELS,
  EMERGENCY_CATEGORIES,
  RECOMMENDED_MODELS,
  MODEL_STATES,
  getModelStatus,
  subscribeModelStatus,
  autoLoadSavedModel,
  scanLocalModels,
  importLocalModelFromPicker,
  downloadRecommendedModel,
  loadLocalModel,
  unloadModel,
  deleteLocalModel,
} from '../lib/forbienAI';
import {
  ensureTriageForMessages,
  reanalyzeMessageWithAI,
  confirmAIClassification,
  correctAIClassification,
  updateProcessingStatus,
  removeTriageRecord,
  getTriageSummaryStats,
  PROCESSING_STATUSES,
  PROCESSING_STATUS_LABELS,
} from '../lib/hqTriageStore';

const LEVELS = [
  { id: 'district', label: 'District HQ', sub: 'Local tactical command · local mesh priority' },
  { id: 'state', label: 'State HQ', sub: 'Regional coordination · multi-hop relay' },
  { id: 'national', label: 'National HQ', sub: 'Maximum emergency priority · network-wide broadcast' },
];

function resolveAutoTarget() {
  return 'national';
}

export function EmergencyHQ({ navigation }) {
  const {
    nodeRole,
    setNodeRole,
    nodeId,
    hqAlerts,
    setHqAlerts,
    setEmergencyPriority,
    createGroup,
    setMissionGroupId,
    setIsMeshMode,
    logTacticalPacket,
    peripheralSupported,
  } = useApp();

  const [mode, setMode] = useState('manual');
  const [level, setLevel] = useState('national');
  const [status, setStatus] = useState('idle');
  const [createdPacket, setCreatedPacket] = useState(null);
  const [hqReceivedMessages, setHqReceivedMessages] = useState([]);
  const [bleStatus, setBleStatus] = useState('disconnected');
  
  // Gateway state
  const [gatewayStatus, setGatewayStatus] = useState(null);
  const [showGatewayStatus, setShowGatewayStatus] = useState(false);

  // HQ Provisioning state
  const [provisionCode, setProvisionCode] = useState('');
  const [provisionError, setProvisionError] = useState('');
  const [showProvisionModal, setShowProvisionModal] = useState(false);
  const [hqAuthStatus, setHqAuthStatus] = useState({ isHQ: false, provisioned: false });

  // On-device AI triage state
  const [triageRecords, setTriageRecords] = useState({});
  const [aiModel, setAiModel] = useState(getModelStatus());
  const [aiBusyId, setAiBusyId] = useState(null);
  const [bulkAnalyzing, setBulkAnalyzing] = useState(false);
  const [correctingId, setCorrectingId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [operatorNotes, setOperatorNotes] = useState({});
  const [modelBusy, setModelBusy] = useState(false);
  const [modelProgress, setModelProgress] = useState(0);
  const [localModels, setLocalModels] = useState([]);

  const isHQ = nodeRole === 'HQ';

  const checkHQAuth = async () => {
    const authStatus = await mesh.getHQAuthStatus();
    setHqAuthStatus(authStatus);
  };

  useEffect(() => {
    checkHQAuth();
    
    // Initialize gateway manager
    initializeGatewayManager().catch(() => {});
    
    if (isHQ) {
      loadHQMessages();
      mesh.createHQBroadcastHandshake().catch(() => {});
      const interval = setInterval(() => {
        mesh.createHQBroadcastHandshake().catch(() => {});
      }, 30000);
      return () => clearInterval(interval);
    }
    
    // Listen to gateway events
    const gatewayManager = getGatewayManager();
    const unsub = gatewayManager.onGatewayEvent((event, payload) => {
      if (event === 'sos_created') {
        setGatewayStatus(payload.gatewayStates);
        setShowGatewayStatus(true);
      } else if (event === 'gateway_state_changed') {
        setGatewayStatus(prev => ({
          ...prev,
          [payload.gatewayType]: payload.newState,
        }));
      } else if (event === 'sos_cleared') {
        setGatewayStatus(null);
        setShowGatewayStatus(false);
      }
    });
    
    return unsub;
  }, [isHQ]);

  const loadHQMessages = async () => {
    const messages = await mesh.loadHQReceivedMessages();
    setHqReceivedMessages(messages);
  };

  useEffect(() => {
    const unsub = mesh.onPeerEvent((event, payload) => {
      if (event === 'hq_delivery' && isHQ) {
        loadHQMessages();
      } else if (event === 'broadcast_started') {
        // Only set online if peripheral is actually supported
        if (peripheralSupported !== false) {
          setBleStatus('online');
        }
      } else if (event === 'broadcast_stopped') {
        setBleStatus('offline');
      } else if (event === 'hq_mode_activated') {
        // Only set online if peripheral is actually supported
        if (peripheralSupported !== false) {
          setBleStatus('online');
        }
      } else if (event === 'hq_peer_authenticated') {
        console.log('[HQ Auth Event] Verified HQ peer:', payload?.peerName);
      } else if (event === 'fake_hq_rejected') {
        console.warn('[HQ Auth Event] Fake HQ rejected:', payload?.peerName, payload?.reason);
      }
    });
    return unsub;
  }, [isHQ, peripheralSupported]);

  // Subscribe to on-device AI model status changes
  useEffect(() => {
    const unsub = subscribeModelStatus((snapshot) => setAiModel(snapshot));
    return unsub;
  }, []);

  // Build/refresh AI triage records whenever the HQ inbox changes
  useEffect(() => {
    if (!isHQ) return undefined;
    let cancelled = false;
    (async () => {
      const records = await ensureTriageForMessages(hqReceivedMessages);
      if (!cancelled) setTriageRecords({ ...records });
    })();
    return () => {
      cancelled = true;
    };
  }, [isHQ, hqReceivedMessages]);

  // NOTE: Per reliability fix, model loading is not auto-triggered when entering
// a screen. Operator-initiated actions (Download, Import, Load) are the only
// way to change model state. Scanning local models is still performed.
// Auto-loading was removed to prevent simultaneous/init races and system freezes.

  const handleSelectRole = async (targetRole) => {
    setProvisionError('');
    if (targetRole === 'HQ') {
      const res = await mesh.setNodeRole('HQ');
      if (!res.ok && res.unprovisioned) {
        setShowProvisionModal(true);
        return;
      }
    }
    setNodeRole(targetRole);
    checkHQAuth();
  };

  const handleProvisionHQ = async () => {
    setProvisionError('');
    const res = await mesh.provisionHQRole(provisionCode.trim());
    if (res.ok) {
      setProvisionCode('');
      setShowProvisionModal(false);
      await setNodeRole('HQ');
      checkHQAuth();
      loadHQMessages();
    } else {
      setProvisionError(res.error || 'Invalid provision code');
    }
  };

  const effectiveLevel = useMemo(() => {
    if (mode === 'auto') return resolveAutoTarget();
    return level;
  }, [mode, level]);

  const dispatchEmergencySOS = async () => {
    setStatus('dispatching');
    setEmergencyPriority(effectiveLevel);

    // Initialize gateway manager and create multi-gateway SOS
    const gatewayManager = getGatewayManager();
    
    const emergencyData = {
      message: `CRITICAL TACTICAL SOS — ${effectiveLevel.toUpperCase()} LEVEL`,
      level: effectiveLevel,
      note: `CRITICAL TACTICAL SOS — ${effectiveLevel.toUpperCase()} LEVEL`,
      location: null, // Will be filled by location service if available
      priority: effectiveLevel,
      type: 'SOS',
    };

    // Create canonical SOS event
    const sosResult = await gatewayManager.createSOS(emergencyData);
    
    if (!sosResult.ok) {
      setStatus('error');
      Alert.alert('SOS Error', sosResult.error);
      return;
    }

    // Process through all available gateways independently
    const canonicalId = sosResult.canonicalId;
    
    // BLE Gateway
    try {
      const bleResult = await gatewayManager.processBLEGateway();
      if (bleResult.ok) {
        // Send through actual BLE mesh
        const meshResult = await mesh.createOfflineEmergencyMessage({
          ...emergencyData,
          canonicalId,
        });
        
        if (meshResult.ok) {
          await gatewayManager.updateGatewayState(GATEWAY_TYPES.BLE, GATEWAY_STATES.BLE_DELIVERED_TO_HQ, {
            packetId: meshResult.packet.id,
          });
        } else {
          await gatewayManager.updateGatewayState(GATEWAY_TYPES.BLE, GATEWAY_STATES.BLE_FAILED, {
            error: meshResult.error,
          });
        }
      }
    } catch (error) {
      console.error('BLE gateway error:', error);
      await gatewayManager.updateGatewayState(GATEWAY_TYPES.BLE, GATEWAY_STATES.BLE_FAILED, {
        error: error.message,
      });
    }

    // SMS Gateway (if available)
    try {
      await gatewayManager.processSMSGateway('911', emergencyData.message);
    } catch (error) {
      console.error('SMS gateway error:', error);
    }

    // Call Gateway (user-triggered separately)
    // The call gateway is only initiated when user explicitly clicks the call button

    setCreatedPacket({
      id: canonicalId,
      canonicalId,
      gatewayStates: sosResult.gatewayStates,
      emergencyData,
    });
    setStatus('dispatched');
  };

  const handleClearAlert = async (alertId) => {
    const res = await mesh.processClearancePacket({
      messageId: alertId,
      hqUuid: 'FORBIEN-HQ-01',
    });
    if (res.ok) {
      setHqAlerts((prev) => prev.filter((a) => a.id !== alertId));
      // Also remove from HQ storage
      const updatedMessages = hqReceivedMessages.filter((m) => m.id !== alertId);
      setHqReceivedMessages(updatedMessages);
      await mesh.saveHQReceivedMessages(updatedMessages);
      // Drop the associated (advisory-only) AI triage record
      await removeTriageRecord(alertId);
      setTriageRecords((prev) => {
        const next = { ...prev };
        delete next[alertId];
        return next;
      });
    }
  };

  const handleReanalyze = async (alert) => {
    setAiBusyId(alert.id);
    try {
      const rec = await reanalyzeMessageWithAI(alert, hqReceivedMessages);
      if (rec) setTriageRecords((prev) => ({ ...prev, [alert.id]: rec }));
    } finally {
      setAiBusyId(null);
    }
  };

  const handleConfirm = async (alertId) => {
    const rec = await confirmAIClassification(alertId, operatorNotes[alertId]);
    if (rec) setTriageRecords((prev) => ({ ...prev, [alertId]: rec }));
  };

  const handleCorrect = async (alertId, category) => {
    const rec = await correctAIClassification(alertId, category, operatorNotes[alertId]);
    if (rec) {
      setTriageRecords((prev) => ({ ...prev, [alertId]: rec }));
      setCorrectingId(null);
    }
  };

  const handleProcessingStatus = async (alertId, nextStatus) => {
    const rec = await updateProcessingStatus(alertId, nextStatus, operatorNotes[alertId]);
    if (rec) setTriageRecords((prev) => ({ ...prev, [alertId]: rec }));
  };

  const handleReanalyzeFallbackMessages = async () => {
    setBulkAnalyzing(true);
    try {
      for (const alert of hqReceivedMessages) {
        const rec = triageRecords[alert.id];
        if (!rec || rec.analysis?.analysisSource !== 'local_llm') {
          const updated = await reanalyzeMessageWithAI(alert, hqReceivedMessages);
          if (updated) setTriageRecords((prev) => ({ ...prev, [alert.id]: updated }));
        }
      }
    } finally {
      setBulkAnalyzing(false);
    }
  };

  const triageStats = useMemo(
    () => getTriageSummaryStats(hqReceivedMessages, triageRecords),
    [hqReceivedMessages, triageRecords]
  );

  const filteredHQMessages = useMemo(() => {
    if (statusFilter === 'ALL') return hqReceivedMessages;
    return hqReceivedMessages.filter((msg) => {
      const st = triageRecords[msg.id]?.processingStatus || PROCESSING_STATUSES.NEW;
      return st === statusFilter;
    });
  }, [hqReceivedMessages, triageRecords, statusFilter]);

  const handleDownloadModel = async (spec) => {
    setModelBusy(true);
    setModelProgress(0);
    try {
      const downloadRes = await downloadRecommendedModel(spec, (pct) => setModelProgress(pct));
      if (!downloadRes.ok) {
        Alert.alert('Download Failed', downloadRes.error || 'Unknown error');
        return;
      }
      // Scan for any local models after download completes.
      const models = await scanLocalModels();
      setLocalModels(models);
      // Attempt to load the freshly downloaded model; surface errors,
      // never display a "Model Ready" success message when loading fails.
      const loadRes = await loadLocalModel(downloadRes.model.uri);
      if (loadRes.ok) {
        Alert.alert('Model Ready', `${spec.name} downloaded and loaded for offline AI triage.`);
      } else {
        Alert.alert('Load Failed', loadRes.error || 'Failed to initialize the downloaded model');
      }
    } catch (err) {
      Alert.alert('Download Error', err.message || 'Unknown error during download');
    } finally {
      setModelBusy(false);
      setModelProgress(0);
    }
  };

  const handleImportModel = async () => {
    setModelBusy(true);
    try {
      const res = await importLocalModelFromPicker();
      if (res.ok) {
        const models = await scanLocalModels();
        setLocalModels(models);
        const loadRes = await loadLocalModel(res.model.uri);
        if (loadRes.ok) {
          Alert.alert('Model Loaded', `${res.model.name} is ready for offline AI triage.`);
        } else {
          Alert.alert('Load Failed', loadRes.error || 'Failed to initialize the imported model');
        }
      } else if (!res.canceled) {
        Alert.alert('Import Failed', res.error || 'Unknown error');
      }
    } catch (err) {
      Alert.alert('Import Error', err.message || 'Unknown error during import');
    } finally {
      setModelBusy(false);
    }
  };

  const handleLoadModel = async (uri) => {
    setModelBusy(true);
    try {
      await loadLocalModel(uri);
    } finally {
      setModelBusy(false);
    }
  };

  const handleDeleteModel = async (uri) => {
    setModelBusy(true);
    try {
      await deleteLocalModel(uri);
      const models = await scanLocalModels();
      setLocalModels(models);
    } finally {
      setModelBusy(false);
    }
  };

  const handleUnloadModel = async () => {
    await unloadModel();
  };

  const handleEmergencyCall = async () => {
    const gatewayManager = getGatewayManager();
    try {
      await gatewayManager.processCallGateway('911');
    } catch (error) {
      Alert.alert('Call Error', 'Failed to initiate emergency call');
    }
  };

  const getGatewayStateText = (gatewayType, state) => {
    const stateTexts = {
      [GATEWAY_TYPES.BLE]: {
        [GATEWAY_STATES.BLE_QUEUED]: 'BLE: Queued',
        [GATEWAY_STATES.BLE_RELAYING]: 'BLE: Relaying...',
        [GATEWAY_STATES.BLE_DELIVERED_TO_HQ]: 'BLE: Delivered to HQ',
        [GATEWAY_STATES.BLE_FAILED]: 'BLE: Failed',
      },
      [GATEWAY_TYPES.SMS]: {
        [GATEWAY_STATES.SMS_NOT_AVAILABLE]: 'SMS: Not Available',
        [GATEWAY_STATES.SMS_READY]: 'SMS: Ready',
        [GATEWAY_STATES.SMS_HANDED_TO_SMS_APP]: 'SMS: Handed to App',
        [GATEWAY_STATES.SMS_SENT]: 'SMS: Sent',
        [GATEWAY_STATES.SMS_FAILED]: 'SMS: Failed',
      },
      [GATEWAY_TYPES.CALL]: {
        [GATEWAY_STATES.CALL_AVAILABLE]: 'CALL: Available',
        [GATEWAY_STATES.CALL_DIALER_OPENED]: 'CALL: Dialer Opened',
        [GATEWAY_STATES.CALL_INITIATED]: 'CALL: Initiated',
        [GATEWAY_STATES.CALL_FAILED]: 'CALL: Failed',
      },
    };
    
    return stateTexts[gatewayType]?.[state] || `${gatewayType}: ${state}`;
  };

  const getGatewayStateColor = (state) => {
    const successStates = [
      GATEWAY_STATES.BLE_DELIVERED_TO_HQ,
      GATEWAY_STATES.SMS_HANDED_TO_SMS_APP,
      GATEWAY_STATES.SMS_SENT,
      GATEWAY_STATES.CALL_DIALER_OPENED,
      GATEWAY_STATES.CALL_INITIATED,
    ];
    
    const failureStates = [
      GATEWAY_STATES.BLE_FAILED,
      GATEWAY_STATES.SMS_FAILED,
      GATEWAY_STATES.CALL_FAILED,
      GATEWAY_STATES.SMS_NOT_AVAILABLE,
    ];
    
    if (successStates.includes(state)) return colors.success;
    if (failureStates.includes(state)) return colors.neonRed;
    return colors.silver;
  };

  const openMissionChat = () => {
    const id = createGroup(`Mission ${new Date().toISOString().slice(11, 19)}`);
    setMissionGroupId(id);
    setIsMeshMode(true);
    navigation.navigate('Main', {
      screen: 'Chat',
      params: { openGroupId: id },
    });
    navigation.goBack();
  };

  // AI triage panel for one HQ message. Purely advisory — never dismisses or dispatches.
  const renderTriagePanel = (alert) => {
    const rec = triageRecords[alert.id];
    if (!rec) {
      return (
        <View style={styles.aiPanel}>
          <Text style={styles.aiAnalyzing}>Analyzing message with local AI…</Text>
        </View>
      );
    }

    const a = rec.analysis || {};
    const ext = a.reportedFacts || a.extracted || {};
    const conf = a.confirmedFields || {};
    const dup = a.duplicateAnalysis || {};
    const reportedHazards = ext.reportedHazards || ext.hazards || [];
    const isBusy = aiBusyId === alert.id;
    const verificationStatus = rec.verification?.status || 'SUGGESTED';
    const verified = verificationStatus !== 'SUGGESTED';
    const verifiedCatLabel =
      rec.verification?.finalCategory && CATEGORY_LABELS[rec.verification.finalCategory]
        ? CATEGORY_LABELS[rec.verification.finalCategory]
        : null;

    return (
      <View style={styles.aiPanel}>
        <View style={styles.aiPanelHead}>
          <Text style={styles.aiPanelTitle}>AI TRIAGE · SUGGESTION ONLY</Text>
          <Text style={styles.aiSourceText}>
            {a.analysisSource === 'local_llm' ? 'ON-DEVICE LLM' : 'RULE-BASED FALLBACK (NO LLM)'}
          </Text>
        </View>

        <Text style={styles.aiSectionTitle}>INFERRED SUGGESTIONS (UNVERIFIED)</Text>
        <Text style={styles.aiSummary}>
          {a.summary || 'Emergency report received — operator review required.'}
        </Text>

        {rec.warning ? <Text style={styles.aiWarning}>{rec.warning}</Text> : null}

        <View style={styles.aiMetaRow}>
          <Text style={styles.aiMetaLabel}>Suggested category</Text>
          <Text style={styles.aiMetaVal}>{a.categoryLabel || a.category || 'Unknown'}</Text>
        </View>
        <View style={styles.aiMetaRow}>
          <Text style={styles.aiMetaLabel}>Urgency</Text>
          <Text style={styles.aiMetaVal}>{a.urgency || 'Unknown'}</Text>
        </View>
        <View style={styles.aiMetaRow}>
          <Text style={styles.aiMetaLabel}>Detected language</Text>
          <Text style={styles.aiMetaVal}>{a.detectedLanguage || 'unknown'}</Text>
        </View>
        {a.sourceMessageId ? (
          <View style={styles.aiMetaRow}>
            <Text style={styles.aiMetaLabel}>Source message ID</Text>
            <Text style={styles.aiMetaVal}>{a.sourceMessageId}</Text>
          </View>
        ) : null}

        <Text style={styles.aiSectionTitle}>REPORTED FACTS (FROM MESSAGE)</Text>
        <View style={styles.aiMetaRow}>
          <Text style={styles.aiMetaLabel}>People affected</Text>
          <Text style={styles.aiMetaVal}>{ext.peopleAffected || 'Not specified'}</Text>
        </View>
        <View style={styles.aiMetaRow}>
          <Text style={styles.aiMetaLabel}>Trapped</Text>
          <Text style={styles.aiMetaVal}>
            {ext.trapped === true ? 'Yes' : ext.trapped === false ? 'No' : 'Unknown'}
          </Text>
        </View>
        <View style={styles.aiMetaRow}>
          <Text style={styles.aiMetaLabel}>Injured</Text>
          <Text style={styles.aiMetaVal}>
            {ext.injured === true ? 'Yes' : ext.injured === false ? 'No' : 'Unknown'}
          </Text>
        </View>
        <View style={styles.aiMetaRow}>
          <Text style={styles.aiMetaLabel}>Reported hazard</Text>
          <Text style={styles.aiMetaVal}>
            {reportedHazards.length ? reportedHazards.join(', ') : 'None reported'}
          </Text>
        </View>
        <View style={styles.aiMetaRow}>
          <Text style={styles.aiMetaLabel}>Confirmed fire</Text>
          <Text style={styles.aiMetaVal}>
            {ext.confirmedFire === true ? 'Yes' : ext.confirmedFire === false ? 'No' : 'No / Unconfirmed'}
          </Text>
        </View>
        <View style={styles.aiMetaRow}>
          <Text style={styles.aiMetaLabel}>Requested aid</Text>
          <Text style={styles.aiMetaVal}>
            {ext.requestedAid && ext.requestedAid.length ? ext.requestedAid.join(', ') : 'Not specified'}
          </Text>
        </View>

        <Text style={styles.aiSectionTitle}>LOCATION REVIEW</Text>
        {conf.hasGpsCoordinates ? (
          <Text style={styles.aiLocationOk}>
            GPS: {Number(conf.latitude).toFixed(5)}, {Number(conf.longitude).toFixed(5)}
          </Text>
        ) : (
          <Text style={styles.aiLocationMissing}>GPS coordinates: Unavailable</Text>
        )}
        {conf.hasTextLocationClue ? (
          <Text style={styles.aiLocationOk}>Text clue: {ext.locationCluesFromText}</Text>
        ) : (
          <Text style={styles.aiLocationMissing}>Text location clue: None</Text>
        )}

        {dup.isPotentialDuplicate ? (
          <View style={styles.aiDupBox}>
            <Text style={styles.aiDupTitle}>POSSIBLE DUPLICATE REPORT</Text>
            <Text style={styles.aiDupText}>{dup.reason}</Text>
            <Text style={styles.aiDupHint}>Not dismissed — operator must decide.</Text>
          </View>
        ) : null}

        {a.missingFields && a.missingFields.length ? (
          <Text style={styles.aiMissing}>Missing info: {a.missingFields.join(', ')}</Text>
        ) : null}

        <View style={styles.aiMetaRow}>
          <Text style={styles.aiMetaLabel}>Operator verification</Text>
          <Text style={[styles.aiMetaVal, { color: verified ? colors.success : '#FFA500' }]}>
            {verificationStatus}
            {verifiedCatLabel ? ` · ${verifiedCatLabel}` : ''}
          </Text>
        </View>

        {rec.verification?.operatorNote ? (
          <View style={styles.aiMetaRow}>
            <Text style={styles.aiMetaLabel}>Operator note</Text>
            <Text style={styles.aiMetaVal}>{rec.verification.operatorNote}</Text>
          </View>
        ) : null}

        <TextInput
          style={styles.aiNoteInput}
          value={
            operatorNotes[alert.id] !== undefined
              ? operatorNotes[alert.id]
              : rec.verification?.operatorNote || ''
          }
          onChangeText={(txt) =>
            setOperatorNotes((prev) => ({ ...prev, [alert.id]: txt }))
          }
          placeholder="Optional HQ operator note (dispatch unit, verified details)..."
          placeholderTextColor={colors.silverDim}
        />

        {!verified && correctingId !== alert.id ? (
          <View style={styles.aiBtnRow}>
            <Pressable style={styles.aiConfirmBtn} onPress={() => handleConfirm(alert.id)}>
              <Text style={styles.aiConfirmText}>CONFIRM SUGGESTION</Text>
            </Pressable>
            <Pressable style={styles.aiCorrectBtn} onPress={() => setCorrectingId(alert.id)}>
              <Text style={styles.aiCorrectText}>CORRECT</Text>
            </Pressable>
          </View>
        ) : verified && correctingId !== alert.id ? (
          <Pressable style={styles.aiEditVerifiedBtn} onPress={() => setCorrectingId(alert.id)}>
            <Text style={styles.aiEditVerifiedText}>Change verified category</Text>
          </Pressable>
        ) : null}

        {correctingId === alert.id ? (
          <View style={styles.aiCorrectBox}>
            <Text style={styles.aiCorrectHead}>Select the correct category:</Text>
            <View style={styles.aiChipsWrap}>
              {EMERGENCY_CATEGORIES.map((cat) => (
                <Pressable key={cat} style={styles.aiChip} onPress={() => handleCorrect(alert.id, cat)}>
                  <Text style={styles.aiChipText}>{CATEGORY_LABELS[cat] || cat}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable style={styles.aiCancelCorrect} onPress={() => setCorrectingId(null)}>
              <Text style={styles.aiCancelCorrectText}>Cancel</Text>
            </Pressable>
          </View>
        ) : null}

        <Text style={styles.aiSectionTitle}>PROCESSING STATUS</Text>
        <View style={styles.aiChipsWrap}>
          {Object.values(PROCESSING_STATUSES).map((st) => (
            <Pressable
              key={st}
              style={[styles.aiStatusChip, rec.processingStatus === st && styles.aiStatusChipOn]}
              onPress={() => handleProcessingStatus(alert.id, st)}
            >
              <Text
                style={[
                  styles.aiStatusChipText,
                  rec.processingStatus === st && styles.aiStatusChipTextOn,
                ]}
              >
                {PROCESSING_STATUS_LABELS[st] || st}
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          style={styles.aiReanalyzeBtn}
          onPress={() => handleReanalyze(alert)}
          disabled={isBusy}
        >
          <Text style={styles.aiReanalyzeText}>
            {isBusy ? 'Re-analyzing…' : 'Re-run local AI analysis'}
          </Text>
        </Pressable>

        <Text style={styles.aiDisclaimer}>
          AI output is advisory only. The original message is preserved. AI cannot dismiss this report
          or make dispatch decisions.
        </Text>
      </View>
    );
  };

  // Local GGUF model manager — download / import / load / unload for offline inference.
  const renderModelManager = () => {
    const stateColor =
      aiModel.state === MODEL_STATES.READY
        ? colors.success
        : aiModel.state === MODEL_STATES.ERROR
        ? colors.neonRed
        : aiModel.state === MODEL_STATES.UNAVAILABLE
        ? colors.warning
        : colors.silverDim;

    return (
      <View style={styles.modelCard}>
        <Text style={styles.modelTitle}>LOCAL AI MODEL · 100% OFFLINE</Text>

        <View style={styles.aiMetaRow}>
          <Text style={styles.aiMetaLabel}>Runtime</Text>
          <Text style={styles.aiMetaVal}>
            {aiModel.runtimeAvailable ? 'llama.cpp (on-device)' : 'Unavailable on this device'}
          </Text>
        </View>
        <View style={styles.aiMetaRow}>
          <Text style={styles.aiMetaLabel}>Model state</Text>
          <Text style={[styles.aiMetaVal, { color: stateColor }]}>
            {aiModel.state}
            {aiModel.modelName ? ` · ${aiModel.modelName}` : ''}
          </Text>
        </View>
        {aiModel.state === MODEL_STATES.LOADING ? (
          <Text style={styles.aiMetaVal}>Loading… {Math.round(aiModel.loadProgress || 0)}%</Text>
        ) : null}
        {aiModel.lastError ? (
          <Text style={styles.aiLocationMissing}>{aiModel.lastError}</Text>
        ) : null}

        {localModels.length > 0 ? (
          <View style={styles.modelSection}>
            <Text style={styles.aiSectionTitle}>INSTALLED MODELS</Text>
            {localModels.map((m) => (
              <View key={m.uri} style={styles.modelRow}>
                <Text style={styles.modelRowText} numberOfLines={1}>
                  {m.name} · {(m.sizeBytes / (1024 * 1024)).toFixed(0)} MB
                </Text>
                <View style={styles.modelRowBtns}>
                  <Pressable style={styles.modelMiniBtn} onPress={() => handleLoadModel(m.uri)} disabled={modelBusy}>
                    <Text style={styles.modelMiniBtnText}>Load</Text>
                  </Pressable>
                  <Pressable style={styles.modelMiniBtn} onPress={() => handleDeleteModel(m.uri)} disabled={modelBusy}>
                    <Text style={styles.modelMiniBtnText}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        <Text style={styles.aiSectionTitle}>DOWNLOAD RECOMMENDED</Text>
        {RECOMMENDED_MODELS.map((spec) => (
          <View key={spec.id} style={styles.modelRow}>
            <View style={styles.modelRowInfo}>
              <Text style={styles.modelRowText}>{spec.name}</Text>
              <Text style={styles.modelRowSub}>
                {spec.sizeLabel} · {spec.multilingual ? spec.languages : 'English-focused'}
              </Text>
            </View>
            <Pressable style={styles.modelMiniBtn} onPress={() => handleDownloadModel(spec)} disabled={modelBusy}>
              <Text style={styles.modelMiniBtnText}>Download</Text>
            </Pressable>
          </View>
        ))}

        {modelBusy && modelProgress > 0 ? (
          <Text style={styles.aiMetaVal}>Downloading… {modelProgress}%</Text>
        ) : null}

        <View style={styles.aiBtnRow}>
          <Pressable style={styles.aiConfirmBtn} onPress={handleImportModel} disabled={modelBusy}>
            <Text style={styles.aiConfirmText}>IMPORT .GGUF FILE</Text>
          </Pressable>
          <Pressable
            style={styles.aiCorrectBtn}
            onPress={handleUnloadModel}
            disabled={modelBusy || aiModel.state !== MODEL_STATES.READY}
          >
            <Text style={styles.aiCorrectText}>UNLOAD</Text>
          </Pressable>
        </View>

        <Text style={styles.aiDisclaimer}>
          Models run fully offline. Verify licence and size before downloading. If no model is loaded,
          ForBien uses its built-in multilingual rule fallback so triage always works.
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.top}>
          <Pressable onPress={() => navigation.goBack()} style={styles.close}>
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
          
          <Text style={styles.title}>{isHQ ? 'FORBIEN HQ' : 'OFFLINE TACTICAL SOS'}</Text>
          <Text style={styles.sub}>
            {isHQ
              ? 'Emergency Command Node · 100% Pure Offline BLE'
              : 'Peer-to-Peer BLE Broadcast · No Internet Required'}
          </Text>
        </View>

        {/* BLE PERIPHERAL SUPPORT WARNING */}
        {peripheralSupported === false && (
          <View style={styles.warningCard}>
            <Text style={styles.warningTitle}>BLE Mesh Peripheral Mode Unsupported</Text>
            <Text style={styles.warningText}>
              This phone cannot act as a BLE mesh relay/receiver.
            </Text>
            <Text style={styles.warningSub}>
              Scanning may still operate if supported.
            </Text>
          </View>
        )}

        {/* MULTI-GATEWAY STATUS DISPLAY */}
        {showGatewayStatus && gatewayStatus && (
          <View style={styles.gatewayCard}>
            <Text style={styles.gatewayTitle}>EMERGENCY GATEWAY STATUS</Text>
            <Text style={styles.gatewaySub}>Canonical ID: {createdPacket?.canonicalId || 'Unknown'}</Text>
            
            <View style={styles.gatewayRow}>
              <Text style={[styles.gatewayText, { color: getGatewayStateColor(gatewayStatus[GATEWAY_TYPES.BLE]) }]}>
                {getGatewayStateText(GATEWAY_TYPES.BLE, gatewayStatus[GATEWAY_TYPES.BLE])}
              </Text>
            </View>
            
            <View style={styles.gatewayRow}>
              <Text style={[styles.gatewayText, { color: getGatewayStateColor(gatewayStatus[GATEWAY_TYPES.SMS]) }]}>
                {getGatewayStateText(GATEWAY_TYPES.SMS, gatewayStatus[GATEWAY_TYPES.SMS])}
              </Text>
            </View>
            
            <View style={styles.gatewayRow}>
              <Text style={[styles.gatewayText, { color: getGatewayStateColor(gatewayStatus[GATEWAY_TYPES.CALL]) }]}>
                {getGatewayStateText(GATEWAY_TYPES.CALL, gatewayStatus[GATEWAY_TYPES.CALL])}
              </Text>
            </View>
            
            <Pressable onPress={handleEmergencyCall} style={styles.callBtn}>
              <Text style={styles.callBtnText}>📞 EMERGENCY CALL (911)</Text>
            </Pressable>
          </View>
        )}

        {/* NODE IDENTITY & ROLE SELECTION */}
        <View style={styles.roleCard}>
          <Text style={styles.roleCardHead}>DEVICE ROLE CONFIGURATION</Text>
          <View style={styles.roleSelector}>
            <Pressable
              onPress={() => handleSelectRole('FIELD')}
              style={[styles.roleTab, nodeRole === 'FIELD' && styles.roleTabActive]}
            >
              <Text style={[styles.roleTabText, nodeRole === 'FIELD' && styles.roleTabTextActive]}>
                FIELD NODE
              </Text>
            </Pressable>

            <Pressable
              onPress={() => handleSelectRole('RELAY')}
              style={[styles.roleTab, nodeRole === 'RELAY' && styles.roleTabActive]}
            >
              <Text style={[styles.roleTabText, nodeRole === 'RELAY' && styles.roleTabTextActive]}>
                RELAY NODE
              </Text>
            </Pressable>

            <Pressable
              onPress={() => handleSelectRole('HQ')}
              style={[styles.roleTab, nodeRole === 'HQ' && styles.roleTabActiveHQ]}
            >
              <Text style={[styles.roleTabText, nodeRole === 'HQ' && styles.roleTabTextActiveHQ]}>
                EMERGENCY HQ
              </Text>
            </Pressable>
          </View>

          <View style={styles.identityDetails}>
            <Text style={styles.identityLabel}>Node ID: <Text style={styles.identityVal}>{nodeId}</Text></Text>
            <Text style={styles.identityLabel}>
              Role: <Text style={styles.identityVal}>{isHQ ? 'EMERGENCY HQ' : `${nodeRole} NODE`}</Text>
            </Text>
            {!isHQ && (
              <Text style={styles.identityLabel}>
                Destination: <Text style={styles.identityVal}>FORBIEN-HQ-01</Text>
              </Text>
            )}
            {isHQ && (
              <Text style={styles.identityLabel}>
                Auth: <Text style={[styles.identityVal, { color: hqAuthStatus.provisioned ? '#00ff80' : '#ff0033' }]}>
                  {hqAuthStatus.provisioned ? '🛡️ AUTHORIZED (Ed25519)' : '⚠️ UNPROVISIONED'}
                </Text>
              </Text>
            )}
          </View>
        </View>

        {/* HQ PROVISIONING PROMPT CARD */}
        {(showProvisionModal || (isHQ && !hqAuthStatus.provisioned)) && (
          <View style={styles.provisionCard}>
            <Text style={styles.provisionTitle}>🔐 HQ CRYPTOGRAPHIC PROVISIONING</Text>
            <Text style={styles.provisionSub}>
              Only authorized HQ devices (Mom's Phone) can assume identity FORBIEN-HQ-01. Enter deployment Secret Provision Code to unlock Ed25519 private key:
            </Text>
            <TextInput
              style={styles.provisionInput}
              value={provisionCode}
              onChangeText={setProvisionCode}
              placeholder="Enter HQ Provision Code..."
              placeholderTextColor={colors.silverDim}
              secureTextEntry
              autoCapitalize="none"
            />
            {provisionError ? <Text style={styles.provisionErrorText}>{provisionError}</Text> : null}
            <Pressable onPress={handleProvisionHQ} style={styles.provisionBtn}>
              <Text style={styles.provisionBtnText}>PROVISION & AUTHENTICATE HQ</Text>
            </Pressable>
            <Pressable onPress={() => { setShowProvisionModal(false); handleSelectRole('FIELD'); }} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>CANCEL (RETURN TO FIELD NODE)</Text>
            </Pressable>
          </View>
        )}

        {/* HQ COMMAND ALERTS DASHBOARD */}
        {isHQ ? renderModelManager() : null}
        {isHQ ? (
          <View style={styles.hqDashboard}>
            <View style={styles.hqStatusRow}>
              <Text style={styles.hqStatusTitle}>FORBIEN HQ</Text>
              <View style={[styles.hqStatusBadge, { backgroundColor: bleStatus === 'online' ? 'rgba(0, 255, 128, 0.2)' : 'rgba(255, 0, 51, 0.2)' }]}>
                <Text style={[styles.hqStatusText, { color: bleStatus === 'online' ? '#00ff80' : '#ff0033' }]}>
                  {bleStatus === 'online' ? 'ONLINE' : 'OFFLINE'}
                </Text>
              </View>
            </View>
            
            <View style={styles.hqIdentityCard}>
              <Text style={styles.hqIdentityLabel}>HQ ID:</Text>
              <Text style={styles.hqIdentityValue}>FORBIEN-HQ-01</Text>

              <Text style={styles.hqIdentityLabel}>AUTHENTICATION STATUS:</Text>
              <Text style={[styles.hqIdentityValue, { color: hqAuthStatus.provisioned ? '#00ff80' : '#ff0033' }]}>
                {hqAuthStatus.provisioned ? '🛡️ AUTHORIZED HQ (Ed25519 Verified)' : '⚠️ UNPROVISIONED'}
              </Text>

              <Text style={styles.hqIdentityLabel}>PUBLIC KEY:</Text>
              <Text style={styles.hqPubKeyText} numberOfLines={1} ellipsisMode="middle">
                {mesh.AUTHORIZED_HQ_PUBLIC_KEY}
              </Text>
              
              <Text style={styles.hqIdentityLabel}>BLE STATUS:</Text>
              <Text style={[styles.hqIdentityValue, { color: bleStatus === 'online' ? '#00ff80' : '#ff0033' }]}>
                {bleStatus === 'online' ? 'ADVERTISING' : 'DISCONNECTED'}
              </Text>
            </View>

            <Text style={styles.dashboardTitle}>🚨 HQ EMERGENCY INBOX ({hqReceivedMessages.length})</Text>

            {hqReceivedMessages.length > 0 && (
              <View style={styles.filterSection}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
                  {[
                    { key: 'ALL', label: `All (${triageStats.total})` },
                    { key: PROCESSING_STATUSES.NEW, label: `New (${triageStats.unreviewed})` },
                    { key: PROCESSING_STATUSES.ACKNOWLEDGED, label: `Ack (${triageStats.acknowledged})` },
                    { key: PROCESSING_STATUSES.DISPATCHED, label: `Dispatched (${triageStats.dispatched})` },
                    { key: PROCESSING_STATUSES.RESOLVED, label: `Resolved (${triageStats.resolved})` },
                  ].map((tab) => (
                    <Pressable
                      key={tab.key}
                      onPress={() => setStatusFilter(tab.key)}
                      style={[styles.filterChip, statusFilter === tab.key && styles.filterChipOn]}
                    >
                      <Text style={[styles.filterChipText, statusFilter === tab.key && styles.filterChipTextOn]}>
                        {tab.label}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
                {aiModel.state === MODEL_STATES.READY && triageStats.fallbackAnalyzed > 0 ? (
                  <Pressable
                    onPress={handleReanalyzeFallbackMessages}
                    disabled={bulkAnalyzing}
                    style={styles.bulkReanalyzeBtn}
                  >
                    <Text style={styles.bulkReanalyzeText}>
                      {bulkAnalyzing
                        ? 'Re-analyzing with Local LLM…'
                        : `Re-analyze ${triageStats.fallbackAnalyzed} fallback report(s) with Local LLM`}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            )}

            {hqReceivedMessages.length === 0 ? (
              <View style={styles.emptyAlerts}>
                <Text style={styles.emptyAlertsText}>NO EMERGENCY MESSAGES RECEIVED</Text>
                <Text style={styles.emptyAlertsSub}>
                  Listening on physical BLE mesh for incoming packets targeted to FORBIEN-HQ-01...
                </Text>
              </View>
            ) : filteredHQMessages.length === 0 ? (
              <View style={styles.emptyAlerts}>
                <Text style={styles.emptyAlertsText}>NO MESSAGES IN THIS STATUS</Text>
                <Text style={styles.emptyAlertsSub}>
                  Switch filter above to view all {hqReceivedMessages.length} emergency report(s).
                </Text>
              </View>
            ) : (
              filteredHQMessages.map((alert) => (
                <View key={alert.id} style={styles.alertCard}>
                  <Text style={styles.alertHeader}>EMERGENCY</Text>
                  
                  <Text style={styles.alertMessage}>"{alert.text || alert.meta?.message || 'No message text'}"</Text>
                  
                  <Text style={styles.alertTime}>{new Date(alert.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                  
                  <Text style={styles.alertLocation}>
                    Location:
                    {alert.meta?.locationAvailable === false 
                      ? ' Unavailable'
                      : alert.meta?.latitude && alert.meta?.longitude
                      ? `\nLat ${alert.meta.latitude.toFixed(4)}\nLng ${alert.meta.longitude.toFixed(4)}`
                      : ' Unavailable'}
                  </Text>
                  
                  <View style={styles.alertDetails}>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Status:</Text>
                      <Text style={styles.detailValue}>DELIVERED TO HQ</Text>
                    </View>
                    
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Source:</Text>
                      <Text style={styles.detailValue}>{alert.sourceNodeId || alert.meta?.unitId || 'NODE-UNKNOWN'}</Text>
                    </View>
                    
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Destination:</Text>
                      <Text style={styles.detailValue}>{alert.destinationNodeId || 'FORBIEN-HQ-01'}</Text>
                    </View>
                    
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Priority:</Text>
                      <Text style={styles.detailValue}>{(alert.meta?.priority || alert.priority || 'national').toUpperCase()}</Text>
                    </View>
                    
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Hops:</Text>
                      <Text style={styles.detailValue}>{alert.hopCount} / {alert.maxHops || 5}</Text>
                    </View>
                    
                    {alert.routeHistory && alert.routeHistory.length > 0 && (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Route:</Text>
                        <Text style={styles.detailRoute}>{alert.routeHistory.join(' → ')}</Text>
                      </View>
                    )}
                  </View>

                  {renderTriagePanel(alert)}

                  <Pressable
                    onPress={() => handleClearAlert(alert.id)}
                    style={styles.clearBtn}
                  >
                    <Text style={styles.clearBtnText}>CLEAR FROM HQ INBOX</Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>
        ) : (
          /* FIELD / RELAY SOS BROADCAST CONTROLS */
          <View>
            <View style={styles.modeRow}>
              <Pressable
                onPress={() => setMode('manual')}
                style={[styles.modeChip, mode === 'manual' && styles.modeChipOn]}
              >
                <Text style={styles.modeText}>Manual priority</Text>
              </Pressable>
              <Pressable
                onPress={() => setMode('auto')}
                style={[styles.modeChip, mode === 'auto' && styles.modeChipOn]}
              >
                <Text style={styles.modeText}>Auto escalate</Text>
              </Pressable>
            </View>

            {mode === 'manual' ? (
              <View style={styles.levels}>
                {LEVELS.map((L) => (
                  <Pressable
                    key={L.id}
                    onPress={() => setLevel(L.id)}
                    style={[styles.levelCard, level === L.id && styles.levelCardOn]}
                  >
                    <Text style={styles.levelTitle}>{L.label}</Text>
                    <Text style={styles.levelSub}>{L.sub}</Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <View style={styles.autoBox}>
                <Text style={styles.autoHead}>Escalation Ladder</Text>
                <Text style={styles.autoLine}>District → State → National</Text>
                <Text style={styles.autoHint}>
                  Auto mode defaults to <Text style={styles.bold}>National HQ</Text> for maximum priority broadcast.
                </Text>
              </View>
            )}

            <Pressable
              onPress={dispatchEmergencySOS}
              style={[styles.connect, status === 'dispatching' && styles.connectBusy]}
              disabled={status === 'dispatching'}
            >
              <Text style={styles.connectText}>
                {status === 'dispatching' ? 'GENERATING OFFLINE SOS…' : 'BROADCAST OFFLINE SOS'}
              </Text>
            </Pressable>

            {createdPacket ? (
              <View style={styles.statusBox}>
                <Text style={styles.statusHead}>EMERGENCY SOS ACTIVATED</Text>
                <Text style={styles.statusBody}>Canonical ID: {createdPacket.canonicalId || createdPacket.id}</Text>
                <Text style={styles.statusSub}>Source: {nodeId} → Target: FORBIEN-HQ-01</Text>
                <Text style={styles.statusSub}>
                  Level: {createdPacket.emergencyData?.priority?.toUpperCase() || effectiveLevel.toUpperCase()} · AES-256-GCM
                </Text>
                <Text style={styles.statusSub}>
                  Location: {createdPacket.emergencyData?.location ? 'GPS Available' : 'GPS Unavailable'}
                </Text>
                
                {/* Gateway Status */}
                {gatewayStatus && (
                  <View style={styles.gatewayStatusMini}>
                    <Text style={styles.gatewayStatusText}>
                      BLE: {getGatewayStateText(GATEWAY_TYPES.BLE, gatewayStatus[GATEWAY_TYPES.BLE])}
                    </Text>
                    <Text style={styles.gatewayStatusText}>
                      SMS: {getGatewayStateText(GATEWAY_TYPES.SMS, gatewayStatus[GATEWAY_TYPES.SMS])}
                    </Text>
                    <Text style={styles.gatewayStatusText}>
                      CALL: {getGatewayStateText(GATEWAY_TYPES.CALL, gatewayStatus[GATEWAY_TYPES.CALL])}
                    </Text>
                  </View>
                )}
              </View>
            ) : null}
          </View>
        )}

        <Pressable onPress={openMissionChat} style={styles.mission}>
          <Text style={styles.missionTitle}>Offline Mesh Messages</Text>
          <Text style={styles.missionSub}>Open encrypted offline mesh messaging · BLE Active</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgDeep },
  scroll: { paddingBottom: 30 },
  top: { paddingHorizontal: 16, paddingBottom: 12 },
  close: { alignSelf: 'flex-end', marginBottom: 8 },
  closeText: { color: colors.neonRed, fontWeight: '700' },
  title: {
    color: colors.neonRed,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 2,
  },
  sub: { color: colors.silverDim, marginTop: 6, fontSize: 13 },
  roleCard: {
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: colors.border,
  },
  roleCardHead: { color: colors.silverDim, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  roleSelector: { flexDirection: 'row', marginTop: 10, justifyContent: 'space-between' },
  roleTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    alignItems: 'center',
    marginHorizontal: 3,
  },
  roleTabActive: { borderColor: colors.silver, backgroundColor: 'rgba(255, 255, 255, 0.1)' },
  roleTabActiveHQ: { borderColor: colors.neonRed, backgroundColor: 'rgba(255, 0, 51, 0.2)' },
  roleTabText: { color: colors.silverDim, fontWeight: '700', fontSize: 11 },
  roleTabTextActive: { color: colors.silver, fontWeight: '900' },
  roleTabTextActiveHQ: { color: colors.neonRed, fontWeight: '900' },
  identityDetails: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  identityLabel: { color: colors.silverDim, fontSize: 12, marginTop: 4 },
  identityVal: { color: colors.silver, fontWeight: '800' },
  hqDashboard: { paddingHorizontal: 16, marginTop: 4 },
  hqStatusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  hqStatusTitle: { color: colors.neonRed, fontSize: 18, fontWeight: '900', letterSpacing: 1 },
  hqStatusBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  hqStatusText: { fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  hqIdentityCard: { padding: 14, borderRadius: 12, backgroundColor: colors.bgPanel, borderWidth: 1, borderColor: colors.border, marginBottom: 16 },
  hqIdentityLabel: { color: colors.silverDim, fontSize: 11, fontWeight: '700', marginTop: 6 },
  hqIdentityValue: { color: colors.silver, fontSize: 13, fontWeight: '800', marginTop: 2 },
  hqPubKeyText: { color: colors.silverDim, fontSize: 11, fontFamily: 'monospace', marginTop: 2 },
  warningCard: {
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 16,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 165, 0, 0.1)',
    borderWidth: 1,
    borderColor: '#FFA500',
  },
  warningTitle: { color: '#FFA500', fontSize: 14, fontWeight: '900', letterSpacing: 1 },
  warningText: { color: colors.silver, fontSize: 13, lineHeight: 18, marginTop: 6 },
  warningSub: { color: colors.silverDim, fontSize: 12, marginTop: 4 },
  provisionCard: {
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 16,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 0, 51, 0.1)',
    borderWidth: 1,
    borderColor: colors.neonRed,
  },
  provisionTitle: { color: colors.neonRed, fontSize: 14, fontWeight: '900', letterSpacing: 1 },
  provisionSub: { color: colors.silverDim, fontSize: 12, lineHeight: 18, marginTop: 6 },
  provisionInput: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.bgDeep,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.silver,
    fontSize: 13,
  },
  provisionErrorText: { color: colors.neonRed, fontSize: 12, fontWeight: '700', marginTop: 6 },
  provisionBtn: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: colors.neonRed,
    alignItems: 'center',
  },
  provisionBtnText: { color: colors.silver, fontWeight: '900', fontSize: 12, letterSpacing: 1 },
  cancelBtn: { marginTop: 8, paddingVertical: 10, alignItems: 'center' },
  cancelBtnText: { color: colors.silverDim, fontSize: 12, fontWeight: '700' },
  dashboardTitle: { color: colors.neonRed, fontSize: 16, fontWeight: '900', letterSpacing: 1, marginBottom: 12 },
  emptyAlerts: {
    padding: 24,
    borderRadius: 14,
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  emptyAlertsText: { color: colors.silver, fontWeight: '800', fontSize: 14 },
  emptyAlertsSub: { color: colors.silverDim, fontSize: 12, textAlign: 'center', marginTop: 6 },
  alertCard: {
    padding: 16,
    borderRadius: 14,
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: colors.neonRed,
    marginBottom: 12,
  },
  alertHeader: { color: colors.neonRed, fontSize: 12, fontWeight: '900', letterSpacing: 1, marginBottom: 12 },
  alertMessage: { color: colors.silver, fontSize: 16, fontWeight: '600', lineHeight: 22, marginBottom: 12 },
  alertTime: { color: colors.silverDim, fontSize: 14, fontWeight: '700', marginBottom: 8 },
  alertLocation: { color: colors.silverDim, fontSize: 13, lineHeight: 18, marginBottom: 12 },
  alertDetails: { marginBottom: 12 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 2 },
  detailLabel: { color: colors.silverDim, fontSize: 12, fontWeight: '600' },
  detailValue: { color: colors.silver, fontSize: 12, fontWeight: '700' },
  detailRoute: { color: colors.neonRed, fontSize: 12, fontWeight: '700' },
  clearBtn: { marginTop: 12, paddingVertical: 10, borderRadius: 8, backgroundColor: 'rgba(255, 0, 51, 0.2)', borderWidth: 1, borderColor: colors.neonRed, alignItems: 'center' },
  clearBtnText: { color: colors.neonRed, fontWeight: '900', fontSize: 12, letterSpacing: 1 },
  modeRow: { flexDirection: 'row', paddingHorizontal: 16, marginBottom: 12 },
  modeChip: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgPanel,
    marginRight: 10,
  },
  modeChipOn: { borderColor: colors.neonRed, backgroundColor: 'rgba(255, 0, 51, 0.15)' },
  modeText: { color: colors.silver, fontWeight: '700', fontSize: 13 },
  levels: { paddingHorizontal: 16 },
  levelCard: {
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgPanel,
    marginBottom: 10,
  },
  levelCardOn: { borderColor: colors.neonRed, backgroundColor: 'rgba(255, 0, 51, 0.12)' },
  levelTitle: { color: colors.silver, fontSize: 17, fontWeight: '800' },
  levelSub: { color: colors.silverDim, marginTop: 6, fontSize: 12, lineHeight: 18 },
  autoBox: {
    marginHorizontal: 16,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgPanel,
  },
  autoHead: { color: colors.silver, fontWeight: '800', fontSize: 15 },
  autoLine: { color: colors.neonRed, marginTop: 8, fontWeight: '700' },
  autoHint: { color: colors.silverDim, marginTop: 10, lineHeight: 20, fontSize: 13 },
  bold: { color: colors.silver, fontWeight: '800' },
  connect: {
    marginHorizontal: 16,
    marginTop: 16,
    paddingVertical: 18,
    borderRadius: 14,
    backgroundColor: colors.neonRed,
    alignItems: 'center',
  },
  connectBusy: { opacity: 0.7 },
  connectText: { color: colors.silver, fontWeight: '900', letterSpacing: 2, fontSize: 14 },
  statusBox: {
    marginHorizontal: 16,
    marginTop: 14,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.neonRed,
  },
  statusHead: { color: colors.neonRed, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  statusBody: { color: colors.silver, marginTop: 6, fontWeight: '700', fontSize: 13 },
  statusSub: { color: colors.silverDim, marginTop: 4, fontSize: 12 },
  mission: {
    marginHorizontal: 16,
    marginTop: 18,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(255, 0, 51, 0.12)',
  },
  missionTitle: { color: colors.silver, fontWeight: '900', fontSize: 16 },
  missionSub: { color: colors.silverDim, marginTop: 6, fontSize: 12, lineHeight: 18 },
  gatewayCard: {
    marginHorizontal: 16,
    marginTop: 14,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.neonRed,
  },
  gatewayTitle: { color: colors.neonRed, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  gatewaySub: { color: colors.silverDim, marginTop: 4, fontSize: 11 },
  gatewayRow: { marginTop: 8 },
  gatewayText: { fontSize: 12, fontWeight: '700' },
  callBtn: {
    marginTop: 12,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: colors.success,
    alignItems: 'center',
  },
  callBtnText: { color: colors.bgDeep, fontWeight: '900', letterSpacing: 1, fontSize: 13 },
  gatewayStatusMini: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  gatewayStatusText: { color: colors.silverDim, fontSize: 11, marginTop: 2 },
  // On-device AI triage panel
  aiPanel: {
    marginTop: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(0, 180, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(0, 180, 255, 0.35)',
  },
  aiAnalyzing: { color: colors.silverDim, fontSize: 12, fontStyle: 'italic' },
  aiPanelHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  aiPanelTitle: { color: '#2EC5FF', fontSize: 11, fontWeight: '900', letterSpacing: 1, flexShrink: 1 },
  aiSourceText: { color: colors.silverDim, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  aiSummary: { color: colors.silver, fontSize: 13, lineHeight: 19, marginBottom: 10 },
  aiWarning: { color: '#FFA500', fontSize: 11, marginBottom: 8 },
  aiSectionTitle: { color: colors.silverDim, fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 10, marginBottom: 4 },
  aiMetaRow: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 2 },
  aiMetaLabel: { color: colors.silverDim, fontSize: 12, fontWeight: '600', flexShrink: 1, marginRight: 8 },
  aiMetaVal: { color: colors.silver, fontSize: 12, fontWeight: '700', flexShrink: 1, textAlign: 'right' },
  aiLocationOk: { color: colors.success, fontSize: 12, fontWeight: '700', marginVertical: 2 },
  aiLocationMissing: { color: colors.silverDim, fontSize: 12, marginVertical: 2 },
  aiDupBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 165, 0, 0.12)',
    borderWidth: 1,
    borderColor: '#FFA500',
  },
  aiDupTitle: { color: '#FFA500', fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  aiDupText: { color: colors.silver, fontSize: 12, marginTop: 4 },
  aiDupHint: { color: colors.silverDim, fontSize: 11, marginTop: 4, fontStyle: 'italic' },
  aiMissing: { color: '#FFA500', fontSize: 11, marginTop: 8 },
  aiNoteInput: {
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.bgDeep,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.silver,
    fontSize: 12,
  },
  aiEditVerifiedBtn: {
    marginTop: 8,
    paddingVertical: 7,
    alignItems: 'center',
  },
  aiEditVerifiedText: { color: colors.silverDim, fontSize: 11, fontWeight: '700', textDecorationLine: 'underline' },
  filterSection: { marginBottom: 12 },
  filterScroll: { flexDirection: 'row' },
  filterChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgPanel,
    marginRight: 6,
  },
  filterChipOn: { borderColor: colors.neonRed, backgroundColor: 'rgba(255, 0, 51, 0.18)' },
  filterChipText: { color: colors.silverDim, fontSize: 11, fontWeight: '700' },
  filterChipTextOn: { color: colors.silver, fontWeight: '900' },
  bulkReanalyzeBtn: {
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2EC5FF',
    backgroundColor: 'rgba(0, 180, 255, 0.12)',
    alignItems: 'center',
  },
  bulkReanalyzeText: { color: '#2EC5FF', fontSize: 11, fontWeight: '800' },
  aiBtnRow: { flexDirection: 'row', marginTop: 12 },
  aiConfirmBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderWidth: 1,
    borderColor: colors.success,
    alignItems: 'center',
    marginRight: 6,
  },
  aiConfirmText: { color: colors.success, fontWeight: '900', fontSize: 11, letterSpacing: 1 },
  aiCorrectBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    marginLeft: 6,
  },
  aiCorrectText: { color: colors.silver, fontWeight: '900', fontSize: 11, letterSpacing: 1 },
  aiCorrectBox: {
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: colors.bgDeep,
    borderWidth: 1,
    borderColor: colors.border,
  },
  aiCorrectHead: { color: colors.silverDim, fontSize: 11, fontWeight: '700', marginBottom: 8 },
  aiChipsWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  aiChip: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    marginRight: 6,
    marginBottom: 6,
  },
  aiChipText: { color: colors.silver, fontSize: 11, fontWeight: '700' },
  aiCancelCorrect: { paddingVertical: 6, alignItems: 'center', marginTop: 2 },
  aiCancelCorrectText: { color: colors.silverDim, fontSize: 11, fontWeight: '700' },
  aiStatusChip: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    marginRight: 6,
    marginBottom: 6,
  },
  aiStatusChipOn: { borderColor: colors.neonRed, backgroundColor: 'rgba(255, 0, 51, 0.2)' },
  aiStatusChipText: { color: colors.silverDim, fontSize: 11, fontWeight: '700' },
  aiStatusChipTextOn: { color: colors.neonRed, fontWeight: '900' },
  aiReanalyzeBtn: {
    marginTop: 10,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 180, 255, 0.15)',
    borderWidth: 1,
    borderColor: '#2EC5FF',
    alignItems: 'center',
  },
  aiReanalyzeText: { color: '#2EC5FF', fontWeight: '900', fontSize: 11, letterSpacing: 1 },
  aiDisclaimer: { color: colors.silverDim, fontSize: 10, lineHeight: 15, marginTop: 10, fontStyle: 'italic' },
  // Local AI model manager
  modelCard: {
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: 'rgba(0, 180, 255, 0.35)',
  },
  modelTitle: { color: '#2EC5FF', fontSize: 12, fontWeight: '900', letterSpacing: 1, marginBottom: 8 },
  modelSection: { marginTop: 8 },
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  modelRowInfo: { flex: 1, marginRight: 8 },
  modelRowText: { color: colors.silver, fontSize: 12, fontWeight: '700', flexShrink: 1 },
  modelRowSub: { color: colors.silverDim, fontSize: 10, marginTop: 2 },
  modelRowBtns: { flexDirection: 'row' },
  modelMiniBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    marginLeft: 6,
  },
  modelMiniBtnText: { color: colors.silver, fontSize: 11, fontWeight: '800' },
});
