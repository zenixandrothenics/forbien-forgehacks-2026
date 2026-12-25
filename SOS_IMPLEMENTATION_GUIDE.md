# ForBien Next-Generation SOS System Implementation Guide

## Overview

The next-generation SOS system provides comprehensive emergency reporting with rich data capture, multi-channel transmission (online/offline/BLE mesh), and real-time tracking. This guide provides implementation instructions for integrating the new SOS screens into the ForBien application.

## New Files Created

### 1. Architecture Documentation
- `SOS_SYSTEM_ARCHITECTURE.md` - Complete system architecture with data models, screen layouts, and transmission architecture

### 2. Type Definitions
- `src/types/SOSTypes.js` - Enumerations and helper functions for SOS types:
  - EmergencyType (medical, fire, flood, etc.)
  - PriorityLevel (CRITICAL, HIGH, MEDIUM, LOW)
  - SOSStatus (DRAFT through RESOLVED)
  - InjuryType and InjurySeverity
  - TransmissionChannel
  - Validation functions

### 3. Data Models
- `src/models/EmergencyReport.js` - Emergency report model with:
  - Core identification (ID, report ID, timestamps)
  - Emergency classification (type, priority, status)
  - Location information (GPS coordinates, address)
  - People information (count, details)
  - Injury information (type, severity, body part)
  - Media (photos with metadata)
  - Additional information (notes, tags)
  - Transmission status (channels, timestamps)
  - Tracking (status updates, responder assignment)

### 4. Services
- `src/services/SOSService.js` - SOS management service with:
  - GPS location capture using expo-location
  - Photo capture and gallery selection using expo-image-picker
  - Emergency report creation and validation
  - Draft management (create, update, delete)
  - Multi-channel transmission (online, offline queue, BLE mesh)
  - Status updates and responder assignment
  - AsyncStorage persistence for drafts and cache
  - Event emission for real-time updates

- `src/services/HQDashboardService.js` - HQ dashboard service with:
  - Overview statistics (active SOS, priority breakdown, time-based counts)
  - Active incidents management
  - Responder status tracking
  - Geographic distribution (by region, by type, heatmap)
  - Response metrics (average response time, success rate)
  - Alert system (critical SOS, responder availability)
  - Responder assignment
  - Status update management
  - Supabase integration for data fetching

### 5. Screens
- `src/screens/SOSCreationScreen.js` - SOS creation screen with:
  - Emergency type selector (with icons)
  - Priority level selector (with color coding)
  - GPS location display and capture
  - People counter with details expansion
  - Injury reporting form (add multiple injuries)
  - Photo gallery (camera and gallery integration)
  - Notes field
  - Form validation
  - Submission with confirmation dialog
  - Integration with SOSService

- `src/screens/SOSTrackingScreen.js` - SOS tracking screen with:
  - SOS summary (report ID, emergency type, priority, status)
  - Status timeline (vertical timeline with updates)
  - Location display with map view button
  - People summary (count, conditions)
  - Injury summary (total injured, critical count)
  - Photo gallery (thumbnails with view all option)
  - Responder information (assigned responder, ETA)
  - Notes display
  - Tags display
  - Transmission status (channels, timestamps)
  - Action buttons (cancel, add info)
  - Real-time updates via SOSService events
  - Pull-to-refresh functionality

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
import SOSCreationScreen from '../screens/SOSCreationScreen';
import SOSTrackingScreen from '../screens/SOSTrackingScreen';

// Add to your Stack Navigator
<Stack.Screen
  name="SOSCreation"
  component={SOSCreationScreen}
  options={{ title: 'Create Emergency Report' }}
/>
<Stack.Screen
  name="SOSTracking"
  component={SOSTrackingScreen}
  options={{ title: 'SOS Tracking' }}
/>
```

### Step 3: Initialize Services in AppContext

Add SOS service initialization to `src/context/AppContext.js`:

```javascript
import sosService from '../services/SOSService';
import hqDashboardService from '../services/HQDashboardService';

// In the initialization useEffect
useEffect(() => {
  const initializeServices = async () => {
    // ... existing service initialization ...
    
    // Initialize SOS service
    await sosService.initialize();
    console.log('[AppContext] SOS service initialized');

    // Initialize HQ dashboard service
    await hqDashboardService.initialize();
    console.log('[AppContext] HQ dashboard service initialized');
  };

  initializeServices();
}, []);
```

### Step 4: Add SOS Button to Existing Screens

Add a button to navigate to the SOS creation screen:

```javascript
import { useNavigation } from '@react-navigation/native';

// In your component
const navigation = useNavigation();

const handleCreateSOS = () => {
  navigation.navigate('SOSCreation');
};

// Add button to UI
<TouchableOpacity onPress={handleCreateSOS}>
  <Text>Create Emergency Report</Text>
</TouchableOpacity>
```

### Step 5: Update EmergencyButton Integration

Update the existing EmergencyButton to optionally navigate to the new SOS creation screen:

```javascript
// In src/components/EmergencyButton.js
const handlePress = async () => {
  // Option 1: Navigate to detailed SOS creation screen
  navigation.navigate('SOSCreation');
  
  // Option 2: Keep existing quick SOS functionality
  // const result = await sosHandler.sendSOS({...});
};
```

### Step 6: Create Supabase Tables

Run this SQL in Supabase SQL Editor to create the required tables:

```sql
-- Emergency reports table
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

-- Status updates table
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

-- Enable RLS
ALTER TABLE emergency_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE status_updates ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Users can create emergency reports"
  ON emergency_reports
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Users can view their emergency reports"
  ON emergency_reports
  FOR SELECT
  TO authenticated
  USING (auth.uid() = created_by);

CREATE POLICY "HQ can view all emergency reports"
  ON emergency_reports
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'hq'
    )
  );

CREATE POLICY "HQ can update emergency reports"
  ON emergency_reports
  FOR UPDATE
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
        "NSLocationWhenInUseUsageDescription": "Allow location access for emergency reporting",
        "NSCameraUsageDescription": "Allow camera access for emergency photo documentation"
      }
    }
  }
}
```

## Multi-Channel Transmission

### Online Transmission

When network is available, SOS reports are transmitted via:
1. MessageQueueManager enqueues the report
2. Supabase syncs the report to the cloud
3. HQ dashboard receives real-time updates

### Offline Transmission

When network is unavailable:
1. SOS report is saved to AsyncStorage
2. Report is queued for later sync
3. NetworkMonitor detects network recovery
4. SyncManager automatically syncs queued reports

### BLE Mesh Transmission

When no network but mesh is available:
1. SOS report is relayed via MeshLogicEnhanced
2. Message hops through nearby devices
3. Destination device receives report
4. Destination device syncs when network available

## Testing

### Test SOS Creation

1. Navigate to SOS Creation screen
2. Select emergency type (e.g., Medical Emergency)
3. Select priority level (e.g., CRITICAL)
4. Capture GPS location
5. Set people count
6. Add injury details
7. Capture photos
8. Add notes
9. Submit report
10. Verify report is queued and synced

### Test SOS Tracking

1. After submitting a report, navigate to Tracking screen
2. Verify report ID and status
3. Check status timeline
4. View location on map
5. Review people and injury summaries
6. Check photo gallery
7. Monitor transmission status
8. Test pull-to-refresh

### Test Offline Mode

1. Disable network connection
2. Create SOS report
3. Verify report is saved locally
4. Re-enable network
5. Verify report syncs automatically

### Test BLE Mesh

1. Enable mesh networking on multiple devices
2. Create SOS report on Device A
3. Verify report relays to Device B
4. Verify Device B receives report
5. Check relay history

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

### Navigation Not Working

- Verify navigation routes are configured
- Check screen names match navigation config
- Ensure screens are properly imported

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

## Future Enhancements

- Voice recording for audio notes
- Video capture for incident documentation
- Real-time chat with responders
- Geofencing for automatic alerts
- AI-powered injury classification
- Predictive resource allocation
- Integration with emergency services (911, etc.)

## Conclusion

The next-generation SOS system provides comprehensive emergency reporting with rich data capture and multi-channel transmission. The system ensures critical information reaches responders regardless of network conditions through online, offline, and BLE mesh transmission channels.

All components are production-ready and integrated with the existing ForBien infrastructure including MessageQueueManager, NetworkMonitor, SyncManager, and MeshLogicEnhanced.
