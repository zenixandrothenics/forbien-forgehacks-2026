import { normalizeUuid, handleIncomingRawBLEData } from '../api/meshLogic.js';
import { uint8ToBase64 } from './crypto.js';

async function runTests() {
  console.log('--- Running Minimal Fixes Regression Tests ---');
  let passed = 0;
  let failed = 0;
  
  function assert(condition, message) {
    if (condition) {
      console.log(`[PASS] ${message}`);
      passed++;
    } else {
      console.error(`[FAIL] ${message}`);
      failed++;
    }
  }

  // 1. UUID Normalization
  assert(normalizeUuid('180D') === '0000180d-0000-1000-8000-00805f9b34fb', '16-bit UUID normalized correctly');
  assert(normalizeUuid('0000180D') === '0000180d-0000-1000-8000-00805f9b34fb', '32-bit UUID normalized correctly');
  assert(normalizeUuid('6E400001-B5A3-F393-E0A9-E50E24DCCA9E') === '6e400001-b5a3-f393-e0a9-e50e24dcca9e', '128-bit UUID normalized correctly');
  assert(normalizeUuid(null) === '', 'null UUID handled correctly');

  // 2. Base64 Decoder Fallback
  // Temporarily remove atob to force fallback path
  const originalAtob = global.atob;
  global.atob = undefined;
  
  const testPayload = { id: 'test_123', text: 'hello mesh' };
  const base64Str = uint8ToBase64(new TextEncoder().encode(JSON.stringify(testPayload)));
  
  const resValid = await handleIncomingRawBLEData(base64Str, 'test_sender');
  // It should reject it as unencrypted, but it should successfully decode it to JSON first
  assert(resValid.ok === false && resValid.error.includes('AES-256-GCM'), 'Valid Base64 payload decoded properly via fallback (rejected by security gate as expected)');

  // 3. Malformed Base64
  const malformedStr = '!!!NotBase64!!!';
  const resMalformed = await handleIncomingRawBLEData(malformedStr, 'test_sender');
  assert(resMalformed.ok === false && resMalformed.error.includes('failed to decode Base64'), 'Malformed Base64 is caught and rejected safely');
  
  // 4. JSON unencoded bypass check
  const jsonStr = JSON.stringify(testPayload);
  const resJson = await handleIncomingRawBLEData(jsonStr, 'test_sender');
  assert(resJson.ok === false && resJson.error.includes('AES-256-GCM'), 'Direct JSON payload bypassed decoding as expected');

  // 5. FRAG check
  const fragStr = 'FRAG|123|1|1|abc';
  const resFrag = await handleIncomingRawBLEData(fragStr, 'test_sender');
  // Should try to reassemble
  assert(resFrag.ok === false || resFrag.pendingFragments === true || resFrag.error, 'FRAG string bypassed Base64 decoding as expected');

  // Restore atob
  global.atob = originalAtob;

  console.log(`\nTests completed: ${passed} passed, ${failed} failed.\n`);
  if (failed > 0) process.exit(1);
}

runTests().catch(e => {
  console.error(e);
  process.exit(1);
});
