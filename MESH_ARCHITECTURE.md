# ForBien Production-Grade Disaster Mesh Architecture

## Executive Summary

ForBien's BLE mesh network is refactored to provide mission-critical reliability for disaster scenarios where network infrastructure is unavailable. The system implements multi-hop message relay, duplicate prevention, acknowledgements, and delivery confirmation with battery-efficient operations.

## Core Principles

1. **Reliability Over Speed**: Messages must be delivered reliably, even if slow
2. **Multi-Hop Relay**: Messages can traverse multiple devices to reach destination
3. **Duplicate Prevention**: UUID-based tracking prevents message loops
4. **Acknowledgements**: Every message requires confirmation
5. **Persistent State**: Peer cache and relay history survive app restarts
6. **Battery Efficiency**: Adaptive scanning intervals preserve battery
7. **Offline Routing**: Path tracking enables intelligent routing decisions

## Architecture Components

### 1. Message Model

```
MeshMessage {
  id: string (UUID v4)
  type: 'SOS' | 'EMERGENCY' | 'ACK' | 'ROUTE_DISCOVERY' | 'DATA'
  sourceId: string (originating device ID)
  destinationId: string (target device ID, or 'broadcast')
  payload: object (message content)
  hopCount: number (current hop count)
  maxHops: number (maximum allowed hops, default 10)
  path: Array<string> (array of device IDs in relay path)
  timestamp: number (creation timestamp)
  ttl: number (time-to-live in milliseconds)
  requiresAck: boolean (whether acknowledgement is required)
  ackReceived: boolean (whether acknowledgement received)
  deliveryConfirmed: boolean (whether delivery confirmed)
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
  compressed: boolean (whether payload is compressed)
  encrypted: boolean (whether payload is encrypted)
}
```

### 2. Peer Model

```
Peer {
  id: string (BLE device ID)
  name: string (device name)
  rssi: number (signal strength)
  lastSeen: number (last discovery timestamp)
  lastConnected: number (last connection timestamp)
  connectionCount: number (number of successful connections)
  reliability: number (0-1 reliability score)
  batteryLevel: number (if available)
  capabilities: {
    canRelay: boolean
    canCompress: boolean
    canEncrypt: boolean
  }
  location: {
    latitude: number
    longitude: number
    accuracy: number
  }
}
```

### 3. Relay History Model

```
RelayEntry {
  messageId: string
  relayedBy: string (device ID that relayed)
  relayedAt: number (timestamp)
  hopCount: number (hop count at relay)
  nextHop: string (next device ID)
  success: boolean (whether relay succeeded)
  latency: number (relay latency in ms)
}
```

### 4. Acknowledgement Model

```
Acknowledgement {
  messageId: string
  acknowledgedBy: string (device ID)
  acknowledgedAt: number (timestamp)
  hopCount: number (hop count when acknowledged)
  path: Array<string> (path taken to reach destination)
}
```

## Message Flow

### Multi-Hop Relay Flow

```
1. Source Device creates message
   - Generate UUID v4
   - Set hopCount = 0
   - Set path = [sourceId]
   - Set requiresAck = true
   ↓
2. Source Device broadcasts to nearby peers
   - Discover peers within BLE range
   - Sort peers by reliability and signal strength
   - Send message to top N peers (default 3)
   ↓
3. Intermediate Peer receives message
   - Check duplicate prevention (message ID in seenMessages)
   - Check hop limit (hopCount < maxHops)
   - Check TTL (timestamp + ttl > now)
   ↓
4. If valid, Intermediate Peer relays
   - Increment hopCount
   - Add peer ID to path
   - Broadcast to nearby peers (excluding path)
   - Record relay history
   ↓
5. Destination Device receives message
   - Process message
   - Send ACK back along path
   - Mark deliveryConfirmed = true
   ↓
6. ACK propagates back to source
   - Each peer in path forwards ACK
   - Source receives ACK
   - Mark ackReceived = true
```

### Duplicate Prevention

```
1. Each device maintains seenMessages Set
2. seenMessages stores message IDs with TTL
3. When message received:
   - If messageId in seenMessages: DROP (duplicate)
   - Else: Process and add to seenMessages
4. seenMessages cleanup:
   - Remove entries older than 5 minutes
   - Limit to 1000 entries to prevent memory bloat
```

### Message Acknowledgements

```
1. Source sends message with requiresAck = true
2. Destination receives and processes message
3. Destination creates ACK message:
   - type = 'ACK'
   - originalMessageId = original message ID
   - path = reverse of original path
4. ACK sent back along path
5. Each peer in path forwards ACK
6. Source receives ACK:
   - Mark original message ackReceived = true
   - Calculate round-trip time
   - Update peer reliability scores
```

### Delivery Confirmation

```
1. Message marked deliveryConfirmed when:
   - ACK received from destination
   - OR timeout reached (30 seconds)
2. If timeout without ACK:
   - Mark deliveryConfirmed = false
   - Increment retry count
   - Schedule retry with exponential backoff
3. Delivery confirmation events:
   - emit('delivery_confirmed', { messageId, success, latency })
   - Update reliability scores for path peers
```

## Offline Routing

### Path Tracking

```
1. Each message carries path array
2. Path updated at each hop
3. Path used for:
   - ACK routing (reverse path)
   - Duplicate prevention (path-based)
   - Reliability scoring
   - Network topology analysis
```

### Routing Table

```
RoutingTable {
  destinationId: {
    path: Array<string> (best known path)
    hopCount: number (number of hops)
    lastSeen: number (last update timestamp)
    reliability: number (path reliability score)
  }
}
```

### Route Discovery

```
1. When destination unknown:
   - Broadcast ROUTE_DISCOVERY message
   - Peers forward discovery
   - Destination responds with path
   - Update routing table
2. Periodic route table refresh:
   - Every 5 minutes, refresh known routes
   - Remove stale entries (>10 minutes old)
```

## Battery-Efficient Scanning

### Adaptive Scanning Intervals

```
1. Base scan interval: 5 seconds
2. Adaptive adjustment:
   - If no peers discovered: increase to 10 seconds
   - If peers discovered: decrease to 3 seconds
   - If battery < 20%: increase to 15 seconds
   - If message pending: decrease to 2 seconds
3. Scan modes:
   - ACTIVE: 2-3 second intervals (high power)
   - NORMAL: 5 second intervals (balanced)
   - ECO: 10-15 second intervals (low power)
   - SLEEP: 30 second intervals (minimal power)
```

### Battery Monitoring

```
1. Monitor battery level every 60 seconds
2. Adjust scan mode based on battery:
   - > 50%: NORMAL mode
   - 20-50%: ECO mode
   - < 20%: SLEEP mode
3. Emergency override:
   - SOS message pending: ACTIVE mode regardless of battery
```

## Persistent Peer Cache

### AsyncStorage Schema

```
AsyncStorage Keys:
- forbien_peer_cache: Array of peer objects
- forbien_seen_messages: Array of {messageId, timestamp}
- forbien_relay_history: Array of relay entries
- forbien_routing_table: Routing table object
- forbien_mesh_metadata: Mesh statistics
```

### Cache Persistence

```
1. Peer cache persisted every 30 seconds
2. Seen messages persisted every 60 seconds
3. Relay history persisted on each relay
4. Routing table persisted every 5 minutes
5. Automatic recovery on app startup
```

### Cache Cleanup

```
1. Peer cache:
   - Remove peers not seen in 10 minutes
   - Limit to 100 peers
2. Seen messages:
   - Remove entries older than 5 minutes
   - Limit to 1000 entries
3. Relay history:
   - Keep last 1000 entries
   - Remove entries older than 24 hours
4. Routing table:
   - Remove entries older than 10 minutes
```

## Service Interactions

```
┌─────────────────┐
│  MeshService    │
│  - scan()       │
│  - broadcast()  │
│  - relay()      │
└────────┬────────┘
         │
         ├──────────────┐
         │              │
         ↓              ↓
┌─────────────────┐  ┌─────────────────┐
│ PeerCache       │  │ RelayHistory    │
│ - persist()     │  │ - record()      │
│ - recover()     │  │ - query()       │
└─────────────────┘  └─────────────────┘
         │
         ↓
┌─────────────────┐
│ RoutingTable    │
│ - update()      │
│ - lookup()      │
└─────────────────┘
```

## Failure Scenarios

### Scenario 1: Peer Disconnection During Relay

**Problem**: Peer disconnects while relaying message

**Solution**:
1. Detect disconnection via BLE state change
2. Mark relay as failed in relay history
3. Select alternative peer from routing table
4. Retry message with incremented hop count
5. If no alternative peers, broadcast to all peers

### Scenario 2: Message Loop

**Problem**: Message loops through same peers

**Solution**:
1. Duplicate prevention via seenMessages Set
2. Path-based duplicate check (if peer in path, drop)
3. Hop limit enforcement (max 10 hops)
4. TTL enforcement (default 5 minutes)

### Scenario 3: ACK Not Received

**Problem**: Destination received message but ACK lost

**Solution**:
1. 30-second timeout for ACK
2. If timeout, mark deliveryConfirmed = false
3. Increment retry count (max 5 retries)
4. Retry with exponential backoff
5. After max retries, mark as failed

### Scenario 4: Battery Depletion

**Problem**: Device battery critically low

**Solution**:
1. Switch to SLEEP scan mode (30 second intervals)
2. Reduce advertising frequency
3. Only relay CRITICAL priority messages
4. Disable non-essential features
5. Emergency override for SOS messages

## Performance Considerations

### Message Size

- Base message: ~200 bytes
- Compressed SOS: ~50 bytes
- Encrypted: +20% overhead
- Path overhead: ~20 bytes per hop
- Max message size: 512 bytes (BLE limit)

### Latency

- Single hop: ~100-500ms
- Multi-hop (5 hops): ~500-2500ms
- ACK round-trip: ~1-5 seconds
- Route discovery: ~5-10 seconds

### Throughput

- BLE throughput: ~1-2 KB/s
- Max messages per minute: ~120
- SOS priority: Immediate relay
- DATA priority: Queued and batched

## Security Considerations

### Encryption

- XOR encryption for lightweight operation
- Key: 'ForBienMesh2024' (upgrade to AES-256 for production)
- Per-message encryption keys (future enhancement)

### Authentication

- Device ID verification
- Authorized HQ UUID validation
- Message signature verification (future)

### Access Control

- HQ clearance packet validation
- Role-based message priority
- Emergency override capabilities

## Monitoring and Observability

### Metrics to Track

- Peer discovery rate (peers/minute)
- Message relay success rate (%)
- Average hop count
- Average latency per hop
- ACK success rate (%)
- Battery consumption rate (%/hour)
- Scan interval distribution

### Logs to Capture

- Peer discovery events
- Message relay events
- ACK events
- Delivery confirmation events
- Routing table updates
- Scan mode changes
- Battery level changes

## Testing Strategy

### Unit Tests

- Message creation and validation
- Duplicate prevention logic
- Path tracking
- ACK handling
- Routing table operations

### Integration Tests

- Multi-hop relay (2-5 hops)
- ACK propagation
- Route discovery
- Peer cache persistence
- Relay history persistence

### Multi-Device Tests

- Phone A → Phone B → Phone C (3-hop relay)
- Phone A broadcast to Phone B and Phone C
- ACK propagation from Phone C to Phone A
- Route discovery across 3 devices
- Battery mode transitions

## Implementation Plan

### Phase 1: Core Infrastructure
1. Implement message model with path tracking
2. Implement duplicate prevention with seenMessages
3. Implement peer cache with AsyncStorage persistence
4. Implement relay history storage

### Phase 2: Routing and Acknowledgements
5. Implement routing table
6. Implement route discovery
7. Implement message acknowledgements
8. Implement delivery confirmation

### Phase 3: Battery Optimization
9. Implement adaptive scanning intervals
10. Implement battery monitoring
11. Implement scan mode transitions
12. Implement emergency override

### Phase 4: Testing Tools
13. Create Phone A testing tool
14. Create Phone B testing tool
15. Create Phone C testing tool
16. Create multi-device test scenarios

## Conclusion

This architecture provides a production-grade BLE mesh network optimized for disaster scenarios. The system prioritizes reliability over speed, ensures message delivery through multi-hop relay, prevents duplicates, provides acknowledgements, and operates efficiently on battery power.

The implementation follows best practices for mesh networking and ensures critical emergency communications can reach their destination even in the most challenging conditions.
