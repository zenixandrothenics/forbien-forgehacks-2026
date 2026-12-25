import {
  setNodeRole,
  getNodeRole,
  getLocalNodeId,
  HQ_NODE_ID,
  NODE_ROLES,
  createOfflineEmergencyMessage,
  processIncomingPacket,
  sendToGroup,
  enableMesh,
  getPersistentMessages,
  disableMesh,
  provisionHQRole
} from '../api/meshLogic.js';
import { _TEST_overrideAuthorizedHQPublicKey, encryptPayloadAESGCM, DEFAULT_MESH_SECRET } from './crypto.js';
import { decompressSOSData, compressSOSData } from './compression.js';

// TEST KEYPAIR
const TEST_HQ_PRIVATE_KEY = 'b0f3ebe6f64286a79eb8f728dd1984e298f3bb0762ddb320b0c5ea544d6a8b94';
const TEST_HQ_PUBLIC_KEY  = 'ddb24c10408a4897b7884d2d6e3e8affdc44040e05cd1370f9b38ff1efc6e6e6';
_TEST_overrideAuthorizedHQPublicKey(TEST_HQ_PUBLIC_KEY);

async function runRoutingAndLocationTests() {
  console.log('====================================================');
  console.log('🔄 FORBIEN ROUTING & LOCATION FIXES TEST SUITE');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(` ✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(` ❌ FAIL: ${message}`);
      failed++;
    }
  }

  await enableMesh();

  // ----------------------------------------------------
  // TEST 1: Location Metadata Preservation
  // ----------------------------------------------------
  console.log('\n--- Test 1: Location Metadata Preservation ---');
  await setNodeRole('FIELD');
  
  const testLocation = {
    latitude: 37.7749,
    longitude: -122.4194,
    altitude: 15.2,
    accuracy: 5.5,
    timestamp: 1600000000000
  };

  const sosRes = await createOfflineEmergencyMessage({ location: testLocation, level: 'national', message: 'Help' });
  assert(sosRes.ok, 'SOS message created successfully');
  
  const plain = sosRes.packet.plainData;
  assert(plain.latitude === 37.7749, 'Latitude preserved');
  assert(plain.longitude === -122.4194, 'Longitude preserved');
  assert(plain.altitude === 15.2, 'Altitude preserved');
  assert(plain.accuracy === 5.5, 'Accuracy preserved');
  assert(plain.timestamp === 1600000000000, 'Original GPS timestamp preserved');

  // Verify compression & decompression also preserves all fields
  const compressedStr = compressSOSData(plain);
  const decompressed = decompressSOSData(compressedStr);
  assert(decompressed.altitude === 15.2 && decompressed.accuracy === 5.5, 'Altitude & Accuracy preserved through compress/decompress cycle');

  // ----------------------------------------------------
  // TEST 2: Routing duplicate cache (Self-Echo Prevention)
  // ----------------------------------------------------
  console.log('\n--- Test 2: Self-Echo Prevention ---');
  const sendRes = await sendToGroup('test_group', { text: 'Hello', type: 'regular', destinationNodeId: 'NODE_X' });
  assert(sendRes.ok, 'Sent message to group');
  
  const sentPacketId = sendRes.entry.id;
  // If we receive the same packet back, processIncomingPacket should reject it as a duplicate
  const mockIncomingPacket = { ...sendRes.entry, hopCount: 1 };
  const incomingRes = await processIncomingPacket(mockIncomingPacket, 'BLE_Peer');
  assert(incomingRes.ok === false && incomingRes.duplicate === true, 'Self-echoed packet rejected as duplicate');

  // ----------------------------------------------------
  // TEST 3: Broadcast routing display and relay
  // ----------------------------------------------------
  console.log('\n--- Test 3: Broadcast Routing ---');
  // Mock an incoming packet destined to BROADCAST
  await provisionHQRole(TEST_HQ_PRIVATE_KEY);
  await setNodeRole('HQ'); // We are HQ
  // Simulate FIELD sending a broadcast
  const fieldId = 'NODE_FIELD_123';
  // encryptPayloadAESGCM and DEFAULT_MESH_SECRET imported at top
  
  const msgId = 'rx_bcast_1';
  const ts = Date.now();
  const plainData = { text: 'Broadcast message', type: 'regular' };
  
  const encRes = await encryptPayloadAESGCM(plainData, DEFAULT_MESH_SECRET, {
    id: msgId,
    sourceNodeId: fieldId,
    destinationNodeId: 'BROADCAST',
    type: 'regular',
    ts: ts
  });

  const broadcastPacket = {
    id: msgId,
    sourceNodeId: fieldId,
    destinationNodeId: 'BROADCAST',
    type: 'regular',
    ts: ts,
    hopCount: 1,
    maxHops: 5,
    payload: encRes.envelope,
    routeHistory: [fieldId]
  };

  const bcastRes = await processIncomingPacket(broadcastPacket, 'BLE_Peer');
  assert(bcastRes.ok === true, 'Broadcast packet processed');
  assert(bcastRes.packet?.deliveryState === 'RELAYING', 'Broadcast packet marked as relayed (DESTINATION REACHED & RELAYED for BROADCAST)');
  // It should also have been relayed
  const pMsgs = getPersistentMessages();
  const relayed = pMsgs.find(m => m.id === msgId && m.deliveryState === 'RELAYING');
  assert(relayed !== undefined, 'Broadcast packet was ALSO relayed');

  // ----------------------------------------------------
  // TEST 4: Direct Message Routing (Not for us)
  // ----------------------------------------------------
  console.log('\n--- Test 4: Direct Message Routing ---');
  const dmId = 'rx_dm_1';
  const dmEncRes = await encryptPayloadAESGCM(plainData, DEFAULT_MESH_SECRET, {
    id: dmId,
    sourceNodeId: fieldId,
    destinationNodeId: 'NODE_OTHER',
    type: 'regular',
    ts: ts
  });
  
  const dmPacket = {
    id: dmId,
    sourceNodeId: fieldId,
    destinationNodeId: 'NODE_OTHER',
    type: 'regular',
    ts: ts,
    hopCount: 1,
    maxHops: 5,
    payload: dmEncRes.envelope,
    routeHistory: [fieldId]
  };
  
  const dmRes = await processIncomingPacket(dmPacket, 'BLE_Peer');
  assert(dmRes.delivered === undefined, 'Direct message for someone else is NOT delivered locally');
  assert(dmRes.ok === true && dmRes.packet?.deliveryState === 'RELAYING', 'Direct message for someone else IS relayed');
  assert(dmRes.packet?.hopCount === 2, 'Hop count incremented');

  console.log('\n====================================================');
  console.log(`Results: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runRoutingAndLocationTests().catch(e => {
  console.error(e);
  process.exit(1);
});
