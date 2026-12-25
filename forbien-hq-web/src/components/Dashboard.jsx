import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import { 
  AlertTriangle, 
  MapPin, 
  Users, 
  Activity, 
  LogOut,
  Menu,
  X,
  UserMinus,
  MessageSquare
} from 'lucide-react'
import LiveSOSFeed from './LiveSOSFeed'
import EmergencyMap from './EmergencyMap'
import IncidentStats from './IncidentStats'
import MissingPersons from './MissingPersons'
import EmergencyDetails from './EmergencyDetails'

function Dashboard() {
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [activeTab, setActiveTab] = useState('sos')
  const [selectedEmergency, setSelectedEmergency] = useState(null)
  const [stats, setStats] = useState({
    activeIncidents: 0,
    pendingSOS: 0,
    onlineUsers: 0,
    meshNodes: 0,
  })

  const handleLogout = async () => {
    await supabase.auth.signOut()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-slate-900 flex">
      {/* Sidebar */}
      <aside className={`${sidebarOpen ? 'w-64' : 'w-20'} bg-slate-800 border-r border-slate-700 flex flex-col transition-all duration-300`}>
        <div className="p-4 border-b border-slate-700">
          <div className="flex items-center justify-between">
            <h1 className={`${sidebarOpen ? 'block' : 'hidden'} text-xl font-bold text-white`}>
              ForBien HQ
            </h1>
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="text-slate-400 hover:text-white"
            >
              {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-2">
          <button
            onClick={() => setActiveTab('sos')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition ${
              activeTab === 'sos'
                ? 'bg-primary-600 text-white'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <AlertTriangle size={20} />
            {sidebarOpen && <span>SOS Alerts</span>}
          </button>

          <button
            onClick={() => setActiveTab('map')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition ${
              activeTab === 'map'
                ? 'bg-primary-600 text-white'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <MapPin size={20} />
            {sidebarOpen && <span>Emergency Map</span>}
          </button>

          <button
            onClick={() => setActiveTab('missing')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition ${
              activeTab === 'missing'
                ? 'bg-primary-600 text-white'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <UserMinus size={20} />
            {sidebarOpen && <span>Missing Persons</span>}
          </button>

          <button
            onClick={() => setActiveTab('stats')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition ${
              activeTab === 'stats'
                ? 'bg-primary-600 text-white'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Activity size={20} />
            {sidebarOpen && <span>Statistics</span>}
          </button>
        </nav>

        <div className="p-4 border-t border-slate-700">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-slate-300 hover:bg-slate-700 transition"
          >
            <LogOut size={20} />
            {sidebarOpen && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {/* Header */}
        <header className="bg-slate-800 border-b border-slate-700 px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-white">
                {activeTab === 'sos' && 'Live SOS Feed'}
                {activeTab === 'map' && 'Emergency Map'}
                {activeTab === 'missing' && 'Missing Persons'}
                {activeTab === 'stats' && 'Incident Statistics'}
              </h2>
              <p className="text-slate-400 text-sm">
                Real-time emergency monitoring and response
              </p>
            </div>
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2">
                <Users size={20} className="text-slate-400" />
                <span className="text-slate-300">{stats.onlineUsers} Online</span>
              </div>
              <div className="flex items-center gap-2">
                <Activity size={20} className="text-slate-400" />
                <span className="text-slate-300">{stats.meshNodes} Nodes</span>
              </div>
            </div>
          </div>
        </header>

        {/* Content Area */}
        <div className="flex-1 p-6 overflow-auto">
          {activeTab === 'sos' && (
            <LiveSOSFeed 
              onSelectEmergency={setSelectedEmergency}
              onUpdateStats={setStats}
            />
          )}
          {activeTab === 'map' && (
            <EmergencyMap onSelectEmergency={setSelectedEmergency} />
          )}
          {activeTab === 'missing' && (
            <MissingPersons />
          )}
          {activeTab === 'stats' && (
            <IncidentStats />
          )}
        </div>
      </main>

      {/* Emergency Details Modal */}
      {selectedEmergency && (
        <EmergencyDetails
          emergency={selectedEmergency}
          onClose={() => setSelectedEmergency(null)}
        />
      )}
    </div>
  )
}

export default Dashboard
