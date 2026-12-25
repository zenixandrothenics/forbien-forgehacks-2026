import React, { useState, useEffect } from 'react'
import { supabase, TABLES, SOS_STATUS, PRIORITY_LEVEL } from '../supabaseClient'
import { formatDistanceToNow } from 'date-fns'
import { 
  X, 
  MapPin, 
  Clock, 
  User, 
  Phone, 
  MessageSquare,
  Send,
  CheckCircle,
  AlertTriangle
} from 'lucide-react'

function EmergencyDetails({ emergency, onClose }) {
  const [replyText, setReplyText] = useState('')
  const [sendingReply, setSendingReply] = useState(false)
  const [timeline, setTimeline] = useState([])
  const [loadingTimeline, setLoadingTimeline] = useState(true)

  useEffect(() => {
    if (emergency) {
      loadTimeline()
    }
  }, [emergency])

  const loadTimeline = async () => {
    try {
      setLoadingTimeline(true)
      const { data, error } = await supabase
        .from(TABLES.INCIDENT_TIMELINE)
        .select('*')
        .eq('incident_id', emergency.id)
        .order('created_at', { ascending: true })

      if (error) throw error
      setTimeline(data || [])
    } catch (error) {
      console.error('Error loading timeline:', error)
    } finally {
      setLoadingTimeline(false)
    }
  }

  const sendReply = async () => {
    if (!replyText.trim()) return

    setSendingReply(true)
    try {
      const { error } = await supabase
        .from(TABLES.INCIDENT_CHAT)
        .insert({
          incident_id: emergency.id,
          message: replyText,
          sent_by: 'hq',
          created_at: new Date().toISOString(),
        })

      if (error) throw error

      setReplyText('')
      alert('Reply sent successfully')
    } catch (error) {
      console.error('Error sending reply:', error)
      alert('Failed to send reply')
    } finally {
      setSendingReply(false)
    }
  }

  const updateStatus = async (newStatus) => {
    try {
      const { error } = await supabase
        .from(TABLES.SOS_ALERTS)
        .update({ 
          status: newStatus,
          updated_at: new Date().toISOString()
        })
        .eq('id', emergency.id)

      if (error) throw error
      
      alert('Status updated successfully')
      onClose()
    } catch (error) {
      console.error('Error updating status:', error)
      alert('Failed to update status')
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

  if (!emergency) return null

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-slate-800 rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-slate-800 border-b border-slate-700 p-6 z-10">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-2">
                <div className={`w-4 h-4 rounded-full ${getPriorityColor(emergency.priority)}`} />
                <span className="text-white font-bold text-xl">{emergency.priority}</span>
                <span className={`px-3 py-1 text-sm font-medium rounded-full border ${getStatusColor(emergency.status)}`}>
                  {emergency.status}
                </span>
              </div>
              <p className="text-slate-400 text-sm">
                ID: {emergency.id} • {formatDistanceToNow(new Date(emergency.created_at), { addSuffix: true })}
              </p>
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white transition"
            >
              <X size={24} />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Emergency Message */}
          <div className="bg-slate-700 rounded-lg p-4">
            <h3 className="text-white font-medium mb-2">Emergency Message</h3>
            <p className="text-slate-300">{emergency.message || 'No message provided'}</p>
          </div>

          {/* Location Information */}
          {emergency.latitude && emergency.longitude && (
            <div className="bg-slate-700 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-3">
                <MapPin className="text-primary-500" size={20} />
                <h3 className="text-white font-medium">GPS Location</h3>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-slate-400 text-sm">Latitude</p>
                  <p className="text-white font-mono">{emergency.latitude.toFixed(6)}</p>
                </div>
                <div>
                  <p className="text-slate-400 text-sm">Longitude</p>
                  <p className="text-white font-mono">{emergency.longitude.toFixed(6)}</p>
                </div>
              </div>
              <a
                href={`https://www.google.com/maps?q=${emergency.latitude},${emergency.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block mt-3 text-primary-400 hover:text-primary-300 text-sm"
              >
                Open in Google Maps →
              </a>
            </div>
          )}

          {/* User Information */}
          <div className="bg-slate-700 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-3">
              <User className="text-primary-500" size={20} />
              <h3 className="text-white font-medium">User Information</h3>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-slate-400 text-sm">User ID</p>
                <p className="text-white">{emergency.user_id || 'Unknown'}</p>
              </div>
              {emergency.contact_number && (
                <div>
                  <p className="text-slate-400 text-sm">Contact</p>
                  <p className="text-white flex items-center gap-2">
                    <Phone size={16} />
                    {emergency.contact_number}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Status Management */}
          <div className="bg-slate-700 rounded-lg p-4">
            <h3 className="text-white font-medium mb-3">Update Status</h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              <button
                onClick={() => updateStatus(SOS_STATUS.PENDING)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                  emergency.status === SOS_STATUS.PENDING
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-600 text-slate-300 hover:bg-slate-500'
                }`}
              >
                Pending
              </button>
              <button
                onClick={() => updateStatus(SOS_STATUS.ACKNOWLEDGED)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                  emergency.status === SOS_STATUS.ACKNOWLEDGED
                    ? 'bg-yellow-600 text-white'
                    : 'bg-slate-600 text-slate-300 hover:bg-slate-500'
                }`}
              >
                Acknowledged
              </button>
              <button
                onClick={() => updateStatus(SOS_STATUS.DISPATCHED)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                  emergency.status === SOS_STATUS.DISPATCHED
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-600 text-slate-300 hover:bg-slate-500'
                }`}
              >
                Dispatched
              </button>
              <button
                onClick={() => updateStatus(SOS_STATUS.ON_SCENE)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                  emergency.status === SOS_STATUS.ON_SCENE
                    ? 'bg-purple-600 text-white'
                    : 'bg-slate-600 text-slate-300 hover:bg-slate-500'
                }`}
              >
                On Scene
              </button>
              <button
                onClick={() => updateStatus(SOS_STATUS.RESOLVED)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                  emergency.status === SOS_STATUS.RESOLVED
                    ? 'bg-green-600 text-white'
                    : 'bg-slate-600 text-slate-300 hover:bg-slate-500'
                }`}
              >
                Resolved
              </button>
            </div>
          </div>

          {/* Send Reply */}
          <div className="bg-slate-700 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-3">
              <MessageSquare className="text-primary-500" size={20} />
              <h3 className="text-white font-medium">Send Reply to User</h3>
            </div>
            <textarea
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Type your reply message to the user..."
              className="w-full px-4 py-3 bg-slate-600 border border-slate-500 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
              rows={3}
            />
            <div className="flex justify-end mt-3">
              <button
                onClick={sendReply}
                disabled={sendingReply || !replyText.trim()}
                className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {sendingReply ? (
                  'Sending...'
                ) : (
                  <>
                    <Send size={16} />
                    Send Reply
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Timeline */}
          <div className="bg-slate-700 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-3">
              <Clock className="text-primary-500" size={20} />
              <h3 className="text-white font-medium">Incident Timeline</h3>
            </div>
            {loadingTimeline ? (
              <p className="text-slate-400 text-sm">Loading timeline...</p>
            ) : timeline.length === 0 ? (
              <p className="text-slate-400 text-sm">No timeline events recorded</p>
            ) : (
              <div className="space-y-3">
                {timeline.map((event) => (
                  <div key={event.id} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <div className={`w-3 h-3 rounded-full ${
                        event.status === SOS_STATUS.RESOLVED ? 'bg-green-500' : 'bg-primary-500'
                      }`} />
                      <div className="w-0.5 flex-1 bg-slate-600" />
                    </div>
                    <div className="flex-1 pb-3">
                      <p className="text-white text-sm font-medium">{event.status}</p>
                      <p className="text-slate-400 text-xs">
                        {formatDistanceToNow(new Date(event.created_at), { addSuffix: true })}
                      </p>
                      {event.message && (
                        <p className="text-slate-300 text-sm mt-1">{event.message}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default EmergencyDetails
