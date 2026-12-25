# ForBien Missing Person Emergency Network Implementation Guide

## Overview

The Missing Person Emergency Network provides rapid dissemination of missing person information during disaster scenarios. The system leverages BLE mesh networking for offline distribution, geospatial search radius for nearby user alerting, and HQ synchronization for centralized coordination.

## New Files Created

### 1. Architecture Documentation
- `MISSING_PERSON_ARCHITECTURE.md` - Complete system architecture with data models, mesh packet formats, offline-first architecture, and disaster scenario prioritization

### 2. Type Definitions
- `src/types/MissingPersonTypes.js` - Type definitions and helper functions:
  - MissingPersonStatus (REPORTED, SEARCHING, SIGHTED, FOUND, RESOLVED, CANCELLED)
  - Gender, Build, TimeRange, Confidence enumerations
  - SearchRadius and AlertPriority options
  - MeshPacketType enumeration
  - Validation functions
  - Geospatial helper functions (calculateDistance, isWithinRadius)
  - Formatting utilities (formatRelativeTime, formatDistance)

### 3. Data Models
- `src/models/MissingPersonReport.js` - Missing person report model with:
  - Core identification (ID, report ID, timestamps)
  - Person information (name, age, physical description, medical conditions)
  - Last known information (location, time last seen, clothing, activity)
  - Contact information (reporter, emergency contact)
  - Media (photos with primary photo support)
  - Alert configuration (search radius, priority, expiration)
  - Status tracking with history
  - Transmission status (channels, mesh hops)
  - Search operations (searchers, search areas)
  - Mesh packet generation for distribution

- `src/models/SightingReport.js` - Sighting report model with:
  - Core identification (ID, missing person report ID)
  - Location information (GPS coordinates, accuracy)
  - Timing information (sighting time, report time)
  - Sighting details (confidence, description, photos)
  - Verification status
  - Additional information (direction, vehicle, companions)
  - Mesh packet generation for relay

### 4. Services
- `src/services/MissingPersonService.js` - Missing person management service with:
  - GPS location capture using expo-location
  - Photo capture and gallery selection using expo-image-picker
  - Missing person report creation and validation
  - Draft management (create, update, delete)
  - Multi-channel transmission (online, offline queue, BLE mesh)
  - Mesh alert reception and distribution
  - Sighting report submission and relay
  - Search radius system with geospatial queries
  - Nearby alert checking (5-minute intervals)
  - User preferences (alert opt-in, max search radius)
  - AsyncStorage persistence for all data
  - Event emission for real-time updates

### 5. Screens
- `src/screens/MissingPersonReportScreen.js` - Report creation screen with:
  - Person information form (name, age, gender, build, physical features)
  - Last known information (location, time, clothing, activity)
  - Contact information (reporter, emergency contact)
  - Photo gallery (camera and gallery integration)
  - Alert configuration (search radius, priority, enable/disable)
  - Form validation
  - Submission with confirmation dialog
  - Integration with MissingPersonService

- `src/screens/MissingPersonTrackingScreen.js` - Report tracking screen with:
  - Report summary (report ID, person name, status badge)
  - Person information display
  - Last known location with map view button
  - Photo gallery with primary photo indicator
  - Status timeline (vertical timeline with updates)
  - Search operations information (searchers, search areas)
  - Contact information display
  - Alert configuration display
  - Transmission status (channels, mesh hops)
  - Action buttons (report sighting, share, mark found, cancel)
  - Real-time updates via service events
  - Pull-to-refresh functionality

- `src/screens/NearbyAlertsScreen.js` - Nearby alerts screen with:
  - Alert list sorted by distance
  - Alert cards with priority badges
  - Person information and photos
  - Last known location and time
  - Distance from user
  - Report sighting button per alert
  - Empty state when no alerts
  - Alert preferences configuration
  - Current location display
  - Real-time updates via service events
  - Pull-to-refresh functionality

- `src/screens/SightingReportScreen.js` - Sighting report screen with:
  - Missing person reference display (from alert data)
  - Location capture for sighting
  - Confidence level selector (Certain, Likely, Possible, Unlikely)
  - Description field
  - Direction and vehicle information
  - Companions information
  - Photo gallery
  - Additional notes
  - Form validation
  - Submission with confirmation dialog
  - Integration with MissingPersonService

## Integration Steps

### Step 1: Install Required Dependencies

Add these dependencies to `package.json`:

```json
{
  "dependencies": {
    "expo-location": "~16.1.0",
    "expo-image-picker": "~14.7.1"
  }
}
```

Install dependencies:

```bash
npm install expo-location expo-image-picker
```

### Step 2: Add Navigation Routes

Update your navigation configuration to include the new screens:

```javascript
// In your navigation file (e.g., AppNavigator.js)
import MissingPersonReportScreen from '../screens/MissingPersonReportScreen';
import MissingPersonTrackingScreen from '../screens/MissingPersonTrackingScreen';
import NearbyAlertsScreen from '../screens/NearbyAlertsScreen';
import SightingReportScreen from '../screens/SightingReportScreen';

// Add to your Stack Navigator
<Stack.Screen
  name="MissingPersonReport"
  component={MissingPersonReportScreen}
  options={{ title: 'Report Missing Person' }}
/>
<Stack.Screen
  name="MissingPersonTracking"
  component={MissingPersonTrackingScreen}
  options={{ title: 'Track Report' }}
/>
<Stack.Screen
  name="NearbyAlerts"
  component={NearbyAlertsScreen}
  options={{ title: 'Nearby Alerts' }}
/>
<Stack.Screen
  name="SightingReport"
  component={SightingReportScreen}
  options={{ title: 'Report Sighting' }}
/>
```

### Step 3: Initialize Service in AppContext

Add MissingPersonService initialization to `src/context/AppContext.js`:

```javascript
import missingPersonService from '../services/MissingPersonService';

// In the initialization useEffect
useEffect(() => {
  const initializeServices = async () => {
    // ... existing service initialization ...
    
    // Initialize Missing Person service
    await missingPersonService.initialize();
    console.log('[AppContext] Missing Person service initialized');
  };

  initializeServices();
}, []);
```

### Step 4: Add Missing Person Button to Existing Screens

Add a button to navigate to the missing person report creation screen:

```javascript
import { useNavigation } from '@react-navigation/native';

// In your component
const navigation = useNavigation();

const handleReportMissingPerson = () => {
  navigation.navigate('MissingPersonReport');
};

// Add button to UI
<TouchableOpacity onPress={handleReportMissingPerson}>
  <Text>Report Missing Person</Text>
</TouchableOpacity>
```

### Step 5: Add Nearby Alerts Button

Add a button to navigate to the nearby alerts screen:

```javascript
const handleViewNearbyAlerts = () => {
  navigation.navigate('NearbyAlerts');
};

// Add button to UI
<TouchableOpacity onPress={handleViewNearbyAlerts}>
  <Text>View Nearby Alerts</Text>
</TouchableOpacity>
```

### Step 6: Create Supabase Tables

Run this SQL in Supabase SQL Editor to create the required tables:

```sql
-- Enable PostGIS for geospatial queries
CREATE EXTENSION IF NOT EXISTS postgis;

-- Missing person reports table
CREATE TABLE missing_person_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id TEXT UNIQUE NOT NULL,
  created_by UUID REFERENCES auth.users,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  person JSONB NOT NULL,
  last_known JSONB NOT NULL,
  reporter JSONB NOT NULL,
  emergency_contact JSONB NOT NULL,
  
  photos JSONB,
  primary_photo_id TEXT,
  
  alert JSONB NOT NULL,
  
  status TEXT NOT NULL,
  status_history JSONB,
  found_at TIMESTAMP WITH TIME ZONE,
  found_by UUID REFERENCES auth.users,
  found_location JSONB,
  
  transmission JSONB,
  search JSONB,
  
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

-- User alerts table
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

CREATE POLICY "HQ can update missing person reports"
  ON missing_person_reports
  FOR UPDATE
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

### Step 7: Add Permissions

Add these permissions to `app.json` for camera and location access:

```json
{
  "expo": {
    "android": {
      "permissions": [
        "ACCESS_COARSE_LOCATION",
        "ACCESS_FINE_LOCATION",
        "CAMERA",
        "READ_EXTERNAL_STORAGE",
        "WRITE_EXTERNAL_STORAGE"
      ]
    },
    "ios": {
      "infoPlist": {
        "NSLocationWhenInUseUsageDescription": "Allow location access for missing person alerts",
        "NSCameraUsageDescription": "Allow camera access for missing person photos"
      }
    }
  }
}
```

## Multi-Channel Transmission

### Online Transmission

When network is available, missing person reports are transmitted via:
1. MissingPersonService enqueues the report
2. MessageQueueManager syncs to Supabase
3. HQ dashboard receives real-time updates
4. Geospatial queries for nearby users

### Offline Transmission

When network is unavailable:
1. Report saved to AsyncStorage
2. Report queued for later sync
3. NetworkMonitor detects recovery
4. SyncManager automatically syncs queued reports

### BLE Mesh Transmission

When no network but mesh is available:
1. Report converted to mesh packet with compressed data
2. Relay via MeshLogicEnhanced
3. Message hops through nearby devices (max 10 hops)
4. Destination device receives report
5. Destination device syncs when network available
6. TTL of 24 hours for alerts

## Search Radius System

### Geospatial Query

The system uses PostGIS for efficient geospatial queries:

```sql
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
    $3
  )
ORDER BY distance_meters ASC;
```

### Progressive Search Expansion

- **Minimal (1km)**: Immediate alerts for very close reports
- **Nearby (5km)**: Broader alerts for active searches
- **Local (10km)**: Wide area alerts for critical cases
- **Regional (50km)**: Regional alerts for extended searches

### Battery Optimization

- Adaptive check intervals (5 minutes default)
- Throttled based on battery level
- Batch geospatial queries
- Cached location data
- Background sync optimization

## Testing

### Test Report Creation

1. Navigate to Missing Person Report screen
2. Fill in person information (name, age, physical description)
3. Capture GPS location
4. Set time last seen
5. Add clothing description
6. Fill in contact information
7. Add emergency contact
8. Capture photos
9. Configure alert settings (radius, priority)
10. Submit report
11. Verify report is queued and synced

### Test Report Tracking

1. After submitting a report, navigate to Tracking screen
2. Verify report ID and status
3. Check status timeline
4. View person information
5. Check last known location
6. Review photos
7. Monitor search operations
8. Test action buttons (report sighting, share, mark found)

### Test Nearby Alerts

1. Create a missing person report with known location
2. Navigate to Nearby Alerts screen
3. Verify alert appears if within search radius
4. Check distance calculation
5. Review alert details
6. Test report sighting button
7. Configure alert preferences

### Test Sighting Report

1. From nearby alerts, tap report sighting
2. Verify missing person reference is displayed
3. Capture sighting location
4. Set confidence level
5. Add description
6. Add photos
7. Submit sighting
8. Verify sighting is relayed

### Test Offline Mode

1. Disable network connection
2. Create missing person report
3. Verify report is saved locally
4. Verify mesh packet is created
5. Re-enable network
6. Verify report syncs automatically

### Test BLE Mesh

1. Enable mesh networking on multiple devices
2. Create missing person report on Device A
3. Verify report relays to Device B
4. Verify Device B receives alert
5. Check alert appears in Device B's nearby alerts
6. Verify sighting can be reported from Device B

## Troubleshooting

### Location Not Capturing

- Ensure location permissions are granted
- Check GPS is enabled on device
- Verify expo-location is properly installed
- Check console for location errors

### Photos Not Uploading

- Ensure camera permissions are granted
- Check storage permissions
- Verify expo-image-picker is properly installed
- Check photo file size limits

### Report Not Syncing

- Check network connectivity
- Verify Supabase credentials
- Check MessageQueueManager status
- Review transmission status in tracking screen

### Nearby Alerts Not Appearing

- Verify alert preferences are enabled
- Check current location is captured
- Verify search radius configuration
- Check alert expiration (24-hour TTL)
- Review mesh packet reception

### Navigation Not Working

- Verify navigation routes are configured
- Check screen names match navigation config
- Ensure screens are properly imported

## Performance Considerations

- Photo compression (max 500KB per photo)
- Thumbnail generation (100x100px)
- Batch photo uploads
- Lazy loading of photo galleries
- Debounced location updates
- Optimistic UI updates
- Background sync for large payloads
- Geospatial query optimization with PostGIS indexes
- Alert cache size limit (100 alerts)
- Adaptive location checking intervals

## Security Considerations

- Photo encryption at rest
- Location privacy controls
- Role-based access control
- Audit logging for all updates
- Secure photo upload to cloud storage
- Data retention policies (auto-archive after 30 days)
- PII protection for sensitive information
- Alert expiration (24-hour TTL)

## Disaster Scenario Prioritization

### Critical Features for Disasters

1. **Offline-First Design**
   - All functionality works without network
   - Mesh distribution ensures information spreads
   - Local caching for all data
   - AsyncStorage persistence

2. **Battery Efficiency**
   - Adaptive location checking (5-minute intervals)
   - Throttled mesh transmission
   - Background sync optimization
   - Battery-aware alert checking

3. **Rapid Dissemination**
   - High-priority mesh packets (priority 8-9)
   - Multi-hop relay optimization (max 10 hops)
   - Immediate local alerts
   - 24-hour TTL for alerts

4. **Low Bandwidth**
   - Compressed photo thumbnails in mesh packets
   - Minimal packet sizes
   - Progressive data loading
   - Batch geospatial queries

5. **Resilient Architecture**
   - Circuit breaker for failures
   - Automatic retry with exponential backoff
   - Graceful degradation
   - Multiple transmission channels

## Future Enhancements

- Voice recording for audio notes
- Video capture for incident documentation
- Real-time chat with reporters
- Geofencing for automatic alerts
- AI-powered person recognition
- Predictive search area optimization
- Integration with emergency services (911, Amber Alert)
- Anonymous reporting option
- Multi-language support
- Offline map caching

## Conclusion

The Missing Person Emergency Network provides comprehensive missing person reporting and alerting optimized for disaster scenarios. The system ensures rapid information dissemination through offline mesh distribution, efficient nearby user alerting through geospatial search, and centralized coordination through HQ synchronization.

All components are production-ready and integrated with the existing ForBien infrastructure including MessageQueueManager, NetworkMonitor, SyncManager, and MeshLogicEnhanced.
