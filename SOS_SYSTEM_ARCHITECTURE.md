# ForBien Next-Generation SOS System Architecture

## Executive Summary

The next-generation SOS system provides comprehensive emergency reporting with rich data capture, multi-channel transmission (online/offline/BLE mesh), and real-time tracking. The system ensures critical emergency information reaches responders regardless of network conditions.

## SOS Data Model

### EmergencyReport Schema

```javascript
EmergencyReport {
  // Core Identification
  id: string (UUID v4)
  reportId: string (human-readable format: SOS-YYYY-MM-XXXX)
  createdAt: number (timestamp)
  createdBy: string (user ID)
  
  // Emergency Classification
  emergencyType: EmergencyType
  priority: PriorityLevel
  status: SOSStatus
  
  // Location Information
  location: {
    latitude: number
    longitude: number
    accuracy: number
    altitude: number
    timestamp: number
    address: string (reverse geocoded)
  }
  
  // People Information
  peopleCount: number
  peopleDetails: Array<PersonDetail>
  
  // Injury Information
  injuries: Array<Injury>
  totalInjured: number
  criticalInjuries: number
  
  // Media
  photos: Array<Photo>
  photoCount: number
  
  // Additional Information
  notes: string
  tags: Array<string>
  
  // Transmission Status
  transmission: {
    queuedAt: number
    syncedAt: number | null
    relayedAt: number | null
    deliveredAt: number | null
    channels: Array<TransmissionChannel>
  }
  
  // Tracking
  tracking: {
    lastUpdate: number
    updates: Array<StatusUpdate>
    responderAssigned: string | null
    eta: number | null
  }
}
```

### EmergencyType Enum

```javascript
EmergencyType {
  MEDICAL_EMERGENCY: 'medical_emergency'
  FIRE: 'fire'
  NATURAL_DISASTER: 'natural_disaster'
  STRUCTURAL_COLLAPSE: 'structural_collapse'
  FLOOD: 'flood'
  EARTHQUAKE: 'earthquake'
  HAZARDOUS_MATERIAL: 'hazardous_material'
  VEHICLE_ACCIDENT: 'vehicle_accident'
  VIOLENCE: 'violence'
  MISSING_PERSON: 'missing_person'
  OTHER: 'other'
}
```

### PriorityLevel Enum

```javascript
PriorityLevel {
  CRITICAL: 'CRITICAL'      // Life-threatening, immediate response required
  HIGH: 'HIGH'              // Serious but not immediately life-threatening
  MEDIUM: 'MEDIUM'          // Urgent but stable
  LOW: 'LOW'                // Non-urgent
}
```

### SOSStatus Enum

```javascript
SOSStatus {
  DRAFT: 'DRAFT'                    // Being created
  SUBMITTED: 'SUBMITTED'            // Submitted for transmission
  QUEUED: 'QUEUED'                  // In transmission queue
  RELAYING: 'RELAYING'              // Being relayed via mesh
  SYNCING: 'SYNCING'                // Syncing to server
  DELIVERED: 'DELIVERED'            // Delivered to HQ
  ACKNOWLEDGED: 'ACKNOWLEDGED'      // HQ acknowledged receipt
  RESPONDER_ASSIGNED: 'RESPONDER_ASSIGNED'  // Responder en route
  ON_SCENE: 'ON_SCENE'              // Responder on scene
  RESOLVED: 'RESOLVED'              // Emergency resolved
  CANCELLED: 'CANCELLED'            // Cancelled by user
}
```

### PersonDetail Schema

```javascript
PersonDetail {
  id: string
  age: number | null
  gender: 'male' | 'female' | 'other' | null
  condition: 'stable' | 'critical' | 'unknown' | null
  injuries: Array<string>
  location: 'inside' | 'outside' | 'trapped' | 'evacuated' | null
  notes: string | null
}
```

### Injury Schema

```javascript
Injury {
  id: string
  type: InjuryType
  severity: InjurySeverity
  bodyPart: string
  description: string
  requiresImmediateAttention: boolean
}
```

### InjuryType Enum

```javascript
InjuryType {
  TRAUMA: 'trauma'
  BURNS: 'burns'
  FRACTURE: 'fracture'
  BLEEDING: 'bleeding'
  UNCONSCIOUS: 'unconscious'
  BREATHING_DIFFICULTY: 'breathing_difficulty'
  CARDIAC_ARREST: 'cardiac_arrest'
  HEAD_INJURY: 'head_injury'
  SPINAL_INJURY: 'spinal_injury'
  OTHER: 'other'
}
```

### InjurySeverity Enum

```javascript
InjurySeverity {
  CRITICAL: 'CRITICAL'      // Life-threatening
  SERIOUS: 'SERIOUS'        // Requires hospital
  MODERATE: 'MODERATE'      // Requires medical attention
  MINOR: 'MINOR'          // First aid only
}
```

### Photo Schema

```javascript
Photo {
  id: string
  uri: string (local file URI)
  thumbnail: string (base64 or URI)
  caption: string | null
  timestamp: number
  size: number (bytes)
  uploaded: boolean
  cloudUrl: string | null
}
```

### TransmissionChannel Enum

```javascript
TransmissionChannel {
  ONLINE: 'ONLINE'              // Direct internet connection
  MESH: 'MESH'                  // BLE mesh relay
  OFFLINE_QUEUE: 'OFFLINE_QUEUE' // Queued for later sync
}
```

### StatusUpdate Schema

```javascript
StatusUpdate {
  id: string
  status: SOSStatus
  timestamp: number
  updatedBy: string (user ID or system)
  message: string
  location: {
    latitude: number
    longitude: number
  } | null
}
```

## Screen Architecture

### 1. SOS Creation Screen

**Purpose**: Capture comprehensive emergency information

**Components**:
- Emergency Type Selector (dropdown with icons)
- Priority Level Selector (CRITICAL/HIGH/MEDIUM/LOW)
- GPS Location Display (with manual override option)
- Number of People Counter (with details expansion)
- Injury Reporting Form (add multiple injuries)
- Photo Capture (camera/gallery integration)
- Notes Field (multiline text input)
- Tags Input (for quick categorization)
- Submit Button (with confirmation dialog)

**Layout**:
```
┌─────────────────────────────────────┐
│  Create Emergency Report           │
├─────────────────────────────────────┤
│  Emergency Type: [Medical ▼]       │
│  Priority: [CRITICAL ▼]            │
│                                     │
│  📍 Location:                      │
│  37.7749° N, 122.4194° W           │
│  [View on Map] [Edit Location]     │
│                                     │
│  👥 People Affected: [3]           │
│  [+ Add Person Details]            │
│                                     │
  🏥 Injuries:                       │
│  • Trauma - Critical - Head        │
│  [+ Add Injury]                    │
│                                     │
│  📷 Photos: [2]                     │
│  [📷 Take Photo] [📁 Gallery]      │
│                                     │
│  📝 Notes:                          │
│  [_____________________________]     │
│  [_____________________________]     │
│                                     │
│  🏷️ Tags: #fire #building          │
│  [+ Add Tag]                       │
│                                     │
│  [CANCEL]          [SUBMIT SOS]     │
└─────────────────────────────────────┘
```

### 2. SOS Tracking Screen

**Purpose**: Monitor SOS status and receive updates

**Components**:
- SOS Summary Card (emergency type, priority, status)
- Live Status Timeline (vertical timeline with updates)
- Map View (location of incident and responders)
- People Status (number of people, conditions)
- Injury Summary (total injured, critical count)
- Photo Gallery (incident photos)
- Notes Display (user and responder notes)
- Responder Information (assigned responder, ETA)
- Action Buttons (cancel, update, add info)

**Layout**:
```
┌─────────────────────────────────────┐
│  SOS Tracking                       │
│  SOS-2024-06-08-001                │
├─────────────────────────────────────┤
│  🔴 CRITICAL - Medical Emergency    │
│  Status: RESPONDER_ASSIGNED         │
│                                     │
│  📍 Location:                      │
│  [Map View]                         │
│  123 Main St, San Francisco         │
│                                     │
│  ━━━ Status Timeline ━━━          │
│  ● SUBMITTED - 10:30 AM            │
│  ● DELIVERED - 10:31 AM            │
│  ● ACKNOWLEDGED - 10:32 AM         │
│  ● RESPONDER_ASSIGNED - 10:35 AM    │
│  ○ ON_SCENE - ETA 5 min            │
│                                     │
│  👥 People: 3                       │
│  • Person 1 - Critical             │
│  • Person 2 - Stable               │
│  • Person 3 - Stable               │
│                                     │
│  🏥 Injuries: 2                     │
│  • Trauma - Critical - Head        │
│  • Fracture - Serious - Arm       │
│                                     │
│  👮 Responder: Unit A-7            │
│  ETA: 5 minutes                    │
│                                     │
│  📷 Photos (2) [View All]           │
│  [Photo] [Photo]                   │
│                                     │
│  [CANCEL] [UPDATE] [ADD INFO]      │
└─────────────────────────────────────┘
```

### 3. HQ Dashboard Data Structure

**Purpose**: Centralized emergency management interface

**Dashboard Schema**

```javascript
HQDashboard {
  // Overview Statistics
  overview: {
    totalActiveSOS: number
    criticalSOS: number
    highPrioritySOS: number
    mediumPrioritySOS: number
    lowPrioritySOS: number
    todayCount: number
    weekCount: number
    monthCount: number
  }
  
  // Active Incidents
  activeIncidents: Array<EmergencyReport>
  
  // Responder Status
  responders: {
    total: number
    available: number
    onScene: number
    enRoute: number
    unavailable: number
  }
  
  // Geographic Distribution
  geographic: {
    byRegion: Array<RegionStats>
    byType: Map<EmergencyType, number>
    heatmap: Array<HeatmapPoint>
  }
  
  // Response Metrics
  metrics: {
    averageResponseTime: number
    averageResolutionTime: number
    successRate: number
    responderUtilization: number
  }
  
  // Alerts
  alerts: Array<Alert>
}
```

**RegionStats Schema**

```javascript
RegionStats {
  regionId: string
  regionName: string
  activeSOS: number
  criticalSOS: number
  respondersAvailable: number
  averageResponseTime: number
}
```

**HeatmapPoint Schema**

```javascript
HeatmapPoint {
  latitude: number
  longitude: number
  intensity: number (0-1)
  emergencyType: EmergencyType
}
```

**Alert Schema**

```javascript
Alert {
  id: string
  type: 'CRITICAL_SOS' | 'RESPONDER_UNAVAILABLE' | 'SYSTEM'
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
  message: string
  sosId: string | null
  timestamp: number
  acknowledged: boolean
}
```

## Transmission Architecture

### Online Transmission

```
SOS Creation → MessageQueueManager → Supabase → HQ Dashboard
                    ↓
               AsyncStorage (persistence)
```

### Offline Transmission

```
SOS Creation → MessageQueueManager → AsyncStorage (queued)
                    ↓
               Network Recovery → Supabase → HQ Dashboard
```

### BLE Mesh Transmission

```
SOS Creation → MessageQueueManager → MeshLogicEnhanced → Peer Relay
                    ↓                                          ↓
               AsyncStorage (persistence)              Destination Device
                                                          ↓
                                                     Network Recovery
                                                          ↓
                                                     Supabase → HQ Dashboard
```

## Integration Points

### MessageQueueManager Integration

```javascript
// Enqueue SOS report
const emergencyReport = createEmergencyReport(formData);
const message = await messageQueueManager.enqueue({
  type: 'SOS',
  payload: emergencyReport,
  priority: emergencyReport.priority,
}, 'SOS');
```

### SOSHandler Integration

```javascript
// Send SOS via SOSHandler
const result = await sosHandler.sendSOS({
  message: 'EMERGENCY',
  priority: emergencyReport.priority,
  unitId: user.id,
  emergencyReport, // Full report data
});
```

### MeshLogicEnhanced Integration

```javascript
// Relay via mesh
await meshLogicEnhanced.relayMessage({
  id: emergencyReport.id,
  type: 'SOS',
  sourceId: deviceId,
  destinationId: 'broadcast',
  payload: emergencyReport,
  hopCount: 0,
  maxHops: 10,
  path: [deviceId],
  requiresAck: true,
});
```

## Storage Schema

### Supabase Table: emergency_reports

```sql
CREATE TABLE emergency_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id TEXT UNIQUE NOT NULL,
  created_by UUID REFERENCES auth.users,
  emergency_type TEXT NOT NULL,
  priority TEXT NOT NULL,
  status TEXT NOT NULL,
  
  location JSONB NOT NULL,
  people_count INTEGER NOT NULL,
  people_details JSONB,
  injuries JSONB,
  total_injured INTEGER DEFAULT 0,
  critical_injuries INTEGER DEFAULT 0,
  
  photos JSONB,
  photo_count INTEGER DEFAULT 0,
  notes TEXT,
  tags TEXT[],
  
  transmission JSONB,
  tracking JSONB,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  INDEX idx_emergency_reports_status (status),
  INDEX idx_emergency_reports_priority (priority),
  INDEX idx_emergency_reports_type (emergency_type),
  INDEX idx_emergency_reports_created_by (created_by),
  INDEX idx_emergency_reports_created_at (created_at)
);

CREATE TABLE status_updates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id UUID REFERENCES emergency_reports(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  updated_by UUID REFERENCES auth.users,
  message TEXT,
  location JSONB,
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  INDEX idx_status_updates_report_id (report_id),
  INDEX idx_status_updates_timestamp (timestamp)
);
```

### AsyncStorage Schema

```javascript
AsyncStorage:
- forbien_sos_drafts: Array<draft reports>
- forbien_sos_cache: Map<reportId, EmergencyReport>
- forbien_sos_photos: Map<photoId, Photo>
```

## Implementation Priority

### Phase 1: Core Data Model
1. Create EmergencyReport data model
2. Create enum definitions
3. Create validation schemas

### Phase 2: SOS Creation Screen
4. Build SOS creation UI
5. Implement form validation
6. Add GPS location capture
7. Add photo capture functionality
8. Integrate with MessageQueueManager

### Phase 3: SOS Tracking Screen
9. Build SOS tracking UI
10. Implement status timeline
11. Add map view integration
12. Implement real-time updates
13. Add responder information display

### Phase 4: HQ Dashboard
14. Design dashboard data structure
15. Create dashboard API endpoints
16. Build dashboard UI
17. Implement real-time updates
18. Add alert system

### Phase 5: Multi-Channel Integration
19. Integrate online transmission
20. Integrate offline queue
21. Integrate BLE mesh relay
22. Test all transmission channels

## Performance Considerations

- Photo compression before upload
- Batch photo uploads
- Lazy loading of photo galleries
- Debounced location updates
- Optimistic UI updates
- Background sync for large payloads

## Security Considerations

- Photo encryption at rest
- Location privacy controls
- Role-based access control
- Audit logging for all updates
- Secure photo upload to cloud storage
- Data retention policies

## Conclusion

The next-generation SOS system provides comprehensive emergency reporting with rich data capture, multi-channel transmission, and real-time tracking. The system ensures critical information reaches responders regardless of network conditions through online, offline, and BLE mesh transmission channels.
