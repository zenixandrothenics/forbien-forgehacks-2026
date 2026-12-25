# ForBien Real Device Validation Checklist

**Document Version:** 1.0  
**Date:** June 12, 2026  
**Purpose:** Validate production readiness on real Android devices

---

## Validation Summary

| # | Validation Item | Status | Evidence |
|---|----------------|--------|----------|
| 1 | Phone can send SOS to HQ | [ ] PASS / [ ] FAIL | [Evidence] |
| 2 | HQ can reply to phone | [ ] PASS / [ ] FAIL | [Evidence] |
| 3 | Offline mode works | [ ] PASS / [ ] FAIL | [Evidence] |
| 4 | BLE transmission is real, not simulated | [ ] PASS / [ ] FAIL | [Evidence] |
| 5 | Multi-hop relay works | [ ] PASS / [ ] FAIL | [Evidence] |
| 6 | GPS attaches correctly | [ ] PASS / [ ] FAIL | [Evidence] |
| 7 | Message queue syncs correctly | [ ] PASS / [ ] FAIL | [Evidence] |
| 8 | No mock data remains | [ ] PASS / [ ] FAIL | [Evidence] |

---

## Validation Item 1: Phone can send SOS to HQ

### Test Procedure
1. Install ForBien on Android device
2. Enable Bluetooth and Location
3. Complete system check
4. Enable mesh networking
5. Navigate to SOS Creation Screen
6. Fill in emergency details:
   - Emergency Type: "Medical Emergency"
   - Priority: "Critical"
   - Message: "Test SOS - please respond"
7. Submit SOS report
8. Monitor logs for transmission

### Expected Evidence (PASS)
**Log Evidence:**
```
[SOSHandler] Sending SOS message...
[SOSHandler] SOS message enqueued: [message_id]
[SOSHandler] SOS sent event emitted
[SOSService] Submitting SOS report...
[SOSService] Report marked as queued
[Mesh] Sending message [message_id] to peer [peer_id]
[Mesh] Sent message [message_id] to peer [peer_id]
```

**UI Evidence:**
- SOS submission confirmation displayed
- Message appears in sent messages list
- SOS status shows "Queued" or "Sent"

**Database Evidence:**
- SOS entry in AsyncStorage cache
- Report ID present in cache
- Timestamp recorded

### Failure Criteria (FAIL)
- SOS submission fails with error
- No logs showing SOS queued
- No evidence of transmission attempt
- SOS not persisted in cache

### PASS / FAIL: [ ] PASS / [ ] FAIL

### Evidence Collected:
```
[Paste logs here]
```

---

## Validation Item 2: HQ can reply to phone

### Test Procedure
1. Ensure SOS was sent from phone (Item 1)
2. On HQ device (or web interface):
   - Navigate to incoming SOS reports
   - Locate the test SOS from phone
   - Click "Reply" or "Acknowledge"
   - Enter response message: "HQ Ack - received your SOS"
   - Submit reply
3. On phone device, monitor for incoming message

### Expected Evidence (PASS)
**HQ Log Evidence:**
```
[HQ] Processing SOS report [report_id]
[HQ] Sending reply to device [device_id]
[HQ] Reply sent via [channel: online/mesh]
```

**Phone Log Evidence:**
```
[Mesh] Received message [message_id] from [source_id]
[Mesh] Message type: ACK
[Mesh] Handling acknowledgement for message [original_id]
[MessageQueue] Acknowledgement received for [message_id]
```

**UI Evidence:**
- Reply appears in phone's message inbox
- SOS status updates to "Acknowledged"
- Reply message displayed in SOS detail view

### Failure Criteria (FAIL)
- HQ cannot send reply
- Phone does not receive reply
- No logs showing message reception
- SOS status does not update

### PASS / FAIL: [ ] PASS / [ ] FAIL

### Evidence Collected:
```
[Paste logs here]
```

---

## Validation Item 3: Offline mode works

### Test Procedure
1. Enable Airplane Mode on device
2. Disable Wi-Fi
3. Enable Bluetooth (if Airplane Mode allows)
4. Launch ForBien
5. Complete system check
6. Verify app functions:
   - Navigate to SOS Creation Screen
   - Create SOS report
   - Submit SOS
   - Check message queue
   - Verify mesh networking status

### Expected Evidence (PASS)
**System Check Log:**
```
[SystemChecker] Network state: DISCONNECTED
[SystemChecker] Running in Offline Mode
[SystemChecker] Bluetooth: ENABLED
[SystemChecker] Location: ENABLED
[SystemChecker] System check PASSED
```

**AppContext Log:**
```
[AppContext] Bootstrap refresh...
[AppContext] Cached session found
[AppContext] System check passed: true
[AppContext] Bootstrap done
```

**Network Monitor Log:**
```
[NetworkMonitor] Network state changed: DISCONNECTED
[NetworkMonitor] Offline mode activated
```

**UI Evidence:**
- "Running in Offline Mode" banner displayed
- SOS creation screen accessible
- SOS submission succeeds
- Message queue shows queued messages
- Mesh networking enabled

### Failure Criteria (FAIL)
- App crashes or fails to load offline
- System check fails
- SOS cannot be created offline
- Message queue not accessible
- No offline mode indicator

### PASS / FAIL: [ ] PASS / [ ] FAIL

### Evidence Collected:
```
[Paste logs here]
```

---

## Validation Item 4: BLE transmission is real, not simulated

### Test Procedure
1. Enable Bluetooth on two Android devices
2. Disable Wi-Fi on both devices
3. Install ForBien on both devices
4. Enable mesh networking on both devices
5. On Device A, send test message to Device B
6. Capture logs from both devices
7. Search logs for simulation patterns

### Expected Evidence (PASS)
**Device A Log Evidence (Real BLE):**
```
[Mesh] Starting BLE scan...
[Mesh] Starting BLE advertising...
[Mesh] Connecting to device [device_id]...
[Mesh] Connected to device [device_id]
[Mesh] Sent message [message_id] to peer [peer_id]
```

**Device B Log Evidence (Real BLE):**
```
[Mesh] Starting BLE scan...
[Mesh] Starting BLE advertising...
[Mesh] Received message [message_id] from [source_id]
[Mesh] Characteristic monitor triggered
```

**Code Evidence (No Simulation):**
- No logs containing: "Simulate transmission delay"
- No logs containing: "TODO: Implement actual BLE data transmission"
- No logs containing: "setTimeout(resolve, 100)" in message path
- Logs contain: "characteristic.writeWithoutResponse()"
- Logs contain: "characteristic.monitor()"

**Device ID Evidence:**
- Device IDs are actual BLE MAC addresses (format: XX:XX:XX:XX:XX:XX)
- Not placeholder or mock IDs

### Failure Criteria (FAIL)
- Logs contain simulation patterns
- No BLE connection logs
- No characteristic operation logs
- Device IDs are placeholders
- setTimeout delays in transmission path

### PASS / FAIL: [ ] PASS / [ ] FAIL

### Evidence Collected:
```
[Paste logs here]
```

---

## Validation Item 5: Multi-hop relay works

### Test Procedure
1. Set up three Android devices:
   - Device A and Device C: 15+ meters apart (out of direct range)
   - Device B: In middle (within 5 meters of both)
2. Disable Wi-Fi on all devices
3. Enable Bluetooth on all devices
4. Install ForBien on all devices
5. Enable mesh networking on all devices
6. On Device A, send test message to Device C
7. Monitor logs on all three devices

### Expected Evidence (PASS)
**Device A Log Evidence:**
```
[Mesh] Sending message [message_id] to peer [Device B]
[Mesh] Sent message [message_id] to peer [Device B]
```

**Device B Log Evidence:**
```
[Mesh] Received message [message_id] from [Device A]
[Mesh] Message not for this device, relaying...
[Mesh] Relaying message [message_id] (hop count: 1)
[Mesh] Sending message [message_id] to peer [Device C]
[Mesh] Sent message [message_id] to peer [Device C]
```

**Device C Log Evidence:**
```
[Mesh] Received message [message_id] from [Device B]
[Mesh] Message received successfully
```

**Message Evidence:**
- Hop count in received message: 2
- Path in received message: [Device A, Device B, Device C]
- Message content intact across hops

### Failure Criteria (FAIL)
- Device C does not receive message
- Hop count does not increment
- Path tracking incorrect
- Device B does not relay
- Direct connection between A and C (proves no relay needed)

### PASS / FAIL: [ ] PASS / [ ] FAIL

### Evidence Collected:
```
[Paste logs here]
```

---

## Validation Item 6: GPS attaches correctly

### Test Procedure
1. Enable Location Services on device
2. Grant Location permissions to ForBien
3. Launch ForBien
4. Complete system check
5. Navigate to SOS Creation Screen
6. Fill in emergency details
7. Submit SOS report
8. Check SOS report for location data

### Expected Evidence (PASS)
**Location Capture Log:**
```
[SOSHandler] Capturing location...
[LocationService] Location obtained: [latitude], [longitude]
[LocationService] Accuracy: [meters]
[SOSHandler] Location captured successfully
```

**SOS Report Evidence:**
```json
{
  "location": {
    "latitude": [actual_latitude],
    "longitude": [actual_longitude],
    "accuracy": [accuracy_in_meters]
  },
  "meta": {
    "latitude": [actual_latitude],
    "longitude": [actual_longitude]
  }
}
```

**UI Evidence:**
- Location displayed on SOS creation screen
- Map shows current location
- Coordinates are realistic (not 0,0 or placeholder values)
- Accuracy is reasonable (<100 meters)

**Validation:**
- Latitude between -90 and 90
- Longitude between -180 and 180
- Not default values (0, 0, null, undefined)
- Matches device's actual GPS location

### Failure Criteria (FAIL)
- Location is null or undefined
- Location is (0, 0) or placeholder
- Location capture fails
- No location in SOS report
- Location permissions denied

### PASS / FAIL: [ ] PASS / [ ] FAIL

### Evidence Collected:
```
[Paste logs and coordinates here]
```

---

## Validation Item 7: Message queue syncs correctly

### Test Procedure
1. Start with device offline (Airplane Mode)
2. Create and submit SOS report
3. Verify message is queued
4. Enable Wi-Fi/Internet
5. Wait for sync to occur
6. Verify message syncs to backend
7. Check message queue status

### Expected Evidence (PASS)
**Offline Queue Log:**
```
[SOSHandler] Sending SOS message...
[MessageQueueManager] Enqueuing message...
[MessageQueueManager] Message [message_id] queued
[MessageQueueManager] Persisting queue to AsyncStorage
```

**Sync Trigger Log:**
```
[NetworkMonitor] Network state changed: CONNECTED
[SyncManager] Network recovered, starting sync...
[SyncManager] Processing queued messages...
[SyncManager] Syncing message [message_id] to backend
```

**Sync Success Log:**
```
[SyncManager] Message [message_id] synced successfully
[MessageQueueManager] Removing synced message from queue
[MessageQueueManager] Queue persistence updated
```

**Database Evidence:**
- Message present in AsyncStorage when offline
- Message removed from AsyncStorage after sync
- Message present in Supabase/backend after sync
- Sync timestamp recorded

**UI Evidence:**
- Message shows "Queued" status offline
- Message shows "Synced" status after network recovery
- Message count in queue decreases

### Failure Criteria (FAIL)
- Message not queued offline
- Message not synced after network recovery
- Message remains in queue after sync
- No sync logs
- Message lost during sync

### PASS / FAIL: [ ] PASS / [ ] FAIL

### Evidence Collected:
```
[Paste logs here]
```

---

## Validation Item 8: No mock data remains

### Test Procedure
1. Search codebase for mock data patterns
2. Search for placeholder data
3. Search for test data in production code
4. Verify no hardcoded test values
5. Check for TODO comments related to mock data

### Search Patterns:
```bash
# Search for mock data
grep -r "mock" src/ --include="*.js" --include="*.jsx"
grep -r "placeholder" src/ --include="*.js" --include="*.jsx"
grep -r "test.*data" src/ --include="*.js" --include="*.jsx"
grep -r "dummy" src/ --include="*.js" --include="*.jsx"
grep -r "TODO.*mock" src/ --include="*.js" --include="*.jsx"
grep -r "TODO.*placeholder" src/ --include="*.js" --include="*.jsx"
```

### Expected Evidence (PASS)
**Search Results:**
- No mock data in production code paths
- No placeholder data in production code paths
- No hardcoded test values in production code paths
- No TODO comments for mock data in production code paths

**Specific Checks:**
- `src/context/AppContext.js`: SEED_FRIENDS and SEED_GROUPS are empty arrays (acceptable)
- `src/api/meshLogic.js`: No mock peer data
- `src/api/meshLogicEnhanced.js`: No mock peer data
- `src/services/SOSService.js`: No mock SOS reports
- `src/services/SOSHandler.js`: No mock test data
- `src/screens/`: No mock data in screen components

**Acceptable Mock Data:**
- Mock data in `src/testing/` directory (test files only)
- Mock data in `__tests__/` directories
- Empty arrays for initial state (not mock data)

### Failure Criteria (FAIL)
- Mock data found in production code paths
- Placeholder data found in production code paths
- Hardcoded test values in production code paths
- TODO comments for mock data in production code paths
- Test data in non-test files

### PASS / FAIL: [ ] PASS / [ ] FAIL

### Evidence Collected:
```
[Paste search results here]
```

---

## Overall Validation Result

### Total Items: 8
### Passed: [ ] / 8
### Failed: [ ] / 8

### Production Readiness Decision
- [ ] **APPROVED** - All items passed, ready for production
- [ ] **CONDITIONAL** - Some items failed, requires fixes before production
- [ ] **REJECTED** - Critical items failed, not ready for production

### Critical Failures (if any):
```
[List critical failures here]
```

### Required Fixes (if any):
```
[List required fixes here]
```

---

## Validation Sign-Off

**Validator Name:** ______________________  
**Date:** ______________________  
**Device(s) Used:** ______________________  
**Android Version(s):** ______________________  
**ForBien Version:** ______________________  

**Overall Result:** [ ] APPROVED / [ ] CONDITIONAL / [ ] REJECTED

**Comments:**
```
[Additional comments]
```

---

**End of Checklist**
