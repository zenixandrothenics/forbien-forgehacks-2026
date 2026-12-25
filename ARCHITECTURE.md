# ForBien Offline-First Disaster Communication Architecture

## Executive Summary

ForBien is refactored to ensure 100% message reliability in disaster scenarios where network connectivity is unreliable or unavailable. Every SOS message is persisted locally before any transmission attempt, ensuring no emergency communication is ever lost.

## Core Principles

1. **Local-First Storage**: All messages saved to AsyncStorage before any network operation
2. **Delivery State Tracking**: Messages transition through defined states with full audit trail
3. **Automatic Recovery**: Network restoration triggers automatic synchronization
4. **Duplicate Prevention**: UUID-based deduplication prevents redundant uploads
5. **Exponential Backoff**: Intelligent retry logic adapts to network conditions

## Architecture Components

### 1. Message Model

```
Message {
  id: string (UUID v4)
  type: 'SOS' | 'EMERGENCY' | 'STATUS'
  payload: {
    text: string
    location: { latitude, longitude }
    timestamp: number
    unitId: string
    priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
  }
  deliveryState: 'PENDING' | 'RELAYED' | 'DELIVERED' | 'SYNCED_TO_HQ'
  retryCount: number
  lastRetryAt: number
  createdAt: number
  syncedAt: number | null
  errorMessage: string | null
}
```

### 2. Delivery States

- **PENDING**: Message created and stored locally, awaiting transmission
- **RELAYED**: Message transmitted via BLE mesh network
- **DELIVERED**: Message received by peer device
- **SYNCED_TO_HQ**: Message successfully uploaded to Supabase HQ

### 3. MessageQueueManager Service

**Responsibilities:**
- Enqueue messages with immediate AsyncStorage persistence
- Track delivery state transitions
- Implement retry logic with exponential backoff
- Prevent duplicate messages via UUID deduplication
- Provide queue statistics and monitoring

**Storage Schema:**
```
AsyncStorage Keys:
- forbien_message_queue: Array of all messages
- forbien_synced_message_ids: Set of successfully synced message IDs (deduplication)
- forbien_queue_metadata: Queue statistics and last sync timestamp
```

### 4. NetworkMonitor Service

**Responsibilities:**
- Monitor network connectivity using expo-network
- Detect network state changes (online/offline)
- Trigger sync on network recovery
- Provide network quality metrics

### 5. SyncManager Service

**Responsibilities:**
- Process pending messages when network is available
- Upload messages to Supabase with retry logic
- Update delivery state to SYNCED_TO_HQ on success
- Handle sync failures with exponential backoff
- Maintain sync history for audit trail

## Data Flow

### SOS Message Flow

```
1. User presses Emergency Button
   ↓
2. MessageQueueManager.enqueue(message)
   - Generate UUID
   - Set deliveryState = PENDING
   - Persist to AsyncStorage immediately
   ↓
3. If network available:
   - SyncManager.syncMessage(message)
   - On success: deliveryState = SYNCED_TO_HQ
   - On failure: increment retryCount, schedule retry
   ↓
4. If mesh enabled:
   - MeshLogic.sendToGroup(message)
   - On success: deliveryState = RELAYED
   ↓
5. Network recovery detected:
   - SyncManager.syncAllPending()
   - Process all PENDING/RELAYED messages
   - Update to SYNCED_TO_HQ on success
```

### Retry Logic

```
Exponential Backoff Formula:
delay = min(initialDelay * (2 ^ retryCount), maxDelay) + jitter

Configuration:
- initialDelay: 1000ms (1 second)
- maxDelay: 60000ms (60 seconds)
- maxRetries: 5
- jitter: ±1000ms random
```

### Duplicate Prevention

```
1. Generate UUID v4 for each message at creation
2. Store synced message IDs in AsyncStorage set
3. Before sync, check if ID exists in synced set
4. If exists, skip sync (already synced)
5. On successful sync, add ID to synced set
```

## Service Interactions

```
┌─────────────────┐
│ EmergencyButton │
└────────┬────────┘
         │ onPress
         ↓
┌─────────────────────┐
│ MessageQueueManager │
│ - enqueue()         │
│ - persist()         │
│ - updateState()     │
└────────┬────────────┘
         │
         ├──────────────┐
         │              │
         ↓              ↓
┌─────────────────┐  ┌──────────────┐
│  SyncManager    │  │ MeshLogic    │
│  (network)      │  │ (BLE)        │
└────────┬────────┘  └──────────────┘
         │
         ↓
┌─────────────────┐
│ NetworkMonitor  │
│ - detectRecovery│
│ - triggerSync   │
└─────────────────┘
```

## Failure Scenarios

### Scenario 1: App Crash During Transmission
- Message already persisted in AsyncStorage
- On app restart, MessageQueueManager loads queue
- All PENDING messages remain in queue
- SyncManager processes them when network available

### Scenario 2: Device Reboot
- AsyncStorage persists across reboots
- Message queue survives intact
- NetworkMonitor detects connectivity on boot
- Automatic sync triggered

### Scenario 3: Network Loss During Sync
- SyncManager catches error
- Increments retryCount
- Schedules retry with exponential backoff
- Message remains in queue until successful

### Scenario 4: Duplicate Sync Attempt
- UUID checked against synced_message_ids set
- If already synced, skip upload
- Prevents duplicate records in Supabase

## Storage Schema

### AsyncStorage Structure

```javascript
{
  // Main message queue
  'forbien_message_queue': [
    {
      id: 'uuid-v4',
      type: 'SOS',
      payload: { ... },
      deliveryState: 'PENDING',
      retryCount: 0,
      lastRetryAt: null,
      createdAt: 1234567890,
      syncedAt: null,
      errorMessage: null
    }
  ],
  
  // Deduplication set
  'forbien_synced_message_ids': [
    'uuid-v4-1',
    'uuid-v4-2'
  ],
  
  // Queue metadata
  'forbien_queue_metadata': {
    totalMessages: 10,
    pendingCount: 3,
    syncedCount: 7,
    lastSyncAt: 1234567890,
    lastSyncError: null
  }
}
```

### Supabase Schema (for reference)

```sql
CREATE TABLE emergency_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users,
  type TEXT NOT NULL,
  payload JSONB NOT NULL,
  delivery_state TEXT NOT NULL,
  retry_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  synced_at TIMESTAMP WITH TIME ZONE,
  error_message TEXT,
  UNIQUE(id) -- Prevents duplicates
);

CREATE INDEX idx_emergency_messages_user_id ON emergency_messages(user_id);
CREATE INDEX idx_emergency_messages_delivery_state ON emergency_messages(delivery_state);
CREATE INDEX idx_emergency_messages_created_at ON emergency_messages(created_at);
```

## Implementation Plan

### Phase 1: Core Services
1. Create MessageQueueManager service
2. Create NetworkMonitor service
3. Create SyncManager service
4. Implement message model with delivery states

### Phase 2: Integration
5. Refactor EmergencyButton to use MessageQueueManager
6. Integrate NetworkMonitor with AppContext
7. Connect SyncManager to NetworkMonitor

### Phase 3: Reliability Features
8. Implement exponential backoff retry logic
9. Add duplicate prevention with UUID tracking
10. Add comprehensive error handling and logging

### Phase 4: Testing & Documentation
11. Test all failure scenarios
12. Verify message persistence across app restarts
13. Verify automatic sync on network recovery
14. Generate final architecture diagrams

## Performance Considerations

- **AsyncStorage Operations**: All queue operations are async but fast (<10ms)
- **Sync Throttling**: Minimum 30 seconds between sync attempts to preserve battery
- **Queue Size Limit**: Maximum 1000 messages to prevent storage bloat
- **Batch Sync**: Sync up to 10 messages per batch when network available

## Security Considerations

- **UUID v4**: Cryptographically random message IDs
- **Local Encryption**: Messages stored in AsyncStorage are not encrypted (device-level security)
- **Transmission Security**: Supabase uses HTTPS, BLE uses XOR encryption
- **Audit Trail**: All state transitions logged for forensic analysis

## Monitoring & Observability

### Metrics to Track
- Queue size (total, pending, synced)
- Sync success rate
- Average retry count
- Network recovery detection latency
- Message delivery latency (creation to sync)

### Logs to Capture
- Message enqueue events
- Delivery state transitions
- Sync attempts and results
- Network state changes
- Retry operations with backoff delays

## Conclusion

This architecture ensures that no SOS message is ever lost, even in the most challenging disaster scenarios. The combination of local-first storage, automatic recovery, and intelligent retry logic provides mission-critical reliability for emergency communications.
