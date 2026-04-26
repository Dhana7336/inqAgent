import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

function StatCard({ label, value, color = 'text-white' }) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
      <p className="text-sm text-gray-400">{label}</p>
      <p className={`text-3xl font-bold mt-1 ${color}`}>{value ?? '—'}</p>
    </div>
  )
}

const STATUS_COLORS = {
  ai: 'bg-indigo-900 text-indigo-300',
  human: 'bg-yellow-900 text-yellow-300',
  pending: 'bg-orange-900 text-orange-300',
  closed: 'bg-gray-800 text-gray-400',
}

export default function Dashboard() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  const load = () =>
    fetch('/api/dashboard')
      .then(r => r.json())
      .then(setData)
      .catch(() => setError('Could not reach backend'))

  useEffect(() => {
    load()
    const id = setInterval(load, 15000)
    return () => clearInterval(id)
  }, [])

  if (error) return (
    <div className="p-8 text-red-400">{error}</div>
  )

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">Dashboard</h2>
        <button onClick={load} className="text-xs text-gray-500 hover:text-gray-300 transition-colors">
          ↻ Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
        <StatCard label="Sent today" value={data?.total_sent_today} />
        <StatCard label="Active (AI)" value={data?.active_conversations} color="text-indigo-400" />
        <StatCard label="Human owned" value={data?.human_owned} color="text-yellow-400" />
        <StatCard label="Flagged" value={data?.flagged} color="text-orange-400" />
        <StatCard label="AI messages" value={data?.ai_messages} color="text-green-400" />
        <StatCard label="Human messages" value={data?.human_messages} color="text-blue-400" />
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-xl">
        <div className="px-5 py-4 border-b border-gray-800">
          <h3 className="font-medium text-sm">Recent Conversations</h3>
        </div>
        {!data ? (
          <div className="p-6 text-sm text-gray-500">Loading…</div>
        ) : data.recent_conversations.length === 0 ? (
          <div className="p-6 text-sm text-gray-500">No conversations yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-500 text-xs border-b border-gray-800">
                <th className="px-5 py-2 text-left font-normal">Contact</th>
                <th className="px-5 py-2 text-left font-normal">Campaign</th>
                <th className="px-5 py-2 text-left font-normal">Status</th>
                <th className="px-5 py-2 text-left font-normal">Last message</th>
                <th className="px-5 py-2 text-left font-normal" />
              </tr>
            </thead>
            <tbody>
              {data.recent_conversations.map(c => (
                <tr key={c.id} className="border-b border-gray-800 last:border-0 hover:bg-gray-800/50">
                  <td className="px-5 py-3">
                    <p className="font-medium">{c.contact_name || c.phone_number}</p>
                    <p className="text-xs text-gray-500">{c.phone_number}</p>
                  </td>
                  <td className="px-5 py-3 text-gray-400">{c.campaign_name}</td>
                  <td className="px-5 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_COLORS[c.status] || 'bg-gray-800 text-gray-400'}`}>
                      {c.status}
                    </span>
                    {c.flagged ? <span className="ml-1 text-xs text-orange-400">⚑</span> : null}
                  </td>
                  <td className="px-5 py-3 text-gray-500 text-xs">
                    {c.last_message_at ? new Date(c.last_message_at + 'Z').toLocaleString() : '—'}
                  </td>
                  <td className="px-5 py-3">
                    <Link to="/conversations" className="text-xs text-indigo-400 hover:text-indigo-300">
                      View →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
