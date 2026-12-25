import { createClient } from '@supabase/supabase-js'

// Replace these with your actual Supabase credentials
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://your-project.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'your-anon-key'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Database table names (matching the mobile app)
export const TABLES = {
  INCIDENTS: 'hq_incidents',
  SOS_ALERTS: 'hq_sos_alerts',
  RESCUE_REQUESTS: 'hq_rescue_requests',
  MISSING_PERSONS: 'hq_missing_persons',
  SIGHTING_REPORTS: 'hq_sighting_reports',
  MESH_NODES: 'hq_mesh_nodes',
  USER_LOCATIONS: 'hq_user_locations',
  INCIDENT_TIMELINE: 'hq_incident_timeline',
  INCIDENT_CHAT: 'hq_incident_chat',
}

// Status constants
export const SOS_STATUS = {
  PENDING: 'PENDING',
  ACKNOWLEDGED: 'ACKNOWLEDGED',
  DISPATCHED: 'DISPATCHED',
  ON_SCENE: 'ON_SCENE',
  RESOLVED: 'RESOLVED',
  CANCELLED: 'CANCELLED',
}

export const PRIORITY_LEVEL = {
  CRITICAL: 'CRITICAL',
  HIGH: 'HIGH',
  MEDIUM: 'MEDIUM',
  LOW: 'LOW',
}

export const CLEARANCE_LEVELS = {
  DISTRICT: 'DISTRICT',
  STATE: 'STATE',
  NATIONAL: 'NATIONAL',
}
