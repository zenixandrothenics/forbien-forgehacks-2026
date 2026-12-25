# ForBien Missing Person Emergency Network Architecture

## Executive Summary

The Missing Person Emergency Network provides rapid dissemination of missing person information during disaster scenarios. The system leverages BLE mesh networking for offline distribution, geospatial search radius for nearby user alerting, and HQ synchronization for centralized coordination.

## Core Features

### 1. Missing Person Report
- Comprehensive person information (name, age, physical description)
- Photo upload for visual identification
- Last known location with GPS coordinates
- Time last seen with precision
- Contact information for reporter
- Emergency contact details
- Medical conditions and special needs
- Clothing description
- Behavioral notes

### 2. Photo Upload
- Camera capture for immediate reporting
- Gallery selection for existing photos
- Photo compression for efficient transmission
- Thumbnail generation for quick display
- Cloud storage integration
- Local caching for offline access

### 3. Last Known Location
- GPS coordinates capture
- Manual location override
- Address reverse geocoding
- Location accuracy tracking
- Timestamp for location data
- Map visualization

### 4. Time Last Seen
- Precise timestamp capture
- Relative time display (e.g., "2 hours ago")
- Time range selection (within last hour, day, week)
- Time uncertainty handling
- Last known activity context

### 5. Offline Mesh Distribution
- BLE mesh relay for network-independent distribution
- Multi-hop propagation through nearby devices
- Duplicate prevention with message IDs
- TTL-based expiration (24 hours default)
- Priority-based transmission (critical alerts first)
- Adaptive transmission based on battery level

### 6. Nearby User Alerting
- Geospatial search radius (configurable: 1km, 5km, 10km, 50km)
- Real-time location comparison
- Push notifications for nearby users
- Alert prioritization based on proximity
- Alert history and acknowledgment
- Opt-out capability for users

### 7. HQ Synchronization
- Centralized database for all missing person reports
- Real-time dashboard for responders
- Status tracking (reported, searching, found, resolved)
- Responder assignment and coordination
- Analytics and reporting
- Cross-region alert distribution

### 8. Search Radius System
- Configurable search zones
- Geospatial indexing for fast queries
- Progressive search expansion
- Heat map visualization
- Search area optimization
- Battery-efficient location checks

## Data Model

### MissingPersonReport Schema

```javascript
MissingPersonReport {
  // Core Identification
  id: string (UUID v4)
  reportId: string (human-readable: MP-YYYY-MM-XXXX)
  createdAt: number (timestamp)
  createdBy: string (user ID)
  updatedAt: number (timestamp)
  
  // Person Information
  person: {
    firstName: string
    lastName: string
    dateOfBirth: string (ISO date)
    age: number
    gender: 'male' | 'female' | 'other' | 'unknown'
    height: string (e.g., "5'10\"")
    weight: string (e.g., "160 lbs")
    build: 'slim' | 'average' | 'heavy' | 'unknown'
    hairColor: string
    eyeColor: string
    distinguishingFeatures: string
    medicalConditions: Array<string>
    medications: Array<string>
    specialNeeds: string | null
  }
  
  // Last Known Information
  lastKnown: {
    location: {
      latitude: number
      longitude: number
      accuracy: number
      altitude: number
      timestamp: number
      address: string
    }
    timeLastSeen: number (timestamp)
    timeRange: 'within_hour' | 'within_day' | 'within_week' | 'unknown'
    activity: string (what they were doing)
    clothing: string
    companions: Array<string>
    direction: string (if seen moving)
    vehicle: string (if applicable)
  }
  
  // Contact Information
  reporter: {
    name: string
    relationship: string
    phone: string
    email: string
    address: string
  }
  
  emergencyContact: {
    name: string
    relationship: string
    phone: string
    email: string
  }
  
  // Media
  photos: Array<Photo>
  primaryPhotoId: string | null
  
  // Alert Configuration
  alert: {
    searchRadius: number (meters)
    alertPriority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
    alertEnabled: boolean
    alertExpiresAt: number (timestamp)
  }
  
  // Status
  status: MissingPersonStatus
  statusHistory: Array<StatusUpdate>
  foundAt: number | null
  foundBy: string | null
  foundLocation: object | null
  
  // Transmission
  transmission: {
    queuedAt: number | null
    syncedAt: number | null
    relayedAt: number | null
    deliveredAt: number | null
    channels: Array<TransmissionChannel>
    meshHops: number
  }
  
  // Search Operations
  search: {
    totalSearchers: number
    activeSearchers: number
    searchAreas: Array<SearchArea>
    lastSearchUpdate: number
  }
}
```

### MissingPersonStatus Enum

```javascript
MissingPersonStatus {
  REPORTED: 'REPORTED'              // Report submitted
  SEARCHING: 'SEARCHING'            // Active search in progress
  SIGHTED: 'SIGHTED'                // Person sighted but not confirmed
  FOUND: 'FOUND'                    // Person found and confirmed
  RESOLVED: 'RESOLVED'              // Case resolved
  CANCELLED: 'CANCELLED'            // Report cancelled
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
  isPrimary: boolean
}
```

### StatusUpdate Schema

```javascript
StatusUpdate {
  id: string
  status: MissingPersonStatus
  timestamp: number
  updatedBy: string (user ID or system)
  message: string
  location: {
    latitude: number
    longitude: number
  } | null
  evidence: Array<string> (photo IDs, notes)
}
```

### SearchArea Schema

```javascript
SearchArea {
  id: string
  center: {
    latitude: number
    longitude: number
  }
  radius: number (meters)
  searchers: Array<string> (user IDs)
  status: 'pending' | 'in_progress' | 'completed'
  completedAt: number | null
  results: Array<string> (sighting IDs)
}
```

### SightingReport Schema

```javascript
SightingReport {
  id: string
  missingPersonReportId: string
  reportedBy: string (user ID)
  location: {
    latitude: number
    longitude: number
    accuracy: number
    timestamp: number
    address: string
  }
  timestamp: number (when sighting occurred)
  reportedAt: number (when report submitted)
  confidence: 'certain' | 'likely' | 'possible' | 'unlikely'
  description: string
  photos: Array<Photo>
  verified: boolean
  verifiedBy: string | null
  verifiedAt: number | null
}
```

## Database Schema

### Supabase Tables

```sql
-- Missing person reports table
CREATE TABLE missing_person_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id TEXT UNIQUE NOT NULL,
  created_by UUID REFERENCES auth.users,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Person information
  person JSONB NOT NULL,
  
  -- Last known information
  last_known JSONB NOT NULL,
  
  -- Contact information
  reporter JSONB NOT NULL,
  emergency_contact JSONB NOT NULL,
  
  -- Media
  photos JSONB,
  primary_photo_id TEXT,
  
  -- Alert configuration
  alert JSONB NOT NULL,
  
  -- Status
  status TEXT NOT NULL,
  status_history JSONB,
  found_at TIMESTAMP WITH TIME ZONE,
  found_by UUID REFERENCES auth.users,
  found_location JSONB,
  
  -- Transmission
  transmission JSONB,
  
  -- Search operations
  search JSONB,
  
  -- Geospatial indexing
  location_point GEOGRAPHY(POINT, 4326),
  
  INDEX idx_missing_person_status (status),
  INDEX idx_missing_person_created_by (created_by),
  INDEX idx_missing_person_created_at (created_at),
  INDEX idx_missing_person_location_point (location_point)
);

-- Sighting reports table
CREATE TABLE sighting_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  missing_person_report_id UUID REFERENCES missing_person_reports(id) ON DELETE CASCADE,
  reported_by UUID REFERENCES auth.users,
  
  location JSONB NOT NULL,
  location_point GEOGRAPHY(POINT, 4326),
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  reported_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  confidence TEXT NOT NULL,
  description TEXT,
  photos JSONB,
  
  verified BOOLEAN DEFAULT FALSE,
  verified_by UUID REFERENCES auth.users,
  verified_at TIMESTAMP WITH TIME ZONE,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  INDEX idx_sighting_missing_person (missing_person_report_id),
  INDEX idx_sighting_reported_by (reported_by),
  INDEX idx_sighting_timestamp (timestamp),
  INDEX idx_sighting_location_point (location_point)
);

-- User alerts table (tracks which users have been alerted)
CREATE TABLE user_alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users,
  missing_person_report_id UUID REFERENCES missing_person_reports(id) ON DELETE CASCADE,
  
  alerted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  acknowledged BOOLEAN DEFAULT FALSE,
  acknowledged_at TIMESTAMP WITH TIME ZONE,
  distance_meters NUMBER,
  
  INDEX idx_user_alerts_user_id (user_id),
  INDEX idx_user_alerts_report_id (missing_person_report_id),
  INDEX idx_user_alerts_alerted_at (alerted_at)
);

-- Search areas table
CREATE TABLE search_areas (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  missing_person_report_id UUID REFERENCES missing_person_reports(id) ON DELETE CASCADE,
  
  center_point GEOGRAPHY(POINT, 4326),
  radius_meters NUMBER NOT NULL,
  
  status TEXT NOT NULL,
  completed_at TIMESTAMP WITH TIME ZONE,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  INDEX idx_search_area_report_id (missing_person_report_id),
  INDEX idx_search_area_status (status)
);

-- Enable PostGIS for geospatial queries
CREATE EXTENSION IF NOT EXISTS postgis;

-- Enable RLS
ALTER TABLE missing_person_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE sighting_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE search_areas ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Users can create missing person reports"
  ON missing_person_reports
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Users can view their missing person reports"
  ON missing_person_reports
  FOR SELECT
  TO authenticated
  USING (auth.uid() = created_by);

CREATE POLICY "HQ can view all missing person reports"
  ON missing_person_reports
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'hq'
    )
  );

CREATE POLICY "Users can create sighting reports"
  ON sighting_reports
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = reported_by);

CREATE POLICY "Users can view sighting reports for reports they can access"
  ON sighting_reports
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM missing_person_reports
      WHERE id = sighting_reports.missing_person_report_id
      AND (created_by = auth.uid() OR status = 'SEARCHING')
    )
  );

CREATE POLICY "HQ can view all sighting reports"
  ON sighting_reports
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'hq'
    )
  );
```

## Mesh Packet Format

### Missing Person Alert Packet

```javascript
MeshPacket {
  // Packet identification
  id: string (UUID v4)
  type: 'MISSING_PERSON_ALERT'
  version: '1.0'
  
  // Source and destination
  sourceId: string (device ID)
  destinationId: 'broadcast'
  
  // Payload
  payload: {
    reportId: string
    person: {
      firstName: string
      lastName: string
      age: number
      gender: string
      distinguishingFeatures: string
    }
    lastKnown: {
      location: {
        latitude: number
        longitude: number
      }
      timeLastSeen: number
      clothing: string
    }
    photos: Array<{
      id: string
      thumbnail: string (base64 compressed)
      caption: string
    }>
    alert: {
      searchRadius: number
      priority: string
      expiresAt: number
    }
    reporter: {
      name: string
      phone: string
    }
  }
  
  // Mesh routing
  hopCount: number
  maxHops: number
  path: Array<string>
  
  // Timing
  timestamp: number
  ttl: number (86400000 = 24 hours)
  
  // Reliability
  requiresAck: boolean
  priority: number (0-9, 9 = highest)
}
```

### Sighting Report Packet

```javascript
MeshPacket {
  id: string
  type: 'SIGHTING_REPORT'
  version: '1.0'
  
  sourceId: string
  destinationId: string (report creator's device ID or 'broadcast')
  
  payload: {
    missingPersonReportId: string
    location: {
      latitude: number
      longitude: number
    }
    timestamp: number
    confidence: string
    description: string
    photos: Array<{
      id: string
      thumbnail: string
    }>
    reportedBy: {
      userId: string
      name: string
      phone: string
    }
  }
  
  hopCount: number
  maxHops: number
  path: Array<string>
  
  timestamp: number
  ttl: number (3600000 = 1 hour)
  
  requiresAck: true
  priority: 8
}
```

## Offline-First Architecture

### Data Flow

```
User Creates Report
    ↓
MissingPersonService
    ↓
AsyncStorage (local cache)
    ↓
MessageQueueManager (transmission queue)
    ↓
┌─────────────┬─────────────┬─────────────┐
│   Online    │   Offline   │   Mesh      │
│  Channel    │   Queue     │  Channel    │
└─────────────┴─────────────┴─────────────┘
    ↓              ↓              ↓
Supabase    Network Recovery  MeshLogicEnhanced
    ↓              ↓              ↓
HQ Dashboard    Auto Sync      Peer Relay
                                 ↓
                            Destination Device
                                 ↓
                            Network Recovery
                                 ↓
                            Supabase Sync
```

### Local Storage Schema

```javascript
AsyncStorage {
  // Draft reports
  'forbien_mp_drafts': Array<MissingPersonReport>
  
  // Cached reports
  'forbien_mp_cache': Map<reportId, MissingPersonReport>
  
  // Photos
  'forbien_mp_photos': Map<photoId, Photo>
  
  // Received alerts
  'forbien_mp_alerts': Array<MeshPacket>
  
  // Sighting reports
  'forbien_mp_sightings': Array<SightingReport>
  
  // User preferences
  'forbien_mp_preferences': {
    alertOptIn: boolean
    maxSearchRadius: number
    notificationEnabled: boolean
  }
}
```

### Sync Strategy

1. **Report Creation**
   - Save to AsyncStorage immediately
   - Enqueue in MessageQueueManager
   - Attempt immediate sync if online
   - Queue for later if offline

2. **Mesh Distribution**
   - Create mesh packet with compressed data
   - Relay via MeshLogicEnhanced
   - Track hop count and path
   - Store received alerts locally

3. **HQ Synchronization**
   - NetworkMonitor detects recovery
   - SyncManager processes queued reports
   - Supabase upserts with conflict resolution
   - HQ dashboard updates in real-time

4. **Nearby Alerting**
   - Periodic location check (every 5 minutes)
   - Query Supabase for nearby alerts
   - Compare with user's current location
   - Send push notification if within radius
   - Store alert in local cache

## Search Radius System

### Geospatial Query

```sql
-- Find missing person reports within radius of user location
SELECT 
  id,
  report_id,
  person,
  last_known,
  status,
  ST_Distance(
    location_point,
    ST_MakePoint($1, $2)::geography
  ) as distance_meters
FROM missing_person_reports
WHERE 
  status IN ('REPORTED', 'SEARCHING', 'SIGHTED')
  AND alert->>'alertEnabled' = 'true'
  AND ST_DWithin(
    location_point,
    ST_MakePoint($1, $2)::geography,
    $3  -- radius in meters
  )
ORDER BY distance_meters ASC;
```

### Progressive Search Expansion

1. **Initial Search** (1km radius)
   - Immediate alerts for very close reports
   - High priority notifications

2. **Secondary Search** (5km radius)
   - Broader alerts for active searches
   - Medium priority notifications

3. **Tertiary Search** (10km radius)
   - Wide area alerts for critical cases
   - Low priority notifications

4. **Regional Search** (50km radius)
   - Regional alerts for extended searches
   - Digest notifications

### Battery Optimization

- Adaptive check intervals based on:
  - Battery level
  - Number of active alerts
  - User movement
  - Time of day

- Background location throttling
- Batch geospatial queries
- Cached location data

## UI Screens

### 1. Missing Person Report Creation Screen

**Purpose**: Create comprehensive missing person report

**Components**:
- Person information form (name, age, physical description)
- Photo upload (camera/gallery)
- Last known location capture
- Time last seen selector
- Clothing description
- Contact information
- Emergency contact
- Medical conditions
- Special needs
- Alert configuration (search radius, priority)
- Submit button

### 2. Missing Person Tracking Screen

**Purpose**: Track status of missing person report

**Components**:
- Person summary (name, photo, description)
- Status badge and timeline
- Last known location map
- Time since last seen
- Search radius visualization
- Active searchers count
- Sighting reports list
- Action buttons (update, cancel, mark found)
- Share functionality

### 3. Nearby Alerts Screen

**Purpose**: Display nearby missing person alerts

**Components**:
- Alert list with distance
- Person photo and description
- Last known location
- Time since last seen
- Map view with all alerts
- Filter by distance
- Filter by priority
- Acknowledge button
- Report sighting button

### 4. Sighting Report Screen

**Purpose**: Report sighting of missing person

**Components**:
- Missing person reference
- Location capture
- Time of sighting
- Confidence selector
- Description field
- Photo upload
- Submit button

### 5. HQ Dashboard Screen

**Purpose**: Centralized missing person management

**Components**:
- Overview statistics (total, searching, found)
- Active cases list
- Geographic heatmap
- Search area visualization
- Responder assignment
- Status updates
- Analytics dashboard

## Performance Considerations

- Photo compression (max 500KB per photo)
- Thumbnail generation (100x100px)
- Batch photo uploads
- Lazy loading of photo galleries
- Debounced location updates
- Optimistic UI updates
- Background sync for large payloads
- Geospatial query optimization with indexes

## Security Considerations

- Photo encryption at rest
- Location privacy controls
- Role-based access control
- Audit logging for all updates
- Secure photo upload to cloud storage
- Data retention policies (auto-archive after 30 days)
- PII protection for sensitive information

## Disaster Scenario Prioritization

### Critical Features for Disasters

1. **Offline-First Design**
   - All functionality works without network
   - Mesh distribution ensures information spreads
   - Local caching for all data

2. **Battery Efficiency**
   - Adaptive location checking
   - Throttled mesh transmission
   - Background sync optimization

3. **Rapid Dissemination**
   - High-priority mesh packets
   - Multi-hop relay optimization
   - Immediate local alerts

4. **Low Bandwidth**
   - Compressed photo thumbnails
   - Minimal packet sizes
   - Progressive data loading

5. **Resilient Architecture**
   - Circuit breaker for failures
   - Automatic retry with exponential backoff
   - Graceful degradation

## Implementation Priority

### Phase 1: Core Data Model
1. Create MissingPersonReport data model
2. Create type definitions and enums
3. Design database schema
4. Create mesh packet format

### Phase 2: Service Layer
5. Create MissingPersonService
6. Implement photo management
7. Implement location capture
8. Implement search radius system

### Phase 3: Mesh Integration
9. Implement mesh packet creation
10. Integrate with MeshLogicEnhanced
11. Implement alert distribution
12. Implement sighting relay

### Phase 4: UI Screens
13. Create report creation screen
14. Create tracking screen
15. Create nearby alerts screen
16. Create sighting report screen

### Phase 5: HQ Integration
17. Create HQ dashboard service
18. Implement Supabase sync
19. Create HQ dashboard screen
20. Implement analytics

## Conclusion

The Missing Person Emergency Network provides comprehensive missing person reporting and alerting optimized for disaster scenarios. The system ensures rapid information dissemination through offline mesh distribution, efficient nearby user alerting through geospatial search, and centralized coordination through HQ synchronization.
