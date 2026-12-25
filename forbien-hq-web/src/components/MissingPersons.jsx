import React, { useState, useEffect } from 'react'
import { supabase, TABLES } from '../supabaseClient'
import { formatDistanceToNow } from 'date-fns'
import { 
  UserMinus, 
  Search, 
  MapPin, 
  Clock, 
  Eye,
  Plus,
  Filter
} from 'lucide-react'

function MissingPersons() {
  const [missingPersons, setMissingPersons] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedPerson, setSelectedPerson] = useState(null)
  const [filterStatus, setFilterStatus] = useState('all')

  useEffect(() => {
    loadMissingPersons()
    setupRealtimeSubscription()

    return () => {
      // Cleanup subscription
    }
  }, [filterStatus])

  const loadMissingPersons = async () => {
    try {
      let query = supabase
        .from(TABLES.MISSING_PERSONS)
        .select('*')

      if (filterStatus !== 'all') {
        query = query.eq('status', filterStatus)
      }

      const { data, error } = await query.order('created_at', { ascending: false })

      if (error) throw error
      setMissingPersons(data || [])
    } catch (error) {
      console.error('Error loading missing persons:', error)
    } finally {
      setLoading(false)
    }
  }

  const setupRealtimeSubscription = () => {
    const subscription = supabase
      .channel('missing-persons-changes')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: TABLES.MISSING_PERSONS,
      }, (payload) => {
        if (payload.eventType === 'INSERT') {
          setMissingPersons(prev => [payload.new, ...prev])
        } else if (payload.eventType === 'UPDATE') {
          setMissingPersons(prev => 
            prev.map(p => p.id === payload.new.id ? payload.new : p)
          )
        } else if (payload.eventType === 'DELETE') {
          setMissingPersons(prev => prev.filter(p => p.id !== payload.old.id))
        }
      })
      .subscribe()

    return () => {
      supabase.removeChannel(subscription)
    }
  }

  const updateStatus = async (personId, newStatus) => {
    try {
      const { error } = await supabase
        .from(TABLES.MISSING_PERSONS)
        .update({ 
          status: newStatus,
          updated_at: new Date().toISOString()
        })
        .eq('id', personId)

      if (error) throw error
      
      // Refresh list
      loadMissingPersons()
    } catch (error) {
      console.error('Error updating status:', error)
      alert('Failed to update status')
    }
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'MISSING':
        return 'bg-red-100 text-red-800 border-red-200'
      case 'SEARCHING':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200'
      case 'FOUND':
        return 'bg-green-100 text-green-800 border-green-200'
      case 'CLOSED':
        return 'bg-gray-100 text-gray-800 border-gray-200'
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-400">Loading missing persons reports...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-white">Missing Persons Reports</h3>
          <p className="text-slate-400 text-sm">Track and manage missing person cases</p>
        </div>
        <div className="flex gap-3">
          <div className="flex items-center gap-2">
            <Filter size={20} className="text-slate-400" />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="all">All Status</option>
              <option value="MISSING">Missing</option>
              <option value="SEARCHING">Searching</option>
              <option value="FOUND">Found</option>
              <option value="CLOSED">Closed</option>
            </select>
          </div>
          <button className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition">
            <Plus size={20} />
            <span>New Report</span>
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Total Cases</p>
              <p className="text-3xl font-bold text-white">{missingPersons.length}</p>
            </div>
            <UserMinus className="text-primary-500" size={32} />
          </div>
        </div>

        <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Currently Missing</p>
              <p className="text-3xl font-bold text-white">
                {missingPersons.filter(p => p.status === 'MISSING').length}
              </p>
            </div>
            <Search className="text-red-500" size={32} />
          </div>
        </div>

        <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Under Search</p>
              <p className="text-3xl font-bold text-white">
                {missingPersons.filter(p => p.status === 'SEARCHING').length}
              </p>
            </div>
            <Search className="text-yellow-500" size={32} />
          </div>
        </div>

        <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Found</p>
              <p className="text-3xl font-bold text-white">
                {missingPersons.filter(p => p.status === 'FOUND').length}
              </p>
            </div>
            <Eye className="text-green-500" size={32} />
          </div>
        </div>
      </div>

      {/* Missing Persons List */}
      <div className="bg-slate-800 rounded-lg border border-slate-700">
        {missingPersons.length === 0 ? (
          <div className="p-8 text-center text-slate-400">
            <UserMinus size={48} className="mx-auto mb-4 opacity-50" />
            <p>No missing persons reports</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-700">
            {missingPersons.map((person) => (
              <div key={person.id} className="p-4 hover:bg-slate-700/50 transition">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <span className={`px-2 py-1 text-xs font-medium rounded-full border ${getStatusColor(person.status)}`}>
                        {person.status}
                      </span>
                      <span className="text-slate-400 text-sm flex items-center gap-1">
                        <Clock size={14} />
                        {formatDistanceToNow(new Date(person.created_at), { addSuffix: true })}
                      </span>
                    </div>

                    <h4 className="text-white font-medium mb-1">
                      {person.name || 'Unknown Name'}
                    </h4>
                    <p className="text-slate-400 text-sm mb-2">
                      {person.description || 'No description available'}
                    </p>

                    <div className="flex items-center gap-4 text-sm text-slate-400">
                      {person.last_seen_location && (
                        <span className="flex items-center gap-1">
                          <MapPin size={14} />
                          {person.last_seen_location}
                        </span>
                      )}
                      {person.age && (
                        <span>Age: {person.age}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 ml-4">
                    <button
                      onClick={() => setSelectedPerson(person)}
                      className="px-3 py-1 bg-slate-700 hover:bg-slate-600 text-white text-sm rounded transition"
                    >
                      View Details
                    </button>

                    <select
                      value={person.status}
                      onChange={(e) => updateStatus(person.id, e.target.value)}
                      className="px-3 py-1 bg-slate-700 border border-slate-600 rounded text-white text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    >
                      <option value="MISSING">Missing</option>
                      <option value="SEARCHING">Searching</option>
                      <option value="FOUND">Found</option>
                      <option value="CLOSED">Closed</option>
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Details Modal */}
      {selectedPerson && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-slate-800 rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-semibold text-white">Missing Person Details</h3>
              <button
                onClick={() => setSelectedPerson(null)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-slate-400 text-sm">Name</label>
                <p className="text-white">{selectedPerson.name || 'Unknown'}</p>
              </div>

              <div>
                <label className="text-slate-400 text-sm">Description</label>
                <p className="text-white">{selectedPerson.description || 'No description'}</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-slate-400 text-sm">Age</label>
                  <p className="text-white">{selectedPerson.age || 'Unknown'}</p>
                </div>
                <div>
                  <label className="text-slate-400 text-sm">Status</label>
                  <p className="text-white">{selectedPerson.status}</p>
                </div>
              </div>

              <div>
                <label className="text-slate-400 text-sm">Last Seen Location</label>
                <p className="text-white">{selectedPerson.last_seen_location || 'Unknown'}</p>
              </div>

              <div>
                <label className="text-slate-400 text-sm">Last Seen Date</label>
                <p className="text-white">
                  {selectedPerson.last_seen_date 
                    ? new Date(selectedPerson.last_seen_date).toLocaleDateString()
                    : 'Unknown'}
                </p>
              </div>

              <div>
                <label className="text-slate-400 text-sm">Reported By</label>
                <p className="text-white">{selectedPerson.reported_by || 'Unknown'}</p>
              </div>

              <div>
                <label className="text-slate-400 text-sm">Contact Information</label>
                <p className="text-white">{selectedPerson.contact_info || 'Not provided'}</p>
              </div>

              <div className="pt-4 border-t border-slate-700">
                <button
                  onClick={() => setSelectedPerson(null)}
                  className="w-full px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default MissingPersons
