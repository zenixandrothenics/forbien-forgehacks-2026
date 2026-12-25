-- ============================================================================
-- ForBien Emergency HQ Command System Database Schema
-- ============================================================================
-- This schema supports a three-tier hierarchical command system (District, State, National)
-- with real-time monitoring, incident management, and coordination capabilities.
--
-- Execute this in Supabase SQL Editor to create the database structure.
-- ============================================================================

-- Enable PostGIS extension for geospatial queries
CREATE EXTENSION IF NOT EXISTS postgis;

-- ============================================================================
-- TABLE: hq_incidents
-- ============================================================================
-- Stores incident reports with clearance-based access control
-- ============================================================================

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
CREATE INDEX idx_hq_incidents_reported_by ON hq_incidents(reported_by);

-- Enable Row Level Security
ALTER TABLE hq_incidents ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "District can view district incidents" ON hq_incidents
  FOR SELECT USING (clearance_level = 'DISTRICT');
  
CREATE POLICY "State can view state incidents" ON hq_incidents
  FOR SELECT USING (clearance_level IN ('DISTRICT', 'STATE'));
  
CREATE POLICY "National can view all incidents" ON hq_incidents
  FOR SELECT USING (clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL'));

CREATE POLICY "Authenticated users can insert incidents" ON hq_incidents
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can update incidents" ON hq_incidents
  FOR UPDATE USING (auth.role() = 'authenticated');

-- ============================================================================
-- TABLE: hq_sos_alerts
-- ============================================================================
-- Stores SOS emergency alerts with real-time monitoring
-- ============================================================================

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

CREATE POLICY "Authenticated users can insert SOS alerts" ON hq_sos_alerts
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can update SOS alerts" ON hq_sos_alerts
  FOR UPDATE USING (auth.role() = 'authenticated');

-- ============================================================================
-- TABLE: hq_rescue_requests
-- ============================================================================
-- Stores rescue operation requests with progress tracking
-- ============================================================================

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

-- Enable Row Level Security
ALTER TABLE hq_rescue_requests ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "District can view district rescue requests" ON hq_rescue_requests
  FOR SELECT USING (clearance_level = 'DISTRICT');
  
CREATE POLICY "State can view state rescue requests" ON hq_rescue_requests
  FOR SELECT USING (clearance_level IN ('DISTRICT', 'STATE'));
  
CREATE POLICY "National can view all rescue requests" ON hq_rescue_requests
  FOR SELECT USING (clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL'));

CREATE POLICY "Authenticated users can insert rescue requests" ON hq_rescue_requests
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can update rescue requests" ON hq_rescue_requests
  FOR UPDATE USING (auth.role() = 'authenticated');

-- ============================================================================
-- TABLE: hq_missing_persons
-- ============================================================================
-- Stores missing person reports with sighting tracking
-- ============================================================================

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

-- Enable Row Level Security
ALTER TABLE hq_missing_persons ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "District can view district missing persons" ON hq_missing_persons
  FOR SELECT USING (clearance_level = 'DISTRICT');
  
CREATE POLICY "State can view state missing persons" ON hq_missing_persons
  FOR SELECT USING (clearance_level IN ('DISTRICT', 'STATE'));
  
CREATE POLICY "National can view all missing persons" ON hq_missing_persons
  FOR SELECT USING (clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL'));

CREATE POLICY "Authenticated users can insert missing persons" ON hq_missing_persons
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can update missing persons" ON hq_missing_persons
  FOR UPDATE USING (auth.role() = 'authenticated');

-- ============================================================================
-- TABLE: hq_sighting_reports
-- ============================================================================
-- Stores sighting reports for missing persons
-- ============================================================================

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

-- Enable Row Level Security
ALTER TABLE hq_sighting_reports ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "District can view district sighting reports" ON hq_sighting_reports
  FOR SELECT USING (clearance_level = 'DISTRICT');
  
CREATE POLICY "State can view state sighting reports" ON hq_sighting_reports
  FOR SELECT USING (clearance_level IN ('DISTRICT', 'STATE'));
  
CREATE POLICY "National can view all sighting reports" ON hq_sighting_reports
  FOR SELECT USING (clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL'));

CREATE POLICY "Authenticated users can insert sighting reports" ON hq_sighting_reports
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can update sighting reports" ON hq_sighting_reports
  FOR UPDATE USING (auth.role() = 'authenticated');

-- ============================================================================
-- TABLE: hq_mesh_nodes
-- ============================================================================
-- Stores BLE mesh network node status and health metrics
-- ============================================================================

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

-- Enable Row Level Security
ALTER TABLE hq_mesh_nodes ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "District can view district mesh nodes" ON hq_mesh_nodes
  FOR SELECT USING (clearance_level = 'DISTRICT');
  
CREATE POLICY "State can view state mesh nodes" ON hq_mesh_nodes
  FOR SELECT USING (clearance_level IN ('DISTRICT', 'STATE'));
  
CREATE POLICY "National can view all mesh nodes" ON hq_mesh_nodes
  FOR SELECT USING (clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL'));

CREATE POLICY "Authenticated users can insert mesh nodes" ON hq_mesh_nodes
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can update mesh nodes" ON hq_mesh_nodes
  FOR UPDATE USING (auth.role() = 'authenticated');

-- ============================================================================
-- TABLE: hq_user_locations
-- ============================================================================
-- Stores real-time user location updates
-- ============================================================================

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
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_hq_user_locations_user_id ON hq_user_locations(user_id);
CREATE INDEX idx_hq_user_locations_location ON hq_user_locations(latitude, longitude);
CREATE INDEX idx_hq_user_locations_timestamp ON hq_user_locations(timestamp DESC);
CREATE INDEX idx_hq_user_locations_status ON hq_user_locations(status);

-- Enable Row Level Security
ALTER TABLE hq_user_locations ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Authenticated users can insert locations" ON hq_user_locations
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can view their own locations" ON hq_user_locations
  FOR SELECT USING (auth.uid() = user_id);

-- ============================================================================
-- TABLE: hq_incident_timeline
-- ============================================================================
-- Stores incident timeline events for tracking incident lifecycle
-- ============================================================================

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

-- Enable Row Level Security
ALTER TABLE hq_incident_timeline ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Authenticated users can insert timeline events" ON hq_incident_timeline
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can view timeline events" ON hq_incident_timeline
  FOR SELECT USING (auth.role() = 'authenticated');

-- ============================================================================
-- TABLE: hq_incident_chat
-- ============================================================================
-- Stores incident chat messages for real-time communication
-- ============================================================================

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

-- Enable Row Level Security
ALTER TABLE hq_incident_chat ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Authenticated users can insert chat messages" ON hq_incident_chat
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can view chat messages" ON hq_incident_chat
  FOR SELECT USING (auth.role() = 'authenticated');

-- ============================================================================
-- TABLE: hq_districts
-- ============================================================================
-- Stores district geographic boundaries and contact information
-- ============================================================================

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

-- ============================================================================
-- TABLE: hq_states
-- ============================================================================
-- Stores state geographic boundaries and contact information
-- ============================================================================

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
CREATE INDEX idx_hq_states_boundary ON hq_states USING GIST (boundary);

-- ============================================================================
-- DATABASE FUNCTIONS
-- ============================================================================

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

-- Function to get SOS alerts by clearance level
CREATE OR REPLACE FUNCTION get_sos_alerts_by_clearance(p_clearance VARCHAR)
RETURNS TABLE (
  id UUID,
  user_id UUID,
  priority VARCHAR,
  status VARCHAR,
  latitude DECIMAL,
  longitude DECIMAL,
  created_at TIMESTAMP
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    s.id,
    s.user_id,
    s.priority,
    s.status,
    s.latitude,
    s.longitude,
    s.created_at
  FROM hq_sos_alerts s
  WHERE 
    (p_clearance = 'NATIONAL' AND s.clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL'))
    OR (p_clearance = 'STATE' AND s.clearance_level IN ('DISTRICT', 'STATE'))
    OR (p_clearance = 'DISTRICT' AND s.clearance_level = 'DISTRICT')
  ORDER BY 
    CASE s.priority
      WHEN 'CRITICAL' THEN 1
      WHEN 'HIGH' THEN 2
      WHEN 'MEDIUM' THEN 3
      WHEN 'LOW' THEN 4
    END,
    s.created_at DESC;
END;
$$ LANGUAGE plpgsql;

-- Function to get mesh network statistics
CREATE OR REPLACE FUNCTION get_mesh_network_stats(p_clearance VARCHAR)
RETURNS TABLE (
  total_nodes INTEGER,
  online_nodes INTEGER,
  offline_nodes INTEGER,
  degraded_nodes INTEGER,
  avg_signal_strength DECIMAL,
  avg_latency_ms DECIMAL,
  avg_throughput_kbps DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*) as total_nodes,
    COUNT(*) FILTER (WHERE status = 'ONLINE') as online_nodes,
    COUNT(*) FILTER (WHERE status = 'OFFLINE') as offline_nodes,
    COUNT(*) FILTER (WHERE status = 'DEGRADED') as degraded_nodes,
    AVG(signal_strength) as avg_signal_strength,
    AVG(latency_ms) as avg_latency_ms,
    AVG(throughput_kbps) as avg_throughput_kbps
  FROM hq_mesh_nodes
  WHERE 
    (p_clearance = 'NATIONAL' AND clearance_level IN ('DISTRICT', 'STATE', 'NATIONAL'))
    OR (p_clearance = 'STATE' AND clearance_level IN ('DISTRICT', 'STATE'))
    OR (p_clearance = 'DISTRICT' AND clearance_level = 'DISTRICT');
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at trigger to relevant tables
CREATE TRIGGER update_hq_incidents_updated_at BEFORE UPDATE ON hq_incidents
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_hq_sos_alerts_updated_at BEFORE UPDATE ON hq_sos_alerts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_hq_rescue_requests_updated_at BEFORE UPDATE ON hq_rescue_requests
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_hq_missing_persons_updated_at BEFORE UPDATE ON hq_missing_persons
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_hq_sighting_reports_updated_at BEFORE UPDATE ON hq_sighting_reports
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_hq_mesh_nodes_updated_at BEFORE UPDATE ON hq_mesh_nodes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_hq_districts_updated_at BEFORE UPDATE ON hq_districts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_hq_states_updated_at BEFORE UPDATE ON hq_states
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- REAL-TIME PUBLICATIONS
-- ============================================================================

-- Enable real-time for all critical tables
ALTER PUBLICATION supabase_realtime ADD TABLE hq_incidents;
ALTER PUBLICATION supabase_realtime ADD TABLE hq_sos_alerts;
ALTER PUBLICATION supabase_realtime ADD TABLE hq_rescue_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE hq_missing_persons;
ALTER PUBLICATION supabase_realtime ADD TABLE hq_sighting_reports;
ALTER PUBLICATION supabase_realtime ADD TABLE hq_mesh_nodes;
ALTER PUBLICATION supabase_realtime ADD TABLE hq_user_locations;
ALTER PUBLICATION supabase_realtime ADD TABLE hq_incident_timeline;
ALTER PUBLICATION supabase_realtime ADD TABLE hq_incident_chat;

-- ============================================================================
-- COMPLETION
-- ============================================================================

-- Schema creation complete
-- Verify with: SELECT * FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'hq_%';
