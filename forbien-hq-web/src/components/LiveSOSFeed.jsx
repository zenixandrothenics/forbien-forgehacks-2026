import React, { useState, useEffect } from 'react'
import { supabase, TABLES, SOS_STATUS, PRIORITY_LEVEL } from '../supabaseClient'
import { formatDistanceToNow } from 'date-fns'
import { 
  AlertTriangle, 
  Clock, 
  MapPin, 
  User, 
  CheckCircle,
  XCircle,
  Send,
  MoreVertical
} from 'lucide-react'

function LiveSOSFeed({ onSelectEmergency, onUpdateStats }) {
  const [sosAlerts, setSOSAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const [replyModal, setReplyModal] = useState(null)
  const [replyText, setReplyText] = useState('')
  const [sendingReply, setSendingReply] = useState(false)

  useEffect(() => {
    loadSOSAlerts()
    setupRealtimeSubscription()

    return () => {
      // Cleanup subscription
    }
  }, [])

  const loadSOSAlerts = async () => {
    try {
      const { data, error } = await supabase
        .from(TABLES.SOS_ALERTS)
        .select('*')
        .in('status', [SOS_STATUS.PENDING, SOS_STATUS.ACKNOWLEDGED, SOS_STATUS.DISPATCHED])
        .order('created_at', { ascending: false })

      if (error) throw error
      setSOSAlerts(data || [])
      
      // Update stats
      if (onUpdateStats) {
        onUpdateStats(prev => ({
          ...prev,
          pendingSOS: data?.filter(s => s.status === SOS_STATUS.PENDING).length || 0,
          activeIncidents: data?.length || 0,
        }))
      }
    } catch (error) {
      console.error('Error loading SOS alerts:', error)
    } finally {
      setLoading(false)
    }
  }

  const setupRealtimeSubscription = () => {
    const subscription = supabase
      .channel('sos-alerts-changes')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: TABLES.SOS_ALERTS,
      }, (payload) => {
        if (payload.eventType === 'INSERT') {
          setSOSAlerts(prev => [payload.new, ...prev])
        } else if (payload.eventType === 'UPDATE') {
          setSOSAlerts(prev => 
            prev.map(alert => alert.id === payload.new.id ? payload.new : alert)
          )
        } else if (payload.eventType === 'DELETE') {
          setSOSAlerts(prev => prev.filter(alert => alert.id !== payload.old.id))
        }
        
        // Update stats
        loadSOSAlerts()
      })
      .subscribe()

    return () => {
      supabase.removeChannel(subscription)
    }
  }

  const updateStatus = async (alertId, newStatus) => {
    try {
      const { error } = await supabase
        .from(TABLES.SOS_ALERTS)
        .update({ 
          status: newStatus,
          updated_at: new Date().toISOString()
        })
        .eq('id', alertId)

      if (error) throw error
      
      // Refresh list
      loadSOSAlerts()
    } catch (error) {
      console.error('Error updating status:', error)
      alert('Failed to update status')
    }
  }

  const sendReply = async () => {
    if (!replyText.trim()) return

    setSendingReply(true)
    try {
      // In a real implementation, this would send a reply to the user
      // For now, we'll add it to the incident chat
      const { error } = await supabase
        .from(TABLES.INCIDENT_CHAT)
        .insert({
          incident_id: replyModal.id,
          message: replyText,
          sent_by: 'hq',
          created_at: new Date().toISOString(),
        })

      if (error) throw error

      setReplyText('')
      setReplyModal(null)
      alert('Reply sent successfully')
    } catch (error) {
      console.error('Error sending reply:', error)
      alert('Failed to send reply')
    } finally {
      setSendingReply(false)
    }
  }

  const getPriorityColor = (priority) => {
    switch (priority) {
      case PRIORITY_LEVEL.CRITICAL:
        return 'bg-red-500'
      case PRIORITY_LEVEL.HIGH:
        return 'bg-orange-500'
      case PRIORITY_LEVEL.MEDIUM:
        return 'bg-yellow-500'
      case PRIORITY_LEVEL.LOW:
        return 'bg-blue-500'
      default:
        return 'bg-gray-500'
    }
  }

  const getStatusColor = (status) => {
    switch (status) {
      case SOS_STATUS.PENDING:
        return 'bg-red-100 text-red-800 border-red-200'
      case SOS_STATUS.ACKNOWLEDGED:
        return 'bg-yellow-100 text-yellow-800 border-yellow-200'
      case SOS_STATUS.DISPATCHED:
        return 'bg-blue-100 text-blue-800 border-blue-200'
      case SOS_STATUS.ON_SCENE:
        return 'bg-purple-100 text-purple-800 border-purple-200'
      case SOS_STATUS.RESOLVED:
        return 'bg-green-100 text-green-800 border-green-200'
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-400">Loading SOS alerts...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Pending SOS</p>
              <p className="text-3xl font-bold text-white">
                {sosAlerts.filter(s => s.status === SOS_STATUS.PENDING).length}
              </p>
            </div>
            <AlertTriangle className="text-red-500" size={32} />
          </div>
        </div>

        <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Acknowledged</p>
              <p className="text-3xl font-bold text-white">
                {sosAlerts.filter(s => s.status === SOS_STATUS.ACKNOWLEDGED).length}
              </p>
            </div>
            <CheckCircle className="text-yellow-500" size={32} />
          </div>
        </div>

        <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Dispatched</p>
              <p className="text-3xl font-bold text-white">
                {sosAlerts.filter(s => s.status === SOS_STATUS.DISPATCHED).length}
              </p>
            </div>
            <Send className="text-blue-500" size={32} />
          </div>
        </div>

        <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Resolved</p>
              <p className="text-3xl font-bold text-white">
                {sosAlerts.filter(s => s.status === SOS_STATUS.RESOLVED).length}
              </p>
            </div>
            <CheckCircle className="text-green-500" size={32} />
          </div>
        </div>
      </div>

      {/* SOS Alerts List */}
      <div className="bg-slate-800 rounded-lg border border-slate-700">
        <div className="p-4 border-b border-slate-700">
          <h3 className="text-lg font-semibold text-white">Live SOS Feed</h3>
          <p className="text-slate-400 text-sm">Real-time emergency alerts</p>
        </div>

        {sosAlerts.length === 0 ? (
          <div className="p-8 text-center text-slate-400">
            <AlertTriangle size={48} className="mx-auto mb-4 opacity-50" />
            <p>No active SOS alerts</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-700">
            {sosAlerts.map((alert) => (
              <div key={alert.id} className="p-4 hover:bg-slate-700/50 transition">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <div className={`w-3 h-3 rounded-full ${getPriorityColor(alert.priority)}`} />
                      <span className="text-white font-medium">{alert.priority}</span>
                      <span className={`px-2 py-1 text-xs font-medium rounded-full border ${getStatusColor(alert.status)}`}>
                        {alert.status}
                      </span>
                      <span className="text-slate-400 text-sm flex items-center gap-1">
                        <Clock size={14} />
                        {formatDistanceToNow(new Date(alert.created_at), { addSuffix: true })}
                      </span>
                    </div>

                    <p className="text-white mb-2">{alert.message || 'Emergency SOS'}</p>

                    <div className="flex items-center gap-4 text-sm text-slate-400">
                      {alert.latitude && alert.longitude && (
                        <span className="flex items-center gap-1">
                          <MapPin size={14} />
                          {alert.latitude.toFixed(4)}, {alert.longitude.toFixed(4)}
                        </span>
                      )}
                      {alert.user_id && (
                        <span className="flex items-center gap-1">
                          <User size={14} />
                          {alert.user_id}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 ml-4">
                    <button
                      onClick={() => onSelectEmergency(alert)}
                      className="p-2 text-slate-400 hover:text-white hover:bg-slate-600 rounded transition"
                      title="View Details"
                    >
                      <MoreVertical size={20} />
                    </button>

                    <select
                      value={alert.status}
                      onChange={(e) => updateStatus(alert.id, e.target.value)}
                      className="px-3 py-1 bg-slate-700 border border-slate-600 rounded text-white text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    >
                      <option value={SOS_STATUS.PENDING}>Pending</option>
                      <option value={SOS_STATUS.ACKNOWLEDGED}>Acknowledged</option>
                      <option value={SOS_STATUS.DISPATCHED}>Dispatched</option>
                      <option value={SOS_STATUS.ON_SCENE}>On Scene</option>
                      <option value={SOS_STATUS.RESOLVED}>Resolved</option>
                    </select>

                    <button
                      onClick={() => setReplyModal(alert)}
                      className="px-3 py-1 bg-primary-600 hover:bg-primary-700 text-white text-sm rounded transition"
                    >
                      Reply
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reply Modal */}
      {replyModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-slate-800 rounded-lg p-6 max-w-lg w-full mx-4">
            <h3 className="text-lg font-semibold text-white mb-4">Send Reply</h3>
            <p className="text-slate-400 text-sm mb-4">
              Replying to SOS from {replyModal.user_id || 'Unknown User'}
            </p>
            <textarea
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Type your reply message..."
              className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
              rows={4}
            />
            <div className="flex justify-end gap-3 mt-4">
              <button
                onClick={() => {
                  setReplyModal(null)
                  setReplyText('')
                }}
                className="px-4 py-2 text-slate-300 hover:text-white transition"
              >
                Cancel
              </button>
              <button
                onClick={sendReply}
                disabled={sendingReply || !replyText.trim()}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {sendingReply ? 'Sending...' : 'Send Reply'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default LiveSOSFeed
