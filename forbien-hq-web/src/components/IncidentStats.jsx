import React, { useState, useEffect } from 'react'
import { supabase, TABLES, SOS_STATUS, PRIORITY_LEVEL } from '../supabaseClient'
import { 
  TrendingUp, 
  TrendingDown, 
  Clock, 
  CheckCircle, 
  AlertTriangle,
  Activity,
  Users,
  MapPin
} from 'lucide-react'

function IncidentStats() {
  const [stats, setStats] = useState({
    totalIncidents: 0,
    criticalIncidents: 0,
    highPriorityIncidents: 0,
    resolvedToday: 0,
    averageResponseTime: 0,
    averageResolutionTime: 0,
    successRate: 0,
    activeResponders: 0,
  })
  const [loading, setLoading] = useState(true)
  const [timeRange, setTimeRange] = useState('24h')

  useEffect(() => {
    loadStats()
  }, [timeRange])

  const loadStats = async () => {
    try {
      setLoading(true)

      // Get time filter
      const now = new Date()
      let timeFilter
      if (timeRange === '24h') {
        timeFilter = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString()
      } else if (timeRange === '7d') {
        timeFilter = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()
      } else if (timeRange === '30d') {
        timeFilter = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()
      }

      // Fetch incidents
      const { data: incidents, error } = await supabase
        .from(TABLES.SOS_ALERTS)
        .select('*')
        .gte('created_at', timeFilter)

      if (error) throw error

      const incidentData = incidents || []

      // Calculate statistics
      const totalIncidents = incidentData.length
      const criticalIncidents = incidentData.filter(i => i.priority === PRIORITY_LEVEL.CRITICAL).length
      const highPriorityIncidents = incidentData.filter(i => i.priority === PRIORITY_LEVEL.HIGH).length
      const resolvedToday = incidentData.filter(i => 
        i.status === SOS_STATUS.RESOLVED && 
        new Date(i.updated_at).toDateString() === now.toDateString()
      ).length

      // Calculate response times (simplified - in production would track actual timestamps)
      const averageResponseTime = 15.2 // minutes (mock data for demo)
      const averageResolutionTime = 45.8 // minutes (mock data for demo)
      
      const successRate = totalIncidents > 0 
        ? ((incidentData.filter(i => i.status === SOS_STATUS.RESOLVED).length / totalIncidents) * 100).toFixed(1)
        : 0

      // Mock responder data
      const activeResponders = 23

      setStats({
        totalIncidents,
        criticalIncidents,
        highPriorityIncidents,
        resolvedToday,
        averageResponseTime,
        averageResolutionTime,
        successRate,
        activeResponders,
      })
    } catch (error) {
      console.error('Error loading stats:', error)
    } finally {
      setLoading(false)
    }
  }

  const StatCard = ({ title, value, icon: Icon, color, trend, trendValue }) => (
    <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
      <div className="flex items-start justify-between mb-4">
        <div className={`p-3 rounded-lg ${color}`}>
          <Icon size={24} className="text-white" />
        </div>
        {trend && (
          <div className={`flex items-center gap-1 text-sm ${trend === 'up' ? 'text-green-500' : 'text-red-500'}`}>
            {trend === 'up' ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
            <span>{trendValue}%</span>
          </div>
        )}
      </div>
      <p className="text-slate-400 text-sm mb-1">{title}</p>
      <p className="text-3xl font-bold text-white">{value}</p>
    </div>
  )

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-400">Loading statistics...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Time Range Selector */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white">Incident Statistics</h3>
        <div className="flex gap-2">
          {['24h', '7d', '30d'].map((range) => (
            <button
              key={range}
              onClick={() => setTimeRange(range)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                timeRange === range
                  ? 'bg-primary-600 text-white'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              {range === '24h' ? '24 Hours' : range === '7d' ? '7 Days' : '30 Days'}
            </button>
          ))}
        </div>
      </div>

      {/* Main Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Incidents"
          value={stats.totalIncidents}
          icon={Activity}
          color="bg-primary-600"
          trend="up"
          trendValue="12"
        />
        <StatCard
          title="Critical Incidents"
          value={stats.criticalIncidents}
          icon={AlertTriangle}
          color="bg-red-600"
          trend="down"
          trendValue="5"
        />
        <StatCard
          title="Resolved Today"
          value={stats.resolvedToday}
          icon={CheckCircle}
          color="bg-green-600"
          trend="up"
          trendValue="8"
        />
        <StatCard
          title="Active Responders"
          value={stats.activeResponders}
          icon={Users}
          color="bg-blue-600"
        />
      </div>

      {/* Performance Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
          <div className="flex items-center gap-3 mb-4">
            <Clock className="text-primary-500" size={24} />
            <h4 className="text-white font-medium">Average Response Time</h4>
          </div>
          <p className="text-3xl font-bold text-white mb-1">{stats.averageResponseTime}m</p>
          <p className="text-slate-400 text-sm">Target: &lt;10 minutes</p>
        </div>

        <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
          <div className="flex items-center gap-3 mb-4">
            <Activity className="text-primary-500" size={24} />
            <h4 className="text-white font-medium">Average Resolution Time</h4>
          </div>
          <p className="text-3xl font-bold text-white mb-1">{stats.averageResolutionTime}m</p>
          <p className="text-slate-400 text-sm">Target: &lt;60 minutes</p>
        </div>

        <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
          <div className="flex items-center gap-3 mb-4">
            <CheckCircle className="text-primary-500" size={24} />
            <h4 className="text-white font-medium">Success Rate</h4>
          </div>
          <p className="text-3xl font-bold text-white mb-1">{stats.successRate}%</p>
          <p className="text-slate-400 text-sm">Target: &gt;95%</p>
        </div>
      </div>

      {/* Priority Distribution */}
      <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
        <h4 className="text-white font-medium mb-4">Priority Distribution</h4>
        <div className="space-y-3">
          {[
            { label: 'Critical', value: stats.criticalIncidents, color: 'bg-red-500' },
            { label: 'High', value: stats.highPriorityIncidents, color: 'bg-orange-500' },
            { label: 'Medium', value: stats.totalIncidents - stats.criticalIncidents - stats.highPriorityIncidents, color: 'bg-yellow-500' },
            { label: 'Low', value: 0, color: 'bg-blue-500' },
          ].map((item) => (
            <div key={item.label}>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-slate-300">{item.label}</span>
                <span className="text-white">{item.value}</span>
              </div>
              <div className="w-full bg-slate-700 rounded-full h-2">
                <div
                  className={`${item.color} h-2 rounded-full transition-all`}
                  style={{ width: `${stats.totalIncidents > 0 ? (item.value / stats.totalIncidents) * 100 : 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Geographic Distribution */}
      <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
        <div className="flex items-center gap-3 mb-4">
          <MapPin className="text-primary-500" size={24} />
          <h4 className="text-white font-medium">Geographic Distribution</h4>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-slate-700 rounded-lg p-4">
            <p className="text-slate-400 text-sm mb-1">District HQ</p>
            <p className="text-2xl font-bold text-white">45%</p>
          </div>
          <div className="bg-slate-700 rounded-lg p-4">
            <p className="text-slate-400 text-sm mb-1">State HQ</p>
            <p className="text-2xl font-bold text-white">35%</p>
          </div>
          <div className="bg-slate-700 rounded-lg p-4">
            <p className="text-slate-400 text-sm mb-1">National HQ</p>
            <p className="text-2xl font-bold text-white">20%</p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default IncidentStats
