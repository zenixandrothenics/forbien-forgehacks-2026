# Emergency HQ Command System Implementation Guide

## Overview

This guide provides step-by-step instructions for implementing the Emergency HQ Command System for ForBien. The system provides a three-tier hierarchical command structure (District, State, National) with real-time monitoring, incident management, and coordination capabilities.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Database Setup](#database-setup)
3. [Service Integration](#service-integration)
4. [Mobile UI Implementation](#mobile-ui-implementation)
5. [Web Dashboard Implementation](#web-dashboard-implementation)
6. [Testing](#testing)
7. [Deployment](#deployment)
8. [Troubleshooting](#troubleshooting)

---

## Prerequisites

### Required Dependencies

```json
{
  "dependencies": {
    "@supabase/supabase-js": "^2.39.0",
    "react-native-maps": "^1.7.1",
    "react-native-safe-area-context": "^4.8.2",
    "@react-navigation/native": "^6.1.9",
    "@react-navigation/stack": "^6.3.20"
  }
}
```

### Supabase Setup

1. Create a new Supabase project at https://supabase.com
2. Enable the PostGIS extension in your database
3. Configure Row Level Security (RLS) policies
4. Set up real-time subscriptions

---

## Database Setup

### Step 1: Execute Schema SQL

1. Navigate to your Supabase project
2. Go to the SQL Editor
3. Open the file `database/hq_command_system_schema.sql`
4. Execute the SQL script

This will create all necessary tables, indexes, functions, triggers, and enable real-time subscriptions.

### Step 2: Verify Table Creation

Run the following query to verify all tables were created:

```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name LIKE 'hq_%'
ORDER BY table_name;
```

Expected output:
- hq_districts
- hq_incident_chat
- hq_incident_timeline
- hq_incidents
- hq_mesh_nodes
- hq_missing_persons
- hq_rescue_requests
- hq_sighting_reports
- hq_sos_alerts
- hq_states
- hq_user_locations

### Step 3: Verify Functions

Run the following query to verify all functions were created:

```sql
SELECT routine_name 
FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_name LIKE 'get_%'
ORDER BY routine_name;
```

Expected output:
- get_incidents_by_clearance
- get_nearby_incidents
- get_mesh_network_stats
- get_sos_alerts_by_clearance
- update_incident_status

### Step 4: Configure RLS Policies

The schema includes RLS policies for security. Verify they are enabled:

```sql
SELECT 
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual
FROM pg_policies 
WHERE tablename LIKE 'hq_%'
ORDER BY tablename, policyname;
```

### Step 5: Enable Real-time

Verify real-time is enabled for all critical tables:

```sql
SELECT * FROM pg_publication_tables 
WHERE pubname = 'supabase_realtime'
ORDER BY tablename;
```

---

## Service Integration

### Step 1: Add HQ Command Service

The service file has been created at `src/services/HQCommandService.js`. Verify it exists and is properly structured.

### Step 2: Initialize Service in AppContext

Add the following to `src/context/AppContext.js`:

```javascript
import hqCommandService from '../services/HQCommandService';

// In the initializeServices function:
await hqCommandService.initialize();
console.log('[AppContext] HQCommandService initialized');

// Add to context value:
hqCommandService,
```

### Step 3: Add Navigation Routes

Add the HQ Command screens to your navigation configuration in `src/navigation/AppNavigator.js`:

```javascript
import HQDashboardScreen from '../screens/hq/HQDashboardScreen';
import HQSOSAlertsScreen from '../screens/hq/HQSOSAlertsScreen';
import HQIncidentsScreen from '../screens/hq/HQIncidentsScreen';
import HQRescueRequestsScreen from '../screens/hq/HQRescueRequestsScreen';
import HQMissingPersonsScreen from '../screens/hq/HQMissingPersonsScreen';
import HQMeshNetworkScreen from '../screens/hq/HQMeshNetworkScreen';
import HQNetworkStatusScreen from '../screens/hq/HQNetworkStatusScreen';

// Add to your stack navigator:
<Stack.Screen name="HQDashboard" component={HQDashboardScreen} options={{ title: 'HQ Command' }} />
<Stack.Screen name="HQSOSAlerts" component={HQSOSAlertsScreen} options={{ title: 'SOS Alerts' }} />
<Stack.Screen name="HQIncidents" component={HQIncidentsScreen} options={{ title: 'Incidents' }} />
<Stack.Screen name="HQRescueRequests" component={HQRescueRequestsScreen} options={{ title: 'Rescue Requests' }} />
<Stack.Screen name="HQMissingPersons" component={HQMissingPersonsScreen} options={{ title: 'Missing Persons' }} />
<Stack.Screen name="HQMeshNetwork" component={HQMeshNetworkScreen} options={{ title: 'Mesh Network' }} />
<Stack.Screen name="HQNetworkStatus" component={HQNetworkStatusScreen} options={{ title: 'Network Status' }} />
```

---

## Mobile UI Implementation

### Step 1: Create Required Components

Create the following components in `src/components/hq/`:

#### QuickStatsCard.js

```javascript
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export default function QuickStatsCard({ title, value, icon, color }) {
  return (
    <View style={[styles.card, { borderLeftColor: color }]}>
      <Text style={styles.title}>{title}</Text>
      <Text style={[styles.value, { color }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#1e293b',
    padding: 16,
    borderRadius: 12,
    borderLeftWidth: 4,
    minWidth: 120,
  },
  title: {
    fontSize: 12,
    color: '#94a3b8',
    marginBottom: 4,
  },
  value: {
    fontSize: 24,
    fontWeight: '700',
    color: '#f8fafc',
  },
});
```

#### RecentActivityItem.js

```javascript
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { formatTimeAgo } from '../../utils/formatters';

export default function RecentActivityItem({ item, onPress }) {
  const color = item.type === 'sos' ? '#ef4444' 
              : item.type === 'incident' ? '#f59e0b'
              : '#3b82f6';

  return (
    <TouchableOpacity style={styles.item} onPress={onPress}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <View style={styles.content}>
        <Text style={styles.title}>{item.type === 'sos' ? 'SOS Alert' : 'Incident'}</Text>
        <Text style={styles.description}>
          {item.type === 'sos' ? `Priority: ${item.priority}` : `${item.incident_type} - ${item.severity}`}
        </Text>
        <Text style={styles.time}>{formatTimeAgo(item.created_at)}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row',
    backgroundColor: '#1e293b',
    padding: 12,
    borderRadius: 8,
    gap: 12,
  },
  dot: {
    width: 4,
    borderRadius: 2,
  },
  content: {
    flex: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    color: '#f8fafc',
    marginBottom: 2,
  },
  description: {
    fontSize: 12,
    color: '#94a3b8',
    marginBottom: 4,
  },
  time: {
    fontSize: 11,
    color: '#64748b',
  },
});
```

#### QuickActionButton.js

```javascript
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';

export default function QuickActionButton({ title, icon, color, onPress }) {
  return (
    <TouchableOpacity style={[styles.button, { backgroundColor: color }]} onPress={onPress}>
      <Text style={styles.icon}>{icon}</Text>
      <Text style={styles.title}>{title}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    gap: 8,
  },
  icon: {
    fontSize: 24,
    color: '#ffffff',
  },
  title: {
    fontSize: 12,
    fontWeight: '600',
    color: '#ffffff',
    textAlign: 'center',
  },
});
```

### Step 2: Create Additional Screens

Create the following screens in `src/screens/hq/`:

#### HQSOSAlertsScreen.js

```javascript
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppContext } from '../../context/AppContext';
import hqCommandService from '../../services/HQCommandService';
import SOSAlertCard from '../../components/hq/SOSAlertCard';

export default function HQSOSAlertsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { hqClearanceLevel } = useAppContext();
  const [sosAlerts, setSOSAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSOSAlerts();
  }, [hqClearanceLevel]);

  const loadSOSAlerts = async () => {
    try {
      const alerts = await hqCommandService.getSOSAlerts(hqClearanceLevel);
      setSOSAlerts(alerts);
    } catch (error) {
      console.error('Error loading SOS alerts:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <Text style={styles.title}>SOS Alerts</Text>
      <FlatList
        data={sosAlerts}
        renderItem={({ item }) => (
          <SOSAlertCard
            alert={item}
            onPress={() => navigation.navigate('HQSOSDetail', { id: item.id })}
          />
        )}
        keyExtractor={(item) => item.id}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#f8fafc',
    padding: 16,
  },
});
```

#### HQIncidentsScreen.js

```javascript
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppContext } from '../../context/AppContext';
import hqCommandService from '../../services/HQCommandService';
import IncidentCard from '../../components/hq/IncidentCard';

export default function HQIncidentsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { hqClearanceLevel } = useAppContext();
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadIncidents();
  }, [hqClearanceLevel]);

  const loadIncidents = async () => {
    try {
      const data = await hqCommandService.getIncidents(hqClearanceLevel);
      setIncidents(data);
    } catch (error) {
      console.error('Error loading incidents:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <Text style={styles.title}>Incidents</Text>
      <FlatList
        data={incidents}
        renderItem={({ item }) => (
          <IncidentCard
            incident={item}
            onPress={() => navigation.navigate('HQIncidentDetail', { id: item.id })}
          />
        )}
        keyExtractor={(item) => item.id}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#f8fafc',
    padding: 16,
  },
});
```

### Step 3: Add Utility Functions

Create `src/utils/formatters.js`:

```javascript
export function formatDistance(meters) {
  if (meters < 1000) {
    return `${Math.round(meters)}m`;
  }
  return `${(meters / 1000).toFixed(1)}km`;
}

export function formatTimeAgo(timestamp) {
  const now = new Date();
  const time = new Date(timestamp);
  const diff = now - time;

  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}
```

---

## Web Dashboard Implementation

### Step 1: Set Up React Project

Create a new React project for the web dashboard:

```bash
npx create-react-app hq-dashboard --template typescript
cd hq-dashboard
npm install @supabase/supabase-js react-router-dom recharts mapbox-gl
```

### Step 2: Configure Supabase Client

Create `src/lib/supabase.ts`:

```typescript
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL || '';
const supabaseKey = process.env.REACT_APP_SUPABASE_ANON_KEY || '';

export const supabase = createClient(supabaseUrl, supabaseKey);
```

### Step 3: Create Dashboard Components

Create the following components in `src/components/dashboard/`:

#### DashboardStats.tsx

```typescript
import React from 'react';
import { Card, CardContent, Typography } from '@mui/material';

interface DashboardStatsProps {
  activeIncidents: number;
  pendingSOS: number;
  onlineUsers: number;
  meshNodes: number;
}

export default function DashboardStats({ activeIncidents, pendingSOS, onlineUsers, meshNodes }: DashboardStatsProps) {
  return (
    <div style={{ display: 'flex', gap: 16, marginBottom: 24 }}>
      <StatCard title="Active Incidents" value={activeIncidents} color="#f59e0b" />
      <StatCard title="Pending SOS" value={pendingSOS} color="#ef4444" />
      <StatCard title="Online Users" value={onlineUsers} color="#22c55e" />
      <StatCard title="Mesh Nodes" value={meshNodes} color="#3b82f6" />
    </div>
  );
}

function StatCard({ title, value, color }: { title: string; value: number; color: string }) {
  return (
    <Card style={{ flex: 1 }}>
      <CardContent>
        <Typography variant="h6" color="textSecondary">
          {title}
        </Typography>
        <Typography variant="h4" style={{ color }}>
          {value}
        </Typography>
      </CardContent>
    </Card>
  );
}
```

#### IncidentTable.tsx

```typescript
import React from 'react';
import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper } from '@mui/material';

interface Incident {
  id: string;
  incident_type: string;
  severity: string;
  status: string;
  latitude: number;
  longitude: number;
  created_at: string;
}

interface IncidentTableProps {
  incidents: Incident[];
}

export default function IncidentTable({ incidents }: IncidentTableProps) {
  return (
    <TableContainer component={Paper}>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell>Type</TableCell>
            <TableCell>Severity</TableCell>
            <TableCell>Status</TableCell>
            <TableCell>Location</TableCell>
            <TableCell>Created</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {incidents.map((incident) => (
            <TableRow key={incident.id}>
              <TableCell>{incident.incident_type}</TableCell>
              <TableCell>{incident.severity}</TableCell>
              <TableCell>{incident.status}</TableCell>
              <TableCell>{incident.latitude}, {incident.longitude}</TableCell>
              <TableCell>{new Date(incident.created_at).toLocaleString()}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
```

### Step 4: Create Dashboard Page

Create `src/pages/Dashboard.tsx`:

```typescript
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import DashboardStats from '../components/dashboard/DashboardStats';
import IncidentTable from '../components/dashboard/IncidentTable';

export default function Dashboard() {
  const [stats, setStats] = useState({ activeIncidents: 0, pendingSOS: 0, onlineUsers: 0, meshNodes: 0 });
  const [incidents, setIncidents] = useState([]);

  useEffect(() => {
    loadDashboardData();
    
    // Set up real-time subscription
    const subscription = supabase
      .channel('hq_dashboard')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'hq_incidents' }, () => {
        loadDashboardData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, []);

  const loadDashboardData = async () => {
    const [incidentsResult, sosResult, meshResult] = await Promise.all([
      supabase.from('hq_incidents').select('id', { count: 'exact', head: true }).eq('status', 'ACTIVE'),
      supabase.from('hq_sos_alerts').select('id', { count: 'exact', head: true }).eq('status', 'PENDING'),
      supabase.from('hq_mesh_nodes').select('id', { count: 'exact', head: true }).eq('status', 'ONLINE'),
    ]);

    setStats({
      activeIncidents: incidentsResult.count || 0,
      pendingSOS: sosResult.count || 0,
      onlineUsers: 0,
      meshNodes: meshResult.count || 0,
    });

    const { data } = await supabase.from('hq_incidents').select('*').limit(10);
    setIncidents(data || []);
  };

  return (
    <div style={{ padding: 24 }}>
      <h1>Emergency HQ Command Dashboard</h1>
      <DashboardStats {...stats} />
      <h2>Recent Incidents</h2>
      <IncidentTable incidents={incidents} />
    </div>
  );
}
```

---

## Testing

### Unit Testing

Test the HQ Command Service:

```javascript
// tests/services/HQCommandService.test.js
import hqCommandService from '../../src/services/HQCommandService';

describe('HQCommandService', () => {
  beforeAll(async () => {
    await hqCommandService.initialize();
  });

  test('should get dashboard stats', async () => {
    const stats = await hqCommandService.getDashboardStats('DISTRICT');
    expect(stats).toHaveProperty('activeIncidents');
    expect(stats).toHaveProperty('pendingSOS');
  });

  test('should get SOS alerts', async () => {
    const alerts = await hqCommandService.getSOSAlerts('DISTRICT');
    expect(Array.isArray(alerts)).toBe(true);
  });

  test('should get incidents', async () => {
    const incidents = await hqCommandService.getIncidents('DISTRICT');
    expect(Array.isArray(incidents)).toBe(true);
  });
});
```

### Integration Testing

Test the database schema:

```sql
-- Test: Insert and retrieve SOS alert
INSERT INTO hq_sos_alerts (user_id, latitude, longitude, priority, clearance_level)
VALUES ('test-user-id', 37.7749, -122.4194, 'HIGH', 'DISTRICT');

SELECT * FROM hq_sos_alerts WHERE user_id = 'test-user-id';

-- Test: Insert and retrieve incident
INSERT INTO hq_incidents (incident_type, severity, status, latitude, longitude, clearance_level)
VALUES ('FIRE', 'HIGH', 'ACTIVE', 37.7749, -122.4194, 'DISTRICT');

SELECT * FROM hq_incidents WHERE incident_type = 'FIRE';

-- Test: Get incidents by clearance function
SELECT * FROM get_incidents_by_clearance('DISTRICT');
```

### Real-time Testing

Test real-time subscriptions:

```javascript
// Subscribe to SOS alerts
const subscription = supabase
  .channel('test_sos')
  .on('postgres_changes', {
    event: 'INSERT',
    schema: 'public',
    table: 'hq_sos_alerts',
  }, (payload) => {
    console.log('New SOS alert:', payload);
  })
  .subscribe();

// Insert test SOS alert
await supabase.from('hq_sos_alerts').insert({
  user_id: 'test-user-id',
  latitude: 37.7749,
  longitude: -122.4194,
  priority: 'HIGH',
  clearance_level: 'DISTRICT',
});

// Cleanup
await supabase.removeChannel(subscription);
```

---

## Deployment

### Mobile App Deployment

1. **Build for iOS**:
   ```bash
   cd ios
   pod install
   cd ..
   npx react-native run-ios
   ```

2. **Build for Android**:
   ```bash
   npx react-native run-android
   ```

3. **Release Builds**:
   ```bash
   # iOS
   npx react-native build-ios --mode Release

   # Android
   cd android
   ./gradlew assembleRelease
   ```

### Web Dashboard Deployment

1. **Build for Production**:
   ```bash
   npm run build
   ```

2. **Deploy to Netlify/Vercel**:
   ```bash
   npm install -g netlify-cli
   netlify deploy --prod
   ```

3. **Environment Variables**:
   ```
   REACT_APP_SUPABASE_URL=your-supabase-url
   REACT_APP_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```

---

## Troubleshooting

### Database Issues

**Problem**: Tables not created
- **Solution**: Verify PostGIS extension is enabled: `CREATE EXTENSION IF NOT EXISTS postgis;`

**Problem**: RLS policies blocking access
- **Solution**: Check RLS policies: `SELECT * FROM pg_policies WHERE tablename LIKE 'hq_%';`

**Problem**: Real-time subscriptions not working
- **Solution**: Verify real-time is enabled: `SELECT * FROM pg_publication_tables WHERE pubname = 'supabase_realtime';`

### Service Issues

**Problem**: Service initialization fails
- **Solution**: Check Supabase credentials in `src/lib/supabase.js`

**Problem**: Real-time updates not received
- **Solution**: Verify subscription is properly set up and not removed

### UI Issues

**Problem**: Map not rendering
- **Solution**: Verify MapView API key is configured

**Problem**: Components not found
- **Solution**: Verify all component files are created in the correct directories

### Performance Issues

**Problem**: Slow dashboard loading
- **Solution**: Implement pagination and lazy loading for large datasets

**Problem**: High memory usage
- **Solution**: Implement virtual scrolling for lists and limit map markers

---

## Security Considerations

1. **Clearance Level Validation**: Always validate clearance level on both client and server
2. **RLS Policies**: Ensure RLS policies are properly configured for all tables
3. **API Key Security**: Never expose service role keys in client-side code
4. **Data Encryption**: Use TLS for all communications
5. **Authentication**: Implement proper authentication with Supabase Auth

---

## Monitoring and Maintenance

### Key Metrics to Monitor

- Response times (SOS to response)
- Incident resolution times
- Network latency and throughput
- User engagement
- System performance

### Regular Maintenance Tasks

- Clean up old location data (partitioned tables)
- Archive resolved incidents
- Update clearance levels as needed
- Monitor database performance
- Review and optimize queries

---

## Summary

The Emergency HQ Command System provides a comprehensive disaster-response command and control platform with:

- **Three-tier hierarchy** for scalable operations
- **Real-time monitoring** of SOS alerts, incidents, and rescue operations
- **Geospatial visualization** with interactive maps
- **Clearance-based access control** for secure data access
- **BLE mesh integration** for offline-first operations
- **Mobile and dashboard UIs** for field and HQ personnel
- **Supabase-powered backend** with real-time capabilities

Follow this guide to implement the system and ensure proper testing before deployment.
