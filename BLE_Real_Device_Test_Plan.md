# ForBien BLE Mesh Network - Real Device Test Plan

**Document Version:** 1.0  
**Date:** June 12, 2026  
**Purpose:** Validate actual BLE mesh communication on physical Android devices

---

## Test Overview

This test plan validates that ForBien's BLE mesh networking implementation uses **actual BLE communication** (not simulated) and can successfully demonstrate:
- Phone A → Phone B direct communication
- Phone A → Phone B → Phone C multi-hop relay

---

## Test Requirements

### Hardware Requirements
- **Minimum:** 2 Android devices with Bluetooth 4.0+ support
- **Recommended:** 3 Android devices for multi-hop testing
- **Compatible Devices:** Android 8.0+ (API 26+) with BLE support

### Software Requirements
- ForBien app installed on all test devices
- Bluetooth enabled on all devices
- Location services enabled (required for BLE on Android)
- BLE permissions granted (BLUETOOTH_SCAN, BLUETOOTH_CONNECT, ACCESS_FINE_LOCATION)

### Environment Requirements
- Test devices within 10 meters of each other
- Minimal Wi-Fi interference (optional, mesh works offline)
- Devices not connected to the same Wi-Fi network (to prove BLE, not Wi-Fi)

---

## Test Scenarios

### Scenario 1: Direct Communication (Phone A → Phone B)

**Objective:** Validate that Phone A can send a message to Phone B using actual BLE transmission.

**Setup:**
1. Install ForBien on Phone A and Phone B
2. Enable Bluetooth on both devices
3. Grant all BLE permissions
4. Ensure devices are within 5 meters
5. Disable Wi-Fi on both devices (to prove BLE-only communication)

**Test Steps:**
1. Launch ForBien on Phone A
2. Complete system check (Bluetooth + Location)
3. Enable mesh networking
4. Launch ForBien on Phone B
5. Complete system check
6. Enable mesh networking
7. On Phone A, verify Phone B appears in peer list
8. On Phone A, send a test message via mesh
9. On Phone B, verify message received

**Expected Results:**
- Phone A discovers Phone B via BLE scanning
- Phone A connects to Phone B via BLE
- Message transmitted via BLE characteristic write (writeWithoutResponse)
- Phone B receives message via BLE characteristic monitor
- No setTimeout simulation delays observed
- Actual BLE packet transmission confirmed via logs

**Validation Criteria:**
- ✅ Log shows: `[Mesh] Connecting to device [device_id]...`
- ✅ Log shows: `[Mesh] Connected to device [device_id]`
- ✅ Log shows: `[Mesh] Sent message [message_id] to peer [peer_id]`
- ✅ Log shows: `[Mesh] Received message [message_id] from [source_id]`
- ✅ No log entries containing "Simulate" or "setTimeout" in message path
- ✅ Characteristic UUID matches: `6E400002-B5A3-F393-E0A9-E50E24DCCA9E` (TX)
- ✅ Characteristic UUID matches: `6E400003-B5A3-F393-E0A9-E50E24DCCA9E` (RX)

---

### Scenario 2: Multi-Hop Relay (Phone A → Phone B → Phone C)

**Objective:** Validate that messages can relay through intermediate devices using actual BLE.

**Setup:**
1. Install ForBien on Phone A, Phone B, and Phone C
2. Enable Bluetooth on all devices
3. Grant all BLE permissions
4. Position devices: Phone A and Phone C out of direct range (15+ meters)
5. Position Phone B in middle (within 5 meters of both A and C)
6. Disable Wi-Fi on all devices

**Test Steps:**
1. Launch ForBien on all three devices
2. Complete system check on all devices
3. Enable mesh networking on all devices
4. On Phone A, verify Phone B in peer list
5. On Phone B, verify Phone A and Phone C in peer list
6. On Phone C, verify Phone B in peer list
7. On Phone A, send a test message via mesh
8. On Phone B, verify message received and relayed
9. On Phone C, verify message received

**Expected Results:**
- Phone A sends message to Phone B via BLE
- Phone B receives message via BLE characteristic monitor
- Phone B relays message to Phone C via BLE characteristic write
- Phone C receives message via BLE characteristic monitor
- Hop count increments correctly (1 → 2)
- Path tracking shows: [Phone A, Phone B, Phone C]
- No setTimeout simulation in relay path

**Validation Criteria:**
- ✅ Phone A log: `[Mesh] Sent message [id] to peer [Phone B]`
- ✅ Phone B log: `[Mesh] Received message [id] from [Phone A]`
- ✅ Phone B log: `[Mesh] Message not for this device, relaying...`
- ✅ Phone B log: `[Mesh] Sent message [id] to peer [Phone C]`
- ✅ Phone C log: `[Mesh] Received message [id] from [Phone B]`
- ✅ Hop count in message: 2
- ✅ Path in message: `[device_A, device_B, device_C]`
- ✅ No simulation delays in relay path

---

## Test Execution Checklist

### Pre-Test Setup
- [ ] ForBien app installed on all test devices
- [ ] Bluetooth enabled on all devices
- [ ] Location services enabled on all devices
- [ ] BLE permissions granted on all devices
- [ ] Devices positioned according to test scenario
- [ ] Wi-Fi disabled on all devices (for BLE-only test)
- [ ] Log capture tools ready (adb logcat, React Native debugger)

### During Test
- [ ] System check passes on all devices
- [ ] Mesh networking enabled on all devices
- [ ] Peer discovery successful
- [ ] BLE connections established
- [ ] Message transmission initiated
- [ ] Message reception confirmed
- [ ] Logs captured for analysis

### Post-Test Validation
- [ ] Logs reviewed for actual BLE operations
- [ ] No simulation code found in message path
- [ ] Characteristic UUIDs verified
- [ ] Connection timestamps recorded
- [ ] Message latency measured
- [ ] Hop counts validated
- [ ] Path tracking verified

---

## Log Analysis Guide

### Key Log Patterns to Verify

**Actual BLE Connection:**
```
[Mesh] Connecting to device [device_id]...
[Mesh] Connected to device [device_id]
```

**Actual BLE Transmission:**
```
[Mesh] Sent message [message_id] to peer [peer_id]
```

**Actual BLE Reception:**
```
[Mesh] Received message [message_id] from [source_id]
```

**Characteristic Discovery:**
```
[Mesh] RX characteristic not found
[Mesh] TX characteristic not found
```

### Log Patterns to Reject (Simulation)

**Unacceptable Patterns:**
```
Simulate transmission delay
TODO: Implement actual BLE data transmission
setTimeout(resolve, 100)
```

If these patterns appear in logs, test fails.

---

## Success Criteria

### Scenario 1 Success (Phone A → Phone B)
- ✅ Phone A discovers Phone B via BLE scan
- ✅ Phone A connects to Phone B via BLE
- ✅ Message transmitted via BLE characteristic write
- ✅ Phone B receives message via BLE characteristic monitor
- ✅ No simulation code in message path
- ✅ Logs confirm actual BLE operations

### Scenario 2 Success (Phone A → Phone B → Phone C)
- ✅ Phone A → Phone B communication successful
- ✅ Phone B → Phone C communication successful
- ✅ Hop count increments correctly
- ✅ Path tracking accurate
- ✅ No simulation code in relay path
- ✅ Logs confirm actual BLE operations at each hop

---

## Troubleshooting

### Issue: Devices Not Discovering Each Other
**Possible Causes:**
- Bluetooth not enabled
- Location services disabled (Android requirement)
- BLE permissions not granted
- Devices out of range
- Bluetooth cache corruption

**Solutions:**
- Enable Bluetooth and Location
- Grant all BLE permissions
- Move devices closer (within 5 meters)
- Clear Bluetooth cache: Settings → Apps → Bluetooth → Clear Cache
- Restart Bluetooth on both devices

### Issue: Connection Fails
**Possible Causes:**
- Service UUID mismatch
- Characteristic not found
- Connection timeout
- Device already connected to another device

**Solutions:**
- Verify service UUID: `6E400001-B5A3-F393-E0A9-E50E24DCCA9E`
- Check characteristic discovery logs
- Increase connection timeout in code
- Disconnect from other devices first

### Issue: Message Not Received
**Possible Causes:**
- Characteristic monitor not set up
- Message serialization error
- Characteristic write failed
- Device disconnected

**Solutions:**
- Verify RX characteristic monitoring is active
- Check message JSON serialization
- Review characteristic write logs
- Ensure device remains connected

---

## Test Report Template

### Test Execution Summary
- **Test Date:** [Date]
- **Tester:** [Name]
- **Devices Used:** [Device models]
- **Android Versions:** [Versions]
- **Test Duration:** [Duration]

### Scenario 1 Results
- **Status:** PASS/FAIL
- **Peer Discovery:** PASS/FAIL
- **BLE Connection:** PASS/FAIL
- **Message Transmission:** PASS/FAIL
- **Message Reception:** PASS/FAIL
- **Log Validation:** PASS/FAIL
- **Notes:** [Observations]

### Scenario 2 Results
- **Status:** PASS/FAIL
- **Peer Discovery (A→B):** PASS/FAIL
- **Peer Discovery (B→C):** PASS/FAIL
- **Message Transmission (A→B):** PASS/FAIL
- **Message Relay (B→C):** PASS/FAIL
- **Hop Count:** [Value]
- **Path Tracking:** [Path]
- **Log Validation:** PASS/FAIL
- **Notes:** [Observations]

### Overall Result
- **Status:** PASS/FAIL
- **BLE Operations Verified:** YES/NO
- **Simulation Code Found:** YES/NO
- **Recommendation:** [Production ready / Needs fixes]

---

## Appendix: BLE Technical Details

### Service and Characteristic UUIDs
- **Service UUID:** `6E400001-B5A3-F393-E0A9-E50E24DCCA9E`
- **TX Characteristic:** `6E400002-B5A3-F393-E0A9-E50E24DCCA9E` (Write)
- **RX Characteristic:** `6E400003-B5A3-F393-E0A9-E50E24DCCA9E` (Notify)

### BLE Operations Implemented
1. **Scanning:** `manager.startDeviceScan([SERVICE_UUID], ...)`
2. **Advertising:** `manager.startAdvertising({ localName: 'ForBien', serviceUUIDs: [...] })`
3. **Connection:** `manager.connectToDevice(deviceId, { timeout: 10000 })`
4. **Service Discovery:** `device.discoverAllServicesAndCharacteristics()`
5. **Characteristic Write:** `characteristic.writeWithoutResponse(data)`
6. **Characteristic Monitor:** `characteristic.monitor((error, characteristic) => ...)`

### Message Format
```json
{
  "id": "uuid-v4",
  "type": "DATA|ACK",
  "sourceId": "device_id",
  "destinationId": "device_id|broadcast",
  "payload": { ... },
  "hopCount": 0,
  "maxHops": 10,
  "path": ["device_id"],
  "timestamp": 1234567890,
  "ttl": 300000,
  "requiresAck": true
}
```

---

**End of Test Plan**
