/**
 * ForBien AI Triage Automated Test Suite (offline, no device/native required)
 *
 * Verifies the on-device AI triage engine and HQ triage store WITHOUT any
 * native runtime, network access, or downloaded model:
 *   1.  Multilingual emergency message classification (rule fallback)
 *   2.  Structured information extraction
 *   3.  Summarization
 *   4.  Duplicate report detection (text + time + geo)
 *   5.  Safety invariants (never auto-dismiss, suggestion-only, originals preserved)
 *   6.  Anti-hallucination enforcement (location clues must exist in the message)
 *   7.  Local LLM JSON parsing + graceful degradation on bad/failed inference
 *   8.  HQ triage store: suggestion lifecycle, confirm/correct, processing status, persistence
 *
 * Run:  npm run test:ai
 */

import assert from 'node:assert';
import {
  analyzeEmergencyMessage,
  analyzeWithHeuristicFallback,
  detectPotentialDuplicate,
  parseLLMJsonResponse,
  sanitizeAndEnforceSafety,
  buildEmergencyAnalysisPrompt,
  _setCustomInferenceRunner,
  getModelStatus,
  EMERGENCY_CATEGORIES,
  CATEGORY_LABELS,
} from './forbienAI.js';
import {
  ensureTriageForMessages,
  reanalyzeMessageWithAI,
  confirmAIClassification,
  correctAIClassification,
  updateProcessingStatus,
  loadTriageRecords,
  getTriageSummaryStats,
  PROCESSING_STATUSES,
  _TEST_setAsyncStorage,
  _TEST_resetTriageCache,
} from './hqTriageStore.js';
import {
  createOfflineEmergencyMessage,
  fragmentPacket,
  reassembleFragment,
  processIncomingPacket,
  setNodeRole,
  provisionHQRole,
  loadHQReceivedMessages,
  saveHQReceivedMessages,
} from '../api/meshLogic.js';
import { _TEST_overrideAuthorizedHQPublicKey } from './crypto.js';

const TEST_HQ_PRIVATE_KEY = 'b0f3ebe6f64286a79eb8f728dd1984e298f3bb0762ddb320b0c5ea544d6a8b94';
const TEST_HQ_PUBLIC_KEY  = 'ddb24c10408a4897b7884d2d6e3e8affdc44040e05cd1370f9b38ff1efc6e6e6';

let pass = 0;
let fail = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    pass += 1;
    console.log(`  \u2713 ${name}`);
  } catch (e) {
    fail += 1;
    failures.push(`${name}: ${e.message}`);
    console.log(`  \u2717 ${name} -> ${e.message}`);
  }
}

async function checkAsync(name, fn) {
  try {
    await fn();
    pass += 1;
    console.log(`  \u2713 ${name}`);
  } catch (e) {
    fail += 1;
    failures.push(`${name}: ${e.message}`);
    console.log(`  \u2717 ${name} -> ${e.message}`);
  }
}

let idCounter = 0;
function makeMsg(text, meta = {}) {
  idCounter += 1;
  const id = `MSG-${idCounter}`;
  return {
    id,
    text,
    ts: Date.now(),
    meta,
    sourceNodeId: `NODE-${id}`,
    destinationNodeId: 'FORBIEN-HQ-01',
    hopCount: 0,
    priority: 'national',
  };
}

async function run() {
  console.log('\n=== ForBien AI Triage Test Suite ===\n');

  // ------------------------------------------------------------------
  console.log('[1] Multilingual emergency message classification');
  // ------------------------------------------------------------------
  const classify = (text) => analyzeWithHeuristicFallback(makeMsg(text)).category;

  check('English "fire" -> FIRE', () => assert.strictEqual(classify('There is a fire in the building, flames everywhere'), 'FIRE'));
  check('Hindi "आग" -> FIRE', () => assert.strictEqual(classify('आग लगी है, जल्दी मदद करो'), 'FIRE'));
  check('Arabic "حريق" -> FIRE', () => assert.strictEqual(classify('حريق كبير في المبنى'), 'FIRE'));
  check('Spanish "atrapados bajo escombros" -> RESCUE_TRAPPED', () => assert.strictEqual(classify('Estamos atrapados bajo escombros, ayuda'), 'RESCUE_TRAPPED'));
  check('English "bleeding and unconscious" -> MEDICAL', () => assert.strictEqual(classify('My friend is bleeding and unconscious, send ambulance'), 'MEDICAL'));
  check('English "flood water rising" -> NATURAL_DISASTER', () => assert.strictEqual(classify('Flood water is rising fast in our street'), 'NATURAL_DISASTER'));
  check('English "gas leak" -> INFRASTRUCTURE_HAZARD', () => assert.strictEqual(classify('There is a gas leak near the power line'), 'INFRASTRUCTURE_HAZARD'));
  check('English "armed attacker" -> SECURITY_THREAT', () => assert.strictEqual(classify('Armed attacker shooting people, hostage situation'), 'SECURITY_THREAT'));
  check('English "missing child" -> MISSING_PERSON', () => assert.strictEqual(classify('Missing person, lost child last seen near the river'), 'MISSING_PERSON'));
  check('Generic "send help" -> GENERAL_SOS', () => assert.strictEqual(classify('Please send help as soon as possible'), 'GENERAL_SOS'));

  check('Fire urgency is CRITICAL', () => assert.strictEqual(analyzeWithHeuristicFallback(makeMsg('fire everywhere')).urgency, 'CRITICAL'));
  check('Devanagari message detected as language hi', () => assert.strictEqual(analyzeWithHeuristicFallback(makeMsg('आग लगी है')).detectedLanguage, 'hi'));
  check('Arabic message detected as language ar', () => assert.strictEqual(analyzeWithHeuristicFallback(makeMsg('حريق كبير')).detectedLanguage, 'ar'));
  check('Category label present', () => assert.strictEqual(analyzeWithHeuristicFallback(makeMsg('fire everywhere')).categoryLabel, CATEGORY_LABELS.FIRE));

  // ------------------------------------------------------------------
  console.log('\n[2] Structured information extraction');
  // ------------------------------------------------------------------
  const extracted = analyzeWithHeuristicFallback(
    makeMsg('5 people trapped under the rubble at Sector 7')
  );
  check('peopleAffected extracted', () => assert.ok(/5\s+people/i.test(extracted.extracted.peopleAffected || '')));
  check('injuredOrTrapped extracted true', () => assert.strictEqual(extracted.extracted.injuredOrTrapped, true));
  check('location clue extracted from text', () => assert.ok(extracted.confirmedFields.hasTextLocationClue));
  check('location clue text preserved', () => assert.ok(String(extracted.extracted.locationCluesFromText).length > 0));

  const noGps = analyzeWithHeuristicFallback(makeMsg('Help us please, injured person here'));
  check('Missing GPS listed as missing field', () => assert.ok(noGps.missingFields.includes('GPS coordinates')));

  const withGps = analyzeWithHeuristicFallback(
    makeMsg('Injured person needs ambulance', { latitude: 12.9716, longitude: 77.5946, locationAvailable: true })
  );
  check('GPS presence flagged', () => assert.strictEqual(withGps.confirmedFields.hasGpsCoordinates, true));
  check('GPS coordinates preserved exactly', () => {
    assert.strictEqual(withGps.confirmedFields.latitude, 12.9716);
    assert.strictEqual(withGps.confirmedFields.longitude, 77.5946);
  });

  // ------------------------------------------------------------------
  console.log('\n[3] Summarization');
  // ------------------------------------------------------------------
  const summary = analyzeWithHeuristicFallback(makeMsg('Wildfire approaching the village, we need rescue')).summary;
  check('Summary is a non-empty string', () => assert.ok(typeof summary === 'string' && summary.trim().length > 0));
  check('Summary reflects primary category', () => assert.ok(/fire|rescue|report/i.test(summary)));

  // ------------------------------------------------------------------
  console.log('\n[4] Duplicate report detection');
  // ------------------------------------------------------------------
  const base = makeMsg('Fire in warehouse near the port, people stuck inside');
  const dupExact = makeMsg('Fire in warehouse near the port, people stuck inside');
  const dupSameTime = detectPotentialDuplicate(dupExact, [base]);
  check('Identical text within window flagged as duplicate', () => assert.strictEqual(dupSameTime.isPotentialDuplicate, true));
  check('Duplicate references the other message id', () => assert.strictEqual(dupSameTime.similarMessageId, base.id));

  const oldTs = Date.now() - 60 * 60 * 1000; // 1 hour ago (> 30 min window)
  const farInTime = { ...makeMsg('Fire in warehouse near the port, people stuck inside'), ts: oldTs };
  check('Same text outside time window NOT flagged', () =>
    assert.strictEqual(detectPotentialDuplicate(dupExact, [farInTime]).isPotentialDuplicate, false));

  const unrelated = detectPotentialDuplicate(makeMsg('Flood water rising in the north sector'), [base]);
  check('Unrelated report NOT flagged', () => assert.strictEqual(unrelated.isPotentialDuplicate, false));

  const geoA = makeMsg('People trapped in collapsed structure', { latitude: 28.6139, longitude: 77.209, locationAvailable: true });
  const geoB = makeMsg('Trapped people, building collapsed here', { latitude: 28.614, longitude: 77.2091, locationAvailable: true });
  check('Similar text + near-identical GPS flagged', () => assert.strictEqual(detectPotentialDuplicate(geoB, [geoA]).isPotentialDuplicate, true));

  // ------------------------------------------------------------------
  console.log('\n[5] Safety invariants');
  // ------------------------------------------------------------------
  const safe = analyzeWithHeuristicFallback(makeMsg('Fire everywhere'));
  check('isSuggestionOnly is true', () => assert.strictEqual(safe.safety.isSuggestionOnly, true));
  check('canAutoDismiss is false (heuristic)', () => assert.strictEqual(safe.safety.canAutoDismiss, false));
  check('verificationStatus starts as SUGGESTED', () => assert.strictEqual(safe.safety.verificationStatus, 'SUGGESTED'));
  check('originalMessagePreserved is true', () => assert.strictEqual(safe.confirmedFields.originalMessagePreserved, true));

  // ------------------------------------------------------------------
  console.log('\n[6] Anti-hallucination enforcement');
  // ------------------------------------------------------------------
  const hallucinated = sanitizeAndEnforceSafety(
    {
      category: 'MEDICAL',
      urgency: 'CRITICAL',
      summary: 'Invented summary',
      detectedLanguage: 'en',
      peopleAffected: null,
      injuredOrTrapped: null,
      hazards: [],
      requestedAid: [],
      locationCluesFromText: 'Sector 99 Tower Delta', // NOT present in the message text
    },
    makeMsg('Someone is hurt, please help'),
    null,
    'local_llm',
    'test-model'
  );
  check('Hallucinated location clue is dropped', () => assert.strictEqual(hallucinated.confirmedFields.hasTextLocationClue, false));
  check('Hallucinated location clue returns null', () => assert.strictEqual(hallucinated.extracted.locationCluesFromText, null));

  const grounded = sanitizeAndEnforceSafety(
    { category: 'FIRE', urgency: 'CRITICAL', summary: 'x', detectedLanguage: 'en', locationCluesFromText: 'at Sector 7' },
    makeMsg('Fire broke out at Sector 7'),
    null,
    'local_llm',
    'test-model'
  );
  check('Grounded location clue is kept', () => assert.strictEqual(grounded.confirmedFields.hasTextLocationClue, true));

  const partialHallucinatedLoc = sanitizeAndEnforceSafety(
    { category: 'FIRE', urgency: 'CRITICAL', summary: 'x', detectedLanguage: 'en', locationCluesFromText: 'Sector 99' },
    makeMsg('Fire in Sector 1'),
    null,
    'local_llm',
    'test-model'
  );
  check('Partially hallucinated location clue ("Sector 99" vs "Sector 1") is dropped', () =>
    assert.strictEqual(partialHallucinatedLoc.extracted.locationCluesFromText, null));

  const hallucinatedCount = sanitizeAndEnforceSafety(
    { category: 'MEDICAL', urgency: 'HIGH', summary: 'x', detectedLanguage: 'en', peopleAffected: '12 people' },
    makeMsg('Someone is injured and needs help'),
    null,
    'local_llm',
    'test-model'
  );
  check('Hallucinated numeric peopleAffected is dropped', () =>
    assert.strictEqual(hallucinatedCount.extracted.peopleAffected, null));

  const invalidCat = sanitizeAndEnforceSafety({ category: 'ALIEN_INVASION', urgency: 'SUPER' }, makeMsg('x'), null, 'local_llm');
  check('Invalid category coerced to GENERAL_SOS', () => assert.strictEqual(invalidCat.category, 'GENERAL_SOS'));
  check('Invalid urgency coerced to HIGH', () => assert.strictEqual(invalidCat.urgency, 'HIGH'));
  check('All emitted categories are valid', () => assert.ok(EMERGENCY_CATEGORIES.includes(invalidCat.category)));

  // ------------------------------------------------------------------
  console.log('\n[7] Prompt building + LLM JSON parsing + graceful degradation');
  // ------------------------------------------------------------------
  const promptNoGps = buildEmergencyAnalysisPrompt(makeMsg('trapped under debris'));
  check('Prompt warns not to invent coordinates when GPS absent', () => assert.ok(/do NOT invent coordinates/i.test(promptNoGps.userPrompt)));
  check('System prompt forbids inventing facts', () => assert.ok(/NEVER invent/i.test(promptNoGps.systemPrompt)));
  check('Prompt includes raw message text', () => assert.ok(promptNoGps.userPrompt.includes('trapped under debris')));

  check('parseLLMJsonResponse handles direct JSON', () => assert.deepStrictEqual(parseLLMJsonResponse('{"a":1}'), { a: 1 }));
  check('parseLLMJsonResponse handles fenced JSON', () => assert.deepStrictEqual(parseLLMJsonResponse('```json\n{"a":2}\n```'), { a: 2 }));
  check('parseLLMJsonResponse handles embedded JSON', () => assert.deepStrictEqual(parseLLMJsonResponse('Here is: {"a":3} done'), { a: 3 }));
  check('parseLLMJsonResponse returns null for prose', () => assert.strictEqual(parseLLMJsonResponse('no json here'), null));

  const validJson = JSON.stringify({
    category: 'FIRE',
    urgency: 'CRITICAL',
    summary: 'Warehouse on fire, people may be trapped.',
    detectedLanguage: 'en',
    peopleAffected: 'several',
    injuredOrTrapped: true,
    hazards: ['smoke'],
    requestedAid: ['fire brigade'],
    locationCluesFromText: null,
  });

  await checkAsync('Local LLM valid JSON path -> analysisSource local_llm', async () => {
    _setCustomInferenceRunner(async () => ({ text: validJson }));
    const res = await analyzeEmergencyMessage(makeMsg('Warehouse on fire'));
    assert.strictEqual(res.analysis.analysisSource, 'local_llm');
    assert.strictEqual(res.analysis.category, 'FIRE');
    assert.strictEqual(res.analysis.safety.canAutoDismiss, false);
    assert.strictEqual(res.analysis.safety.isSuggestionOnly, true);
  });

  await checkAsync('Model status becomes READY when a runner is set', async () => {
    _setCustomInferenceRunner(async () => ({ text: validJson }));
    assert.strictEqual(getModelStatus().state, 'READY');
  });

  await checkAsync('Non-JSON LLM output degrades to offline fallback with warning', async () => {
    _setCustomInferenceRunner(async () => ({ text: 'I am not JSON at all' }));
    const res = await analyzeEmergencyMessage(makeMsg('Fire everywhere'));
    assert.strictEqual(res.analysis.analysisSource, 'offline_heuristic_fallback');
    assert.ok(typeof res.warning === 'string' && res.warning.length > 0);
  });

  await checkAsync('Throwing LLM runtime degrades safely with warning', async () => {
    _setCustomInferenceRunner(async () => {
      throw new Error('native crashed');
    });
    const res = await analyzeEmergencyMessage(makeMsg('medical emergency bleeding'));
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.analysis.analysisSource, 'offline_heuristic_fallback');
    assert.ok(typeof res.warning === 'string' && res.warning.includes('native crashed'));
    assert.strictEqual(res.analysis.category, 'MEDICAL');
  });

  await checkAsync('No runner -> offline fallback (no native runtime)', async () => {
    _setCustomInferenceRunner(null);
    const res = await analyzeEmergencyMessage(makeMsg('help'));
    assert.strictEqual(res.analysis.analysisSource, 'offline_heuristic_fallback');
  });

  // ------------------------------------------------------------------
  console.log('\n[8] HQ triage store lifecycle + persistence');
  // ------------------------------------------------------------------
  const memStore = {};
  _TEST_setAsyncStorage({
    getItem: async (k) => (k in memStore ? memStore[k] : null),
    setItem: async (k, v) => {
      memStore[k] = v;
    },
    removeItem: async (k) => {
      delete memStore[k];
    },
  });
  _TEST_resetTriageCache();

  const m1 = makeMsg('Fire in the market, people trapped');
  const m2 = makeMsg('Someone bleeding badly, need ambulance');
  const inbox = [m1, m2];

  await checkAsync('ensureTriageForMessages creates NEW suggestion records', async () => {
    const records = await ensureTriageForMessages(inbox);
    assert.strictEqual(Object.keys(records).length, 2);
    assert.strictEqual(records[m1.id].processingStatus, PROCESSING_STATUSES.NEW);
    assert.strictEqual(records[m1.id].verification.status, 'SUGGESTED');
    assert.ok(records[m1.id].analysis);
  });

  await checkAsync('ensureTriageForMessages is idempotent', async () => {
    const records = await ensureTriageForMessages(inbox);
    assert.strictEqual(Object.keys(records).length, 2);
  });

  await checkAsync('confirmAIClassification acknowledges + flags verified (never auto-dismiss)', async () => {
    const rec = await confirmAIClassification(m1.id);
    assert.strictEqual(rec.processingStatus, PROCESSING_STATUSES.ACKNOWLEDGED);
    assert.strictEqual(rec.verification.status, 'CONFIRMED');
    assert.strictEqual(rec.analysis.safety.canAutoDismiss, false);
    assert.strictEqual(rec.analysis.safety.isSuggestionOnly, false);
  });

  await checkAsync('correctAIClassification rejects invalid category', async () => {
    await assert.rejects(() => correctAIClassification(m2.id, 'NOT_A_CATEGORY'));
  });

  await checkAsync('correctAIClassification stores correction', async () => {
    const rec = await correctAIClassification(m2.id, 'MEDICAL', 'confirmed as medical');
    assert.strictEqual(rec.verification.status, 'CORRECTED');
    assert.strictEqual(rec.verification.finalCategory, 'MEDICAL');
    assert.strictEqual(rec.analysis.safety.canAutoDismiss, false);
  });

  await checkAsync('updateProcessingStatus advances to DISPATCHED', async () => {
    const rec = await updateProcessingStatus(m1.id, PROCESSING_STATUSES.DISPATCHED);
    assert.strictEqual(rec.processingStatus, PROCESSING_STATUSES.DISPATCHED);
  });

  await checkAsync('updateProcessingStatus rejects invalid status', async () => {
    await assert.rejects(() => updateProcessingStatus(m1.id, 'NOT_A_STATUS'));
  });

  await checkAsync('reanalyzeMessageWithAI preserves status + verification', async () => {
    const rec = await reanalyzeMessageWithAI(m1, inbox);
    assert.strictEqual(rec.processingStatus, PROCESSING_STATUSES.DISPATCHED);
    assert.strictEqual(rec.verification.status, 'CONFIRMED');
  });

  await checkAsync('Triage records persist across cache reset (AsyncStorage)', async () => {
    _TEST_resetTriageCache();
    const reloaded = await loadTriageRecords();
    assert.strictEqual(reloaded[m1.id].processingStatus, PROCESSING_STATUSES.DISPATCHED);
    assert.strictEqual(reloaded[m2.id].verification.finalCategory, 'MEDICAL');
  });

  await checkAsync('getTriageSummaryStats reports accurate counts', async () => {
    const reloaded = await loadTriageRecords();
    const stats = getTriageSummaryStats(inbox, reloaded);
    assert.strictEqual(stats.total, 2);
    assert.strictEqual(stats.dispatched, 1);
    assert.strictEqual(stats.acknowledged, 1);
  });

  // ------------------------------------------------------------------
  console.log('\n[9] End-to-End Field -> BLE Fragment/Relay -> HQ -> AI Triage Workflow');
  // ------------------------------------------------------------------
  _TEST_overrideAuthorizedHQPublicKey(TEST_HQ_PUBLIC_KEY);
  await setNodeRole('FIELD');
  await saveHQReceivedMessages([]);
  for (const k of Object.keys(memStore)) delete memStore[k];
  _TEST_resetTriageCache();
  _setCustomInferenceRunner(null);

  const sos1Res = await createOfflineEmergencyMessage({
    level: 'national',
    message: '3 people trapped under rubble at Sector 7, smoke rising',
    location: { latitude: 12.9716, longitude: 77.5946, accuracy: 8, timestamp: Date.now() },
  });
  const sos2Res = await createOfflineEmergencyMessage({
    level: 'national',
    message: 'Dos personas heridas cerca del puente Norte',
    location: null,
  });
  const sos3DupRes = await createOfflineEmergencyMessage({
    level: 'national',
    message: '3 people trapped under rubble at Sector 7, smoke rising',
    location: { latitude: 12.9717, longitude: 77.5946, accuracy: 10, timestamp: Date.now() },
  });

  check('Field node created 3 encrypted AES-256-GCM SOS packets', () => {
    assert.strictEqual(sos1Res.ok, true);
    assert.strictEqual(sos1Res.packet.encrypted, true);
    assert.strictEqual(sos1Res.packet.algo, 'AES-256-GCM');
    assert.strictEqual(sos2Res.ok, true);
    assert.strictEqual(sos3DupRes.ok, true);
  });

  // Fragment and reassemble SOS 1 (simulating BLE MTU=128 transfer)
  const frags1 = fragmentPacket(sos1Res.packet, 105);
  let reassembled1 = null;
  for (const f of frags1) {
    reassembled1 = reassembleFragment(f, 'FIELD-PEER');
  }
  check('BLE fragmentation & reassembly preserves encrypted SOS packet', () => {
    assert.ok(frags1.length >= 1);
    assert.ok(reassembled1 && reassembled1.id === sos1Res.packet.id);
    assert.strictEqual(reassembled1.encrypted, true);
  });

  const sosRelayProbe = await createOfflineEmergencyMessage({
    level: 'national',
    message: 'Relay probe message for hop test',
    location: null,
  });

  // Intermediate RELAY node forwards without decrypting or delivering
  await setNodeRole('RELAY');
  const relayOutProbe = await processIncomingPacket(sosRelayProbe.packet, 'FIELD-PEER');
  check('RELAY node increments hopCount and does NOT deliver to itself', () => {
    assert.strictEqual(relayOutProbe.ok, true);
    assert.strictEqual(relayOutProbe.delivered, undefined);
    assert.strictEqual(relayOutProbe.packet.hopCount, 1);
    assert.strictEqual(relayOutProbe.packet.deliveryState, 'RELAYING');
    assert.strictEqual(relayOutProbe.packet.encrypted, true);
  });

  // Provision HQ node and deliver the reassembled & relayed packets
  await provisionHQRole(TEST_HQ_PUBLIC_KEY ? TEST_HQ_PRIVATE_KEY : '');
  await setNodeRole('HQ');
  const hqDel1 = await processIncomingPacket({ ...reassembled1, hopCount: 1 }, 'RELAY-PEER');
  const hqDel2 = await processIncomingPacket({ ...sos2Res.packet, hopCount: 1 }, 'RELAY-PEER');
  const hqDel3 = await processIncomingPacket({ ...sos3DupRes.packet, hopCount: 1 }, 'RELAY-PEER');

  check('HQ receives, decrypts, and preserves SOS messages', () => {
    assert.strictEqual(hqDel1.ok, true);
    assert.strictEqual(hqDel1.delivered, true);
    assert.ok(hqDel1.message.text.toLowerCase().includes('trapped under rubble'));
    assert.ok(hqDel1.message.text.toLowerCase().includes('smoke rising'));
    assert.strictEqual(hqDel2.message.text.toLowerCase(), 'dos personas heridas cerca del puente norte');
    assert.strictEqual(hqDel3.message.text, hqDel1.message.text);
  });

  // Run HQ AI triage on the delivered inbox (offline fallback + operator verification)
  const hqInbox = [hqDel1.message, hqDel2.message, hqDel3.message];
  await checkAsync('HQ AI triage processes all delivered reports without discarding duplicates', async () => {
    const records = await ensureTriageForMessages(hqInbox);
    assert.strictEqual(Object.keys(records).length, 3);
    const r1 = records[hqDel1.message.id];
    const r2 = records[hqDel2.message.id];
    const r3 = records[hqDel3.message.id];

    assert.strictEqual(r1.analysis.category, 'RESCUE_TRAPPED');
    assert.strictEqual(r1.analysis.confirmedFields.hasGpsCoordinates, true);
    assert.strictEqual(r1.analysis.safety.isSuggestionOnly, true);

    assert.strictEqual(r2.analysis.category, 'MEDICAL');
    assert.strictEqual(r2.analysis.detectedLanguage, 'es');
    assert.strictEqual(r2.analysis.confirmedFields.hasGpsCoordinates, false);
    assert.ok(r2.analysis.missingFields.includes('GPS coordinates'));

    assert.strictEqual(r3.analysis.duplicateAnalysis.isPotentialDuplicate, true);
    assert.strictEqual(r3.analysis.safety.canAutoDismiss, false);
  });

  await checkAsync('HQ operator confirms/corrects with note and advances status to RESOLVED', async () => {
    const c1 = await confirmAIClassification(hqDel1.message.id, 'Rescue team Bravo assigned');
    assert.strictEqual(c1.verification.status, 'CONFIRMED');
    assert.strictEqual(c1.verification.operatorNote, 'Rescue team Bravo assigned');
    assert.strictEqual(c1.processingStatus, PROCESSING_STATUSES.ACKNOWLEDGED);

    const d1 = await updateProcessingStatus(hqDel1.message.id, PROCESSING_STATUSES.DISPATCHED);
    assert.strictEqual(d1.processingStatus, PROCESSING_STATUSES.DISPATCHED);

    const res1 = await updateProcessingStatus(hqDel1.message.id, PROCESSING_STATUSES.RESOLVED);
    assert.strictEqual(res1.processingStatus, PROCESSING_STATUSES.RESOLVED);
  });

  // ------------------------------------------------------------------
  console.log(`\n=== Results: ${pass} passed, ${fail} failed ===`);
  if (fail > 0) {
    console.log('\nFailures:');
    failures.forEach((f) => console.log(`  - ${f}`));
  }
  console.log('');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch((e) => {
  console.error('Test suite crashed:', e);
  process.exit(1);
});
