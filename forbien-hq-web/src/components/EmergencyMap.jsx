import React, { useState, useEffect, useRef } from 'react'
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet'
import { supabase, TABLES, SOS_STATUS } from '../supabaseClient'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { formatDistanceToNow } from 'date-fns'

// Fix for default marker icons in Leaflet with React
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
})

// Custom icons for different priority levels
const createCustomIcon = (color) => {
  return L.divIcon({
    className: 'custom-marker',
    html: `<div style="background-color: ${color}; width: 24px; height: 24px; border-radius: 50%; border: 3px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);"></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  })
}

const PRIORITY_COLORS = {
  CRITICAL: '#ef4444',
  HIGH: '#f97316',
  MEDIUM: '#eab308',
  LOW: '#3b82f6',
}

function EmergencyMap({ onSelectEmergency }) {
  const [emergencies, setEmergencies] = useState([])
  const [loading, setLoading] = useState(true)
  const mapRef = useRef(null)

  useEffect(() => {
    loadEmergencies()
    setupRealtimeSubscription()

    return () => {
      // Cleanup subscription
    }
  }, [])

  const loadEmergencies = async () => {
    try {
      const { data, error } = await supabase
        .from(TABLES.SOS_ALERTS)
        .select('*')
        .in('status', [SOS_STATUS.PENDING, SOS_STATUS.ACKNOWLEDGED, SOS_STATUS.DISPATCHED, SOS_STATUS.ON_SCENE])
        .not('latitude', 'is', null)
        .not('longitude', 'is', null)

      if (error) throw error
      setEmergencies(data || [])
    } catch (error) {
      console.error('Error loading emergencies:', error)
    } finally {
      setLoading(false)
    }
  }

  const setupRealtimeSubscription = () => {
    const subscription = supabase
      .channel('emergency-map-changes')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: TABLES.SOS_ALERTS,
      }, (payload) => {
        if (payload.eventType === 'INSERT') {
          setEmergencies(prev => [...prev, payload.new])
        } else if (payload.eventType === 'UPDATE') {
          setEmergencies(prev => 
            prev.map(e => e.id === payload.new.id ? payload.new : e)
          )
        } else if (payload.eventType === 'DELETE') {
          setEmergencies(prev => prev.filter(e => e.id !== payload.old.id))
        }
      })
      .subscribe()

    return () => {
      supabase.removeChannel(subscription)
    }
  }

  const MapView = () => {
    const map = useMap()
    
    useEffect(() => {
      if (emergencies.length > 0) {
        const bounds = L.latLngBounds(
          emergencies.map(e => [e.latitude, e.longitude])
        )
        map.fitBounds(bounds, { padding: [50, 50] })
      }
    }, [emergencies, map])

    return null
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-slate-400">Loading emergency map...</div>
      </div>
    )
  }

  return (
    <div className="h-full min-h-[600px] bg-slate-800 rounded-lg border border-slate-700 overflow-hidden">
      <MapContainer
        ref={mapRef}
        center={[20.5937, 78.9629]} // Default to India center
        zoom={5}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapView />
        
        {emergencies.map((emergency) => (
          <Marker
            key={emergency.id}
            position={[emergency.latitude, emergency.longitude]}
            icon={createCustomIcon(PRIORITY_COLORS[emergency.priority] || PRIORITY_COLORS.MEDIUM)}
            eventHandlers={{
              click: () => onSelectEmergency(emergency),
            }}
          >
            <Popup>
              <div className="text-slate-900">
                <div className="font-bold mb-1">{emergency.priority} Emergency</div>
                <div className="text-sm mb-1">{emergency.message || 'SOS Alert'}</div>
                <div className="text-xs text-slate-600">
                  Status: {emergency.status}<br />
                  {formatDistanceToNow(new Date(emergency.created_at), { addSuffix: true })}
                </div>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {emergencies.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-800/90">
          <div className="text-center text-slate-400">
            <p className="text-lg mb-2">No emergencies with location data</p>
            <p className="text-sm">Emergency markers will appear here when SOS alerts include GPS coordinates</p>
          </div>
        </div>
      )}
    </div>
  )
}

export default EmergencyMap
