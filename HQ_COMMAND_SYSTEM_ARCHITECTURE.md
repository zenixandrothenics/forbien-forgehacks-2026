# Emergency HQ Command System Architecture

## Overview

The Emergency HQ Command System is a professional disaster-response command and control platform designed for ForBien. It provides a three-tier hierarchical structure (District, State, National) with real-time monitoring, incident management, and coordination capabilities.

## Table of Contents

1. [System Architecture](#system-architecture)
2. [Three-Tier Hierarchy](#three-tier-hierarchy)
3. [Core Features](#core-features)
4. [Database Schema](#database-schema)
5. [Mobile UI Design](#mobile-ui-design)
6. [Dashboard UI Design](#dashboard-ui-design)
7. [Supabase Integration](#supabase-integration)
8. [API Design](#api-design)
9. [Security & Access Control](#security--access-control)
10. [Real-time Communication](#real-time-communication)

---

## System Architecture

### Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                     National HQ (Tier 3)                        │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌───────────┐│
│  │ National    │ │ State       │ │ District    │ │ Real-time ││
│  │ Dashboard   │ │ Aggregation │ │ Aggregation │ │ Monitoring││
│  └─────────────┘ └─────────────┘ └─────────────┘ └───────────┘│
└─────────────────────────────────────────────────────────────────┘
                              │
                              │ Supabase Real-time
                              │
┌─────────────────────────────────────────────────────────────────┐
│                      State HQ (Tier 2)                          │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌───────────┐│
│  │ State       │ │ District    │ │ Incident    │ │ Resource  ││
│  │ Dashboard   │ │ Aggregation │ │ Management  │ │ Tracking  ││
│  └─────────────┘ └─────────────┘ └─────────────┘ └───────────┘│
└─────────────────────────────────────────────────────────────────┘
                              │
                              │ Supabase Real-time
                              │
┌─────────────────────────────────────────────────────────────────┐
│                    District HQ (Tier 1)                          │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌───────────┐│
│  │ District    │ │ Field Unit  │ │ SOS         │ │ Mesh      ││
│  │ Dashboard   │ │ Tracking    │ │ Monitoring  │ │ Health    ││
│  └─────────────┘ └─────────────┘ └─────────────┘ └───────────┘│
└─────────────────────────────────────────────────────────────────┘
                              │
                              │ BLE Mesh / Supabase
                              │
┌─────────────────────────────────────────────────────────────────┐
│                    Field Units (Mobile)                          │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌───────────┐│
│  │ SOS         │ │ Missing     │ │ Location    │ │ Status    ││
│  │ Reporting   │ │ Person      │ │ Tracking    │ │ Updates   ││
│  └─────────────┘ └─────────────┘ └─────────────┘ └───────────┘│
└─────────────────────────────────────────────────────────────────┘
```

### Technology Stack

- **Frontend (Mobile)**: React Native
- **Frontend (Dashboard)**: React + TypeScript
- **Backend**: Supabase (PostgreSQL, Real-time, Auth, Storage)
- **Real-time Communication**: Supabase Real-time + BLE Mesh
- **Maps**: Mapbox / Google Maps
- **Charts**: Recharts / Chart.js
- **State Management**: React Context / Redux

---

## Three-Tier Hierarchy

### Tier 1: District HQ

**Scope**: Local disaster response coordination
- **Geographic Coverage**: Single district or county
- **Personnel**: 10-50 responders
- **Incidents**: 50-200 active incidents
- **Responsibilities**:
  - Direct field unit coordination
  - Local resource allocation
  - SOS monitoring and response
  - Mesh network health monitoring
  - Local missing person tracking

**Access Level**: `DISTRICT`

### Tier 2: State HQ

**Scope**: State-wide disaster response coordination
- **Geographic Coverage**: Entire state
- **Personnel**: 50-200 responders
- **Incidents**: 200-1000 active incidents
- **Responsibilities**:
  - District HQ aggregation
  - State-wide resource allocation
  - Cross-district incident coordination
  - State-level emergency declarations
  - Strategic planning and logistics

**Access Level**: `STATE`

### Tier 3: National HQ

**Scope**: National disaster response coordination
- **Geographic Coverage**: Entire country
- **Personnel**: 200-1000 responders
- **Incidents**: 1000+ active incidents
- **Responsibilities**:
  - State HQ aggregation
  - National resource allocation
  - Federal emergency coordination
  - International disaster response
  - Strategic policy and funding

**Access Level**: `NATIONAL`

### Data Flow Between Tiers

```
District HQ → State HQ → National HQ
    ↓            ↓            ↓
  Local      State-wide   National
  Data       Aggregation  Aggregation
    ↓            ↓            ↓
  Filtered   Aggregated   Executive
  View       View         View
```

---

## Core Features

### 1. SOS Monitoring

**Real-time SOS Alert Dashboard**

- **Live SOS Feed**: Real-time stream of SOS alerts from field units
- **Priority Levels**: Critical, High, Medium, Low
- **Geospatial View**: Map-based SOS location visualization
- **Response Status**: Pending, Acknowledged, Dispatched, Resolved
- **Response Time Tracking**: Time from SOS to response
- **Auto-Escalation**: Automatic escalation based on response time
- **Multi-channel Alerts**: Push notifications, SMS, email

**Data Points**:
- SOS ID
- User ID
- Location (lat, lng, accuracy)
- Timestamp
- Priority level
- Status
- Response team
- Response time
- Resolution time

### 2. Active Incidents

**Incident Management Dashboard**

- **Incident List**: Filterable list of all active incidents
- **Incident Types**: Fire, Flood, Earthquake, Medical, Rescue, Other
- **Severity Levels**: Critical, High, Medium, Low
- **Status Tracking**: Active, Contained, Resolved, Closed
- **Resource Assignment**: Teams, equipment, vehicles
- **Timeline**: Incident lifecycle tracking
- **Incident Chat**: Real-time communication channel

**Data Points**:
- Incident ID
- Incident type
- Severity level
- Location
- Description
- Status
- Assigned teams
- Resources
- Timeline events
- Chat messages

### 3. Rescue Requests

**Rescue Operation Management**

- **Rescue Queue**: Prioritized list of rescue requests
- **Request Types**: Medical evacuation, Structural rescue, Water rescue, Other
- **Urgency Levels**: Immediate, Urgent, Non-urgent
- **Resource Matching**: Match requests to available resources
- **Progress Tracking**: Request → Dispatch → En Route → On Scene → Complete
- **Victim Tracking**: Number of victims, conditions, status

**Data Points**:
- Request ID
- Request type
- Urgency level
- Location
- Number of victims
- Victim conditions
- Assigned resources
- Status
- Progress updates

### 4. Missing Persons

**Missing Person Tracking System**

- **Missing Person Registry**: Database of all missing persons
- **Search Operations**: Active search operations tracking
- **Sighting Reports**: Real-time sighting reports from field units
- **Search Radius**: Geospatial search radius visualization
- **Last Known Location**: Last known location tracking
- **Photo Gallery**: Missing person photos
- **Status Tracking**: Missing, Sighting Reported, Found, Deceased

**Data Points**:
- Person ID
- Name
- Age
- Physical description
- Photo
- Last known location
- Last seen time
- Status
- Sighting reports
- Search operations

### 5. Mesh Health

**BLE Mesh Network Monitoring**

- **Network Topology**: Visual representation of mesh network
- **Node Status**: Online, Offline, Degraded
- **Signal Strength**: Signal quality visualization
- **Relay Statistics**: Message relay success rates
- **Latency Monitoring**: Network latency tracking
- **Throughput**: Data throughput monitoring
- **Alerts**: Network degradation alerts

**Data Points**:
- Node ID
- Node status
- Signal strength
- Connected peers
- Relay success rate
- Latency
- Throughput
- Battery level
- Last seen

### 6. Network Status

**Connectivity Monitoring**

- **Internet Status**: Online, Offline, Degraded
- **Supabase Status**: Connected, Disconnected, Error
- **Cellular Status**: Signal strength, carrier
- **WiFi Status**: Connected, Disconnected, Signal strength
- **Data Usage**: Data consumption tracking
- **Sync Status**: Sync progress, pending items

**Data Points**:
- Network type (WiFi, Cellular, None)
- Signal strength
- Connection status
- Data usage
- Sync status
- Last sync time
- Pending sync items

### 7. User Locations

**Real-time User Tracking**

- **Live Map**: Real-time user location visualization
- **User Status**: Active, Inactive, Emergency
- **Location History**: Historical location tracking
- **Geofencing**: Alert when users enter/leave zones
- **Battery Status**: User device battery levels
- **Group Tracking**: Track teams as groups

**Data Points**:
- User ID
- Location (lat, lng, accuracy)
- Timestamp
- Status
- Battery level
- Team ID
- Geofence status

---

## Database Schema

### Supabase Tables

#### 1. `hq_incidents`

```sql
CREATE TABLE hq_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_type VARCHAR(50) NOT NULL,
  severity VARCHAR(20) NOT NULL CHECK (severity IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CONTAINED', 'RESOLVED', 'CLOSED')),
  
  -- Location
  latitude DECIMAL(10, 8) NOT NULL,
  longitude DECIMAL(11, 8) NOT NULL,
  location_accuracy DECIMAL(10, 2),
  address TEXT,
  
  -- Details
  description TEXT,
  reported_by UUID REFERENCES auth.users(id),
  reported_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Assignment
  assigned_teams UUID[],
  assigned_resources JSONB,
  
  -- Response
  response_team UUID,
  response_time TIMESTAMP WITH TIME ZONE,
  resolved_at TIMESTAMP WITH TIME ZONE,
  
  -- Clearance
  clearance_level VARCHAR(20) NOT NULL DEFAULT 'DISTRICT' CHECK (clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL')),
  district_id UUID,
  state_id UUID,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_hq_incidents_status ON hq_incidents(status);
CREATE INDEX idx_hq_incidents_severity ON hq_incidents(severity);
CREATE INDEX idx_hq_incidents_clearance ON hq_incidents(clearance_level);
CREATE INDEX idx_hq_incidents_location ON hq_incidents(latitude, longitude);
CREATE INDEX idx_hq_incidents_created_at ON hq_incidents(created_at DESC);

-- Enable Row Level Security
ALTER TABLE hq_incidents ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "District can view district incidents" ON hq_incidents
  FOR SELECT USING (clearance_level = 'DISTRICT');
  
CREATE POLICY "State can view state incidents" ON hq_incidents
  FOR SELECT USING (clearance_level IN ('DISTRICT', 'STATE'));
  
CREATE POLICY "National can view all incidents" ON hq_incidents
  FOR SELECT USING (clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL'));
```

#### 2. `hq_sos_alerts`

```sql
CREATE TABLE hq_sos_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  
  -- Location
  latitude DECIMAL(10, 8) NOT NULL,
  longitude DECIMAL(11, 8) NOT NULL,
  location_accuracy DECIMAL(10, 2),
  altitude DECIMAL(10, 2),
  
  -- SOS Details
  priority VARCHAR(20) NOT NULL DEFAULT 'HIGH' CHECK (priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  message TEXT,
  photos TEXT[],
  
  -- Response
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACKNOWLEDGED', 'DISPATCHED', 'RESOLVED')),
  response_team UUID,
  response_time TIMESTAMP WITH TIME ZONE,
  resolved_at TIMESTAMP WITH TIME ZONE,
  resolution_notes TEXT,
  
  -- Clearance
  clearance_level VARCHAR(20) NOT NULL DEFAULT 'DISTRICT' CHECK (clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL')),
  district_id UUID,
  state_id UUID,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_hq_sos_alerts_status ON hq_sos_alerts(status);
CREATE INDEX idx_hq_sos_alerts_priority ON hq_sos_alerts(priority);
CREATE INDEX idx_hq_sos_alerts_user_id ON hq_sos_alerts(user_id);
CREATE INDEX idx_hq_sos_alerts_location ON hq_sos_alerts(latitude, longitude);
CREATE INDEX idx_hq_sos_alerts_created_at ON hq_sos_alerts(created_at DESC);

-- Enable Row Level Security
ALTER TABLE hq_sos_alerts ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "District can view district SOS alerts" ON hq_sos_alerts
  FOR SELECT USING (clearance_level = 'DISTRICT');
  
CREATE POLICY "State can view state SOS alerts" ON hq_sos_alerts
  FOR SELECT USING (clearance_level IN ('DISTRICT', 'STATE'));
  
CREATE POLICY "National can view all SOS alerts" ON hq_sos_alerts
  FOR SELECT USING (clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL'));
```

#### 3. `hq_rescue_requests`

```sql
CREATE TABLE hq_rescue_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID REFERENCES hq_incidents(id),
  
  -- Request Details
  request_type VARCHAR(50) NOT NULL,
  urgency VARCHAR(20) NOT NULL DEFAULT 'URGENT' CHECK (urgency IN ('IMMEDIATE', 'URGENT', 'NON_URGENT')),
  
  -- Location
  latitude DECIMAL(10, 8) NOT NULL,
  longitude DECIMAL(11, 8) NOT NULL,
  location_accuracy DECIMAL(10, 2),
  address TEXT,
  
  -- Victim Information
  number_of_victims INTEGER NOT NULL DEFAULT 1,
  victim_conditions JSONB,
  victim_details TEXT,
  
  -- Assignment
  assigned_resources JSONB,
  assigned_teams UUID[],
  
  -- Progress
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DISPATCHED', 'EN_ROUTE', 'ON_SCENE', 'COMPLETE')),
  dispatch_time TIMESTAMP WITH TIME ZONE,
  arrival_time TIMESTAMP WITH TIME ZONE,
  complete_time TIMESTAMP WITH TIME ZONE,
  
  -- Clearance
  clearance_level VARCHAR(20) NOT NULL DEFAULT 'DISTRICT' CHECK (clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL')),
  district_id UUID,
  state_id UUID,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_hq_rescue_requests_status ON hq_rescue_requests(status);
CREATE INDEX idx_hq_rescue_requests_urgency ON hq_rescue_requests(urgency);
CREATE INDEX idx_hq_rescue_requests_incident_id ON hq_rescue_requests(incident_id);
CREATE INDEX idx_hq_rescue_requests_location ON hq_rescue_requests(latitude, longitude);
CREATE INDEX idx_hq_rescue_requests_created_at ON hq_rescue_requests(created_at DESC);
```

#### 4. `hq_missing_persons`

```sql
CREATE TABLE hq_missing_persons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reported_by UUID NOT NULL REFERENCES auth.users(id),
  
  -- Person Details
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  date_of_birth DATE,
  age INTEGER,
  gender VARCHAR(20),
  height DECIMAL(5, 2),
  weight DECIMAL(5, 2),
  physical_description TEXT,
  clothing_description TEXT,
  medical_conditions TEXT,
  
  -- Photo
  photo_url TEXT,
  
  -- Last Known Location
  last_known_latitude DECIMAL(10, 8),
  last_known_longitude DECIMAL(11, 8),
  last_known_location_accuracy DECIMAL(10, 2),
  last_known_address TEXT,
  last_seen_time TIMESTAMP WITH TIME ZONE,
  
  -- Status
  status VARCHAR(20) NOT NULL DEFAULT 'MISSING' CHECK (status IN ('MISSING', 'SIGHTING_REPORTED', 'FOUND', 'DECEASED')),
  found_at TIMESTAMP WITH TIME ZONE,
  found_location TEXT,
  
  -- Clearance
  clearance_level VARCHAR(20) NOT NULL DEFAULT 'DISTRICT' CHECK (clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL')),
  district_id UUID,
  state_id UUID,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_hq_missing_persons_status ON hq_missing_persons(status);
CREATE INDEX idx_hq_missing_persons_reported_by ON hq_missing_persons(reported_by);
CREATE INDEX idx_hq_missing_persons_location ON hq_missing_persons(last_known_latitude, last_known_longitude);
CREATE INDEX idx_hq_missing_persons_created_at ON hq_missing_persons(created_at DESC);
```

#### 5. `hq_sighting_reports`

```sql
CREATE TABLE hq_sighting_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  missing_person_id UUID NOT NULL REFERENCES hq_missing_persons(id),
  reported_by UUID NOT NULL REFERENCES auth.users(id),
  
  -- Sighting Details
  sighting_latitude DECIMAL(10, 8) NOT NULL,
  sighting_longitude DECIMAL(11, 8) NOT NULL,
  sighting_accuracy DECIMAL(10, 2),
  sighting_address TEXT,
  sighting_time TIMESTAMP WITH TIME ZONE NOT NULL,
  
  -- Description
  description TEXT,
  confidence_level VARCHAR(20) CHECK (confidence_level IN ('HIGH', 'MEDIUM', 'LOW')),
  
  -- Photo
  photo_url TEXT,
  
  -- Status
  verified BOOLEAN DEFAULT FALSE,
  verified_by UUID REFERENCES auth.users(id),
  verified_at TIMESTAMP WITH TIME ZONE,
  
  -- Clearance
  clearance_level VARCHAR(20) NOT NULL DEFAULT 'DISTRICT' CHECK (clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL')),
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_hq_sighting_reports_missing_person_id ON hq_sighting_reports(missing_person_id);
CREATE INDEX idx_hq_sighting_reports_reported_by ON hq_sighting_reports(reported_by);
CREATE INDEX idx_hq_sighting_reports_location ON hq_sighting_reports(sighting_latitude, sighting_longitude);
CREATE INDEX idx_hq_sighting_reports_created_at ON hq_sighting_reports(created_at DESC);
```

#### 6. `hq_mesh_nodes`

```sql
CREATE TABLE hq_mesh_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  node_id VARCHAR(100) UNIQUE NOT NULL,
  user_id UUID REFERENCES auth.users(id),
  
  -- Node Status
  status VARCHAR(20) NOT NULL DEFAULT 'ONLINE' CHECK (status IN ('ONLINE', 'OFFLINE', 'DEGRADED')),
  signal_strength INTEGER CHECK (signal_strength BETWEEN 0 AND 100),
  
  -- Network
  connected_peers INTEGER DEFAULT 0,
  relay_success_rate DECIMAL(5, 2),
  latency_ms INTEGER,
  throughput_kbps INTEGER,
  
  -- Location
  last_latitude DECIMAL(10, 8),
  last_longitude DECIMAL(11, 8),
  last_location_accuracy DECIMAL(10, 2),
  last_seen TIMESTAMP WITH TIME ZONE,
  
  -- Battery
  battery_level INTEGER CHECK (battery_level BETWEEN 0 AND 100),
  battery_mode VARCHAR(20),
  
  -- Clearance
  clearance_level VARCHAR(20) NOT NULL DEFAULT 'DISTRICT' CHECK (clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL')),
  district_id UUID,
  state_id UUID,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_hq_mesh_nodes_status ON hq_mesh_nodes(status);
CREATE INDEX idx_hq_mesh_nodes_node_id ON hq_mesh_nodes(node_id);
CREATE INDEX idx_hq_mesh_nodes_location ON hq_mesh_nodes(last_latitude, last_longitude);
CREATE INDEX idx_hq_mesh_nodes_last_seen ON hq_mesh_nodes(last_seen DESC);
```

#### 7. `hq_user_locations`

```sql
CREATE TABLE hq_user_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  
  -- Location
  latitude DECIMAL(10, 8) NOT NULL,
  longitude DECIMAL(11, 8) NOT NULL,
  accuracy DECIMAL(10, 2),
  altitude DECIMAL(10, 2),
  
  -- Status
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE', 'EMERGENCY')),
  battery_level INTEGER CHECK (battery_level BETWEEN 0 AND 100),
  
  -- Team
  team_id UUID,
  
  -- Geofence
  geofence_status VARCHAR(20),
  
  -- Metadata
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Unique constraint for latest location per user
  UNIQUE (user_id, timestamp)
);

-- Indexes
CREATE INDEX idx_hq_user_locations_user_id ON hq_user_locations(user_id);
CREATE INDEX idx_hq_user_locations_location ON hq_user_locations(latitude, longitude);
CREATE INDEX idx_hq_user_locations_timestamp ON hq_user_locations(timestamp DESC);
CREATE INDEX idx_hq_user_locations_status ON hq_user_locations(status);

-- Partition by timestamp for efficient historical queries
CREATE TABLE hq_user_locations_history (
  LIKE hq_user_locations INCLUDING ALL
) PARTITION BY RANGE (timestamp);
```

#### 8. `hq_incident_timeline`

```sql
CREATE TABLE hq_incident_timeline (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES hq_incidents(id),
  
  -- Event
  event_type VARCHAR(50) NOT NULL,
  event_description TEXT,
  event_data JSONB,
  
  -- User
  created_by UUID REFERENCES auth.users(id),
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_hq_incident_timeline_incident_id ON hq_incident_timeline(incident_id);
CREATE INDEX idx_hq_incident_timeline_created_at ON hq_incident_timeline(created_at DESC);
```

#### 9. `hq_incident_chat`

```sql
CREATE TABLE hq_incident_chat (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES hq_incidents(id),
  
  -- Message
  message TEXT NOT NULL,
  message_type VARCHAR(20) DEFAULT 'TEXT' CHECK (message_type IN ('TEXT', 'IMAGE', 'FILE', 'SYSTEM')),
  attachment_url TEXT,
  
  -- User
  sent_by UUID NOT NULL REFERENCES auth.users(id),
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_hq_incident_chat_incident_id ON hq_incident_chat(incident_id);
CREATE INDEX idx_hq_incident_chat_created_at ON hq_incident_chat(created_at DESC);
```

#### 10. `hq_districts`

```sql
CREATE TABLE hq_districts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  state_id UUID NOT NULL,
  
  -- Boundary
  boundary GEOGRAPHY(POLYGON, 4326),
  center_latitude DECIMAL(10, 8),
  center_longitude DECIMAL(11, 8),
  
  -- Contact
  contact_phone VARCHAR(20),
  contact_email TEXT,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_hq_districts_state_id ON hq_districts(state_id);
CREATE INDEX idx_hq_districts_boundary ON hq_districts USING GIST (boundary);
```

#### 11. `hq_states`

```sql
CREATE TABLE hq_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  code VARCHAR(10) UNIQUE NOT NULL,
  
  -- Boundary
  boundary GEOGRAPHY(POLYGON, 4326),
  center_latitude DECIMAL(10, 8),
  center_longitude DECIMAL(11, 8),
  
  -- Contact
  contact_phone VARCHAR(20),
  contact_email TEXT,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_hq_states_boundary ON hq_states USING GGIS (boundary);
```

---

## Mobile UI Design

### Screen Structure

```
Mobile App Navigation:
├── Dashboard (Home)
├── SOS Alerts
├── Incidents
├── Rescue Requests
├── Missing Persons
├── Mesh Network
├── Network Status
└── Settings
```

### 1. Dashboard Screen

**Layout**:
- Header: User info, battery level, network status
- Quick Stats: Active incidents, pending SOS, online users
- Map View: User locations, incidents, SOS alerts
- Recent Activity: Timeline of recent events
- Quick Actions: Report SOS, Report Incident, Report Missing Person

**Components**:
- `DashboardHeader`: User profile, battery, network
- `QuickStatsCard`: Stat cards with icons
- `LiveMap`: Interactive map with markers
- `RecentActivityList`: Timeline of events
- `QuickActionButtons`: Action buttons

### 2. SOS Alerts Screen

**Layout**:
- Header: SOS Alerts title, filter button
- Filter Bar: Priority, status, time range
- SOS List: Cards with SOS details
- Map Toggle: Switch to map view
- Detail Modal: SOS details, response actions

**Components**:
- `SOSListCard`: SOS alert card
- `SOSFilterBar`: Filter controls
- `SOSDetailModal`: SOS details and actions
- `SOSMapView`: Map with SOS markers

### 3. Incidents Screen

**Layout**:
- Header: Incidents title, filter button
- Filter Bar: Type, severity, status
- Incident List: Cards with incident details
- Map Toggle: Switch to map view
- Detail Modal: Incident details, timeline, chat

**Components**:
- `IncidentListCard`: Incident card
- `IncidentFilterBar`: Filter controls
- `IncidentDetailModal`: Incident details, timeline, chat
- `IncidentMapView`: Map with incident markers

### 4. Rescue Requests Screen

**Layout**:
- Header: Rescue Requests title, filter button
- Filter Bar: Type, urgency, status
- Request List: Cards with request details
- Map Toggle: Switch to map view
- Detail Modal: Request details, progress tracking

**Components**:
- `RescueRequestCard`: Rescue request card
- `RescueFilterBar`: Filter controls
- `RescueDetailModal`: Request details and progress
- `RescueMapView`: Map with request markers

### 5. Missing Persons Screen

**Layout**:
- Header: Missing Persons title, filter button
- Filter Bar: Status, time range
- Person List: Cards with person details and photo
- Map Toggle: Switch to map view with search radius
- Detail Modal: Person details, sighting reports
- Report Sighting: Button to report sighting

**Components**:
- `MissingPersonCard`: Person card with photo
- `MissingPersonFilterBar`: Filter controls
- `MissingPersonDetailModal`: Person details and sightings
- `SightingReportModal`: Report sighting form
- `MissingPersonMapView`: Map with search radius

### 6. Mesh Network Screen

**Layout**:
- Header: Mesh Network title
- Network Stats: Nodes online, signal strength, latency
- Network Topology: Visual representation of mesh
- Node List: List of nodes with status
- Node Detail Modal: Node details, statistics

**Components**:
- `MeshStatsCard`: Network statistics
- `MeshTopologyView`: Visual topology
- `MeshNodeCard`: Node card
- `MeshNodeDetailModal`: Node details

### 7. Network Status Screen

**Layout**:
- Header: Network Status title
- Connection Status: Internet, Supabase, Cellular, WiFi
- Data Usage: Data consumption chart
- Sync Status: Sync progress, pending items
- Network Tests: Speed test, latency test

**Components**:
- `NetworkStatusCard`: Connection status
- `DataUsageChart`: Data usage visualization
- `SyncStatusCard`: Sync progress
- `NetworkTestButton`: Run network tests

### 8. Settings Screen

**Layout**:
- Header: Settings title
- Profile Section: User profile, clearance level
- Notification Settings: Push, SMS, email
- Display Settings: Theme, map style
- Location Settings: Location sharing, accuracy
- About: App version, support

**Components**:
- `SettingsSection`: Grouped settings
- `SettingsToggle`: Toggle switch
- `SettingsSelect`: Dropdown select
- `AboutSection`: App information

---

## Dashboard UI Design

### Web Dashboard Structure

```
Web Dashboard Navigation:
├── Overview (Home)
├── SOS Monitoring
├── Incident Management
├── Rescue Operations
├── Missing Persons
├── Mesh Network
├── User Tracking
├── Reports
└── Settings
```

### 1. Overview Dashboard

**Layout**:
- Sidebar: Navigation menu
- Header: User info, clearance level, notifications
- Stats Row: Key metrics (incidents, SOS, users, mesh nodes)
- Main Content:
  - Map View: Full-screen map with all markers
  - Activity Feed: Real-time event feed
  - Charts: Incident trends, response times
- Bottom Panel: Quick actions, recent alerts

**Components**:
- `Sidebar`: Navigation menu
- `DashboardHeader`: User info, notifications
- `StatsRow`: Key metrics cards
- `FullMap`: Interactive map
- `ActivityFeed`: Real-time event feed
- `TrendChart`: Incident trends
- `ResponseTimeChart`: Response time analysis

### 2. SOS Monitoring Dashboard

**Layout**:
- Sidebar: Navigation
- Header: SOS Monitoring, filters
- Top Panel: SOS stats (pending, acknowledged, dispatched, resolved)
- Main Content:
  - SOS List: Table with SOS details
  - Map View: SOS locations on map
  - Response Time Chart: Response time analysis
- Detail Panel: Selected SOS details, response actions

**Components**:
- `SOSStatsPanel`: SOS statistics
- `SOSTable`: SOS data table
- `SOSMapView`: Map with SOS markers
- `ResponseTimeChart`: Response time visualization
- `SOSDetailPanel`: SOS details and actions

### 3. Incident Management Dashboard

**Layout**:
- Sidebar: Navigation
- Header: Incident Management, filters
- Top Panel: Incident stats by type and severity
- Main Content:
  - Incident List: Table with incident details
  - Map View: Incident locations on map
  - Timeline View: Incident timeline
- Detail Panel: Selected incident details, timeline, chat

**Components**:
- `IncidentStatsPanel`: Incident statistics
- `IncidentTable`: Incident data table
- `IncidentMapView`: Map with incident markers
- `IncidentTimeline`: Incident timeline
- `IncidentDetailPanel`: Incident details, timeline, chat

### 4. Rescue Operations Dashboard

**Layout**:
- Sidebar: Navigation
- Header: Rescue Operations, filters
- Top Panel: Rescue stats by type and urgency
- Main Content:
  - Request List: Table with request details
  - Map View: Request locations on map
  - Resource View: Available resources
- Detail Panel: Selected request details, progress tracking

**Components**:
- `RescueStatsPanel`: Rescue statistics
- `RescueTable`: Rescue request table
- `RescueMapView`: Map with request markers
- `ResourceView`: Available resources
- `RescueDetailPanel`: Request details and progress

### 5. Missing Persons Dashboard

**Layout**:
- Sidebar: Navigation
- Header: Missing Persons, filters
- Top Panel: Missing person stats by status
- Main Content:
  - Person List: Table with person details and photos
  - Map View: Last known locations, search radii
  - Sighting Reports: Recent sightings
- Detail Panel: Selected person details, sighting reports

**Components**:
- `MissingPersonStatsPanel`: Statistics
- `MissingPersonTable`: Person table with photos
- `MissingPersonMapView`: Map with locations and radii
- `SightingReportTable`: Sighting reports
- `MissingPersonDetailPanel`: Person details and sightings

### 6. Mesh Network Dashboard

**Layout**:
- Sidebar: Navigation
- Header: Mesh Network, filters
- Top Panel: Network stats (nodes, signal, latency, throughput)
- Main Content:
  - Network Topology: Visual representation
  - Node List: Table with node details
  - Performance Charts: Signal, latency, throughput over time
- Detail Panel: Selected node details, statistics

**Components**:
- `MeshStatsPanel`: Network statistics
- `MeshTopologyView`: Visual topology
- `MeshNodeTable`: Node data table
- `PerformanceCharts`: Performance metrics
- `MeshNodeDetailPanel`: Node details and stats

### 7. User Tracking Dashboard

**Layout**:
- Sidebar: Navigation
- Header: User Tracking, filters
- Top Panel: User stats (active, inactive, emergency)
- Main Content:
  - Map View: All user locations
  - User List: Table with user details
  - Geofence View: Geofence status
- Detail Panel: Selected user details, location history

**Components**:
- `UserStatsPanel`: User statistics
- `UserMapView`: Map with user markers
- `UserTable`: User data table
- `GeofenceView`: Geofence status
- `UserDetailPanel`: User details and history

---

## Supabase Integration

### Real-time Subscriptions

```javascript
// Subscribe to SOS alerts
const sosSubscription = supabase
  .channel('hq_sos_alerts')
  .on('postgres_changes', {
    event: '*',
    schema: 'public',
    table: 'hq_sos_alerts',
    filter: `clearance_level=eq.${userClearance}`
  }, (payload) => {
    handleSOSUpdate(payload);
  })
  .subscribe();

// Subscribe to incidents
const incidentSubscription = supabase
  .channel('hq_incidents')
  .on('postgres_changes', {
    event: '*',
    schema: 'public',
    table: 'hq_incidents',
    filter: `clearance_level=eq.${userClearance}`
  }, (payload) => {
    handleIncidentUpdate(payload);
  })
  .subscribe();

// Subscribe to user locations
const locationSubscription = supabase
  .channel('hq_user_locations')
  .on('postgres_changes', {
    event: 'INSERT',
    schema: 'public',
    table: 'hq_user_locations'
  }, (payload) => {
    handleLocationUpdate(payload);
  })
  .subscribe();
```

### Database Functions

```sql
-- Function to get incidents by clearance level
CREATE OR REPLACE FUNCTION get_incidents_by_clearance(p_clearance VARCHAR)
RETURNS TABLE (
  id UUID,
  incident_type VARCHAR,
  severity VARCHAR,
  status VARCHAR,
  latitude DECIMAL,
  longitude DECIMAL,
  created_at TIMESTAMP
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    i.id,
    i.incident_type,
    i.severity,
    i.status,
    i.latitude,
    i.longitude,
    i.created_at
  FROM hq_incidents i
  WHERE 
    (p_clearance = 'NATIONAL' AND i.clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL'))
    OR (p_clearance = 'STATE' AND i.clearance_level IN ('DISTRICT', 'STATE'))
    OR (p_clearance = 'DISTRICT' AND i.clearance_level = 'DISTRICT')
  ORDER BY i.created_at DESC;
END;
$$ LANGUAGE plpgsql;

-- Function to get nearby incidents
CREATE OR REPLACE FUNCTION get_nearby_incidents(
  p_lat DECIMAL,
  p_lng DECIMAL,
  p_radius_km DECIMAL,
  p_clearance VARCHAR
)
RETURNS TABLE (
  id UUID,
  incident_type VARCHAR,
  severity VARCHAR,
  status VARCHAR,
  latitude DECIMAL,
  longitude DECIMAL,
  distance_km DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    i.id,
    i.incident_type,
    i.severity,
    i.status,
    i.latitude,
    i.longitude,
    ST_Distance(
      ST_MakePoint(i.longitude, i.latitude)::geography,
      ST_MakePoint(p_lng, p_lat)::geography
    ) / 1000 AS distance_km
  FROM hq_incidents i
  WHERE 
    ST_DWithin(
      ST_MakePoint(i.longitude, i.latitude)::geography,
      ST_MakePoint(p_lng, p_lat)::geography,
      p_radius_km * 1000
    )
    AND (
      (p_clearance = 'NATIONAL' AND i.clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL'))
      OR (p_clearance = 'STATE' AND i.clearance_level IN ('DISTRICT', 'STATE'))
      OR (p_clearance = 'DISTRICT' AND i.clearance_level = 'DISTRICT')
    )
  ORDER BY distance_km;
END;
$$ LANGUAGE plpgsql;

-- Function to update incident status with timeline
CREATE OR REPLACE FUNCTION update_incident_status(
  p_incident_id UUID,
  p_new_status VARCHAR,
  p_user_id UUID,
  p_description TEXT
)
RETURNS BOOLEAN AS $$
DECLARE
  v_current_status VARCHAR;
BEGIN
  -- Get current status
  SELECT status INTO v_current_status
  FROM hq_incidents
  WHERE id = p_incident_id;
  
  -- Update incident status
  UPDATE hq_incidents
  SET status = p_new_status,
      updated_at = NOW()
  WHERE id = p_incident_id;
  
  -- Add timeline entry
  INSERT INTO hq_incident_timeline (
    incident_id,
    event_type,
    event_description,
    event_data,
    created_by
  ) VALUES (
    p_incident_id,
    'STATUS_CHANGE',
    p_description,
    jsonb_build_object(
      'old_status', v_current_status,
      'new_status', p_new_status
    ),
    p_user_id
  );
  
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;
```

---

## API Design

### REST API Endpoints

#### SOS Alerts

```
GET    /api/hq/sos-alerts              - Get SOS alerts (filtered by clearance)
GET    /api/hq/sos-alerts/:id          - Get SOS alert by ID
POST   /api/hq/sos-alerts              - Create SOS alert
PUT    /api/hq/sos-alerts/:id/status   - Update SOS status
PUT    /api/hq/sos-alerts/:id/response - Assign response team
```

#### Incidents

```
GET    /api/hq/incidents               - Get incidents (filtered by clearance)
GET    /api/hq/incidents/:id           - Get incident by ID
POST   /api/hq/incidents               - Create incident
PUT    /api/hq/incidents/:id           - Update incident
PUT    /api/hq/incidents/:id/status    - Update incident status
GET    /api/hq/incidents/:id/timeline  - Get incident timeline
GET    /api/hq/incidents/:id/chat      - Get incident chat
POST   /api/hq/incidents/:id/chat      - Send chat message
```

#### Rescue Requests

```
GET    /api/hq/rescue-requests         - Get rescue requests (filtered by clearance)
GET    /api/hq/rescue-requests/:id     - Get rescue request by ID
POST   /api/hq/rescue-requests         - Create rescue request
PUT    /api/hq/rescue-requests/:id     - Update rescue request
PUT    /api/hq/rescue-requests/:id/status - Update request status
```

#### Missing Persons

```
GET    /api/hq/missing-persons         - Get missing persons (filtered by clearance)
GET    /api/hq/missing-persons/:id     - Get missing person by ID
POST   /api/hq/missing-persons         - Create missing person report
PUT    /api/hq/missing-persons/:id     - Update missing person
PUT    /api/hq/missing-persons/:id/status - Update status
GET    /api/hq/missing-persons/:id/sightings - Get sighting reports
POST   /api/hq/missing-persons/:id/sightings - Report sighting
```

#### Mesh Network

```
GET    /api/hq/mesh-nodes              - Get mesh nodes (filtered by clearance)
GET    /api/hq/mesh-nodes/:id          - Get mesh node by ID
PUT    /api/hq/mesh-nodes/:id          - Update mesh node status
GET    /api/hq/mesh-nodes/stats        - Get network statistics
```

#### User Locations

```
GET    /api/hq/user-locations          - Get user locations (filtered by clearance)
POST   /api/hq/user-locations          - Report user location
GET    /api/hq/user-locations/:id      - Get user location history
```

---

## Security & Access Control

### Row Level Security (RLS)

All tables implement RLS policies based on clearance level:

- **DISTRICT**: Can only view district-level data
- **STATE**: Can view district and state-level data
- **NATIONAL**: Can view all data

### Authentication

- Supabase Auth for user authentication
- JWT tokens for API access
- Role-based access control (RBAC)
- Clearance level validation on all operations

### Data Encryption

- TLS 1.3 for all communications
- AES-256 encryption for sensitive data at rest
- Secure storage for credentials

---

## Real-time Communication

### Supabase Real-time

- Real-time subscriptions for all critical tables
- Automatic UI updates on data changes
- Efficient filtering by clearance level
- Connection state management

### BLE Mesh Integration

- Mesh node status reporting to HQ
- SOS alert propagation via mesh
- Location sharing via mesh
- Network health monitoring

### Push Notifications

- SOS alert notifications
- Incident assignment notifications
- Rescue request updates
- Missing person sighting alerts

---

## Implementation Roadmap

### Phase 1: Foundation (Week 1-2)
- Database schema creation
- Supabase setup and configuration
- Basic API endpoints
- Authentication integration

### Phase 2: Mobile UI (Week 3-4)
- Dashboard screen
- SOS monitoring screen
- Incident management screen
- Real-time subscriptions

### Phase 3: Dashboard UI (Week 5-6)
- Overview dashboard
- SOS monitoring dashboard
- Incident management dashboard
- Real-time updates

### Phase 4: Advanced Features (Week 7-8)
- Rescue operations
- Missing persons
- Mesh network monitoring
- User tracking

### Phase 5: Testing & Deployment (Week 9-10)
- Integration testing
- Performance optimization
- Security audit
- Production deployment

---

## Performance Considerations

### Database Optimization

- Indexed queries on all filter columns
- Partitioned tables for historical data
- Materialized views for aggregations
- Connection pooling

### Real-time Optimization

- Selective subscriptions based on clearance
- Debounced location updates
- Efficient data batching
- Connection state management

### UI Optimization

- Virtual scrolling for large lists
- Lazy loading of map markers
- Optimistic UI updates
- Caching strategies

---

## Monitoring & Analytics

### Metrics to Track

- Response times (SOS to response)
- Incident resolution times
- Network latency and throughput
- User engagement
- System performance

### Alerts

- High response time alerts
- Network degradation alerts
- System error alerts
- Security incident alerts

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

This system is designed to handle large-scale disaster response operations while maintaining performance, security, and reliability.
