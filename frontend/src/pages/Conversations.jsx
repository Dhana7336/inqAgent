import { useEffect, useRef, useState } from 'react'

const STATUS_COLORS = {
  ai: 'bg-indigo-900 text-indigo-300',
  human: 'bg-yellow-900 text-yellow-300',
  pending: 'bg-orange-900 text-orange-300',
  closed: 'bg-gray-800 text-gray-400',
}

export default function Conversations() {
  const [conversations, setConversations] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [detail, setDetail] = useState(null)
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState('all')
  const bottomRef = useRef(null)

  const loadList = () =>
    fetch('/api/conversations').then(r => r.json()).then(setConversations)

  const loadDetail = id =>
    fetch(`/api/conversations/${id}`).then(r => r.json()).then(d => {
      setDetail(d)
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50)
    })

  useEffect(() => {
    loadList()
    const id = setInterval(loadList, 8000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (!activeId) return
    loadDetail(activeId)
    const id = setInterval(() => loadDetail(activeId), 5000)
    return () => clearInterval(id)
  }, [activeId])

  const takeover = async () => {
    await fetch(`/api/conversations/${activeId}/takeover`, { method: 'POST' })
    loadDetail(activeId)
    loadList()
  }

  const release = async () => {
    await fetch(`/api/conversations/${activeId}/release`, { method: 'POST' })
    loadDetail(activeId)
    loadList()
  }

  const sendReply = async e => {
    e.preventDefault()
    if (!reply.trim()) return
    setBusy(true)
    try {
      await fetch(`/api/conversations/${activeId}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: reply.trim() }),
      })
      setReply('')
      loadDetail(activeId)
    } finally {
      setBusy(false)
    }
  }

  const filtered = conversations.filter(c => {
    if (filter === 'flagged') return c.flagged
    if (filter === 'human') return c.status === 'human'
    if (filter === 'pending') return c.status === 'pending'
    return true
  })

  return (
    <div className="flex h-full">
      {/* Left pane */}
      <div className="w-80 flex-shrink-0 border-r border-gray-800 flex flex-col bg-gray-900">
        <div className="px-4 py-4 border-b border-gray-800">
          <h2 className="font-semibold text-sm mb-3">Conversations</h2>
          <div className="flex gap-1 flex-wrap">
            {['all', 'pending', 'human', 'flagged'].map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`text-xs px-2 py-1 rounded transition-colors ${
                  filter === f ? 'bg-indigo-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {filtered.length === 0 && (
            <p className="p-4 text-sm text-gray-500">No conversations.</p>
          )}
          {filtered.map(c => (
            <button
              key={c.id}
              onClick={() => setActiveId(c.id)}
              className={`w-full text-left px-4 py-3 border-b border-gray-800 hover:bg-gray-800 transition-colors ${
                activeId === c.id ? 'bg-gray-800' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{c.contact_name || c.phone_number}</p>
                  <p className="text-xs text-gray-500 truncate">{c.last_message || c.campaign_name}</p>
                </div>
                <div className="flex flex-col items-end gap-1 flex-shrink-0">
                  <span className={`text-xs px-1.5 py-0.5 rounded ${STATUS_COLORS[c.status]}`}>
                    {c.status}
                  </span>
                  {c.flagged ? <span className="text-xs text-orange-400">⚑</span> : null}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Right pane */}
      <div className="flex-1 flex flex-col min-w-0">
        {!activeId ? (
          <div className="flex-1 flex items-center justify-center text-gray-500 text-sm">
            Select a conversation
          </div>
        ) : !detail ? (
          <div className="flex-1 flex items-center justify-center text-gray-500 text-sm">Loading…</div>
        ) : (
          <>
            {/* Header */}
            <div className="px-6 py-4 border-b border-gray-800 bg-gray-900 flex items-center justify-between">
              <div>
                <p className="font-semibold">{detail.contact_name || detail.phone_number}</p>
                <p className="text-xs text-gray-500">{detail.phone_number} · {detail.campaign_name}</p>
              </div>
              <div className="flex gap-2">
                {detail.status !== 'human' && (
                  <button onClick={takeover} className="text-xs px-3 py-1.5 bg-yellow-700 hover:bg-yellow-600 rounded-lg transition-colors">
                    Take over
                  </button>
                )}
                {detail.status === 'human' && (
                  <button onClick={release} className="text-xs px-3 py-1.5 bg-indigo-700 hover:bg-indigo-600 rounded-lg transition-colors">
                    Release to AI
                  </button>
                )}
                <span className={`text-xs px-2 py-1.5 rounded-lg ${STATUS_COLORS[detail.status]}`}>
                  {detail.status}
                  {detail.flagged ? ' ⚑' : ''}
                </span>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {detail.messages.map(m => (
                <div
                  key={m.id}
                  className={`flex ${m.direction === 'outbound' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-sm px-4 py-2.5 rounded-2xl text-sm ${
                      m.direction === 'outbound'
                        ? m.sender === 'human'
                          ? 'bg-yellow-700 text-white rounded-br-sm'
                          : m.sender === 'ai'
                          ? 'bg-indigo-700 text-white rounded-br-sm'
                          : 'bg-gray-700 text-white rounded-br-sm'
                        : 'bg-gray-800 text-white rounded-bl-sm'
                    }`}
                  >
                    <p>{m.body}</p>
                    <p className="text-xs opacity-50 mt-1">
                      {m.sender} · {new Date(m.sent_at + 'Z').toLocaleTimeString()}
                      {m.ai_confidence != null && ` · ${Math.round(m.ai_confidence * 100)}%`}
                    </p>
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            {/* Reply box */}
            {detail.status === 'human' ? (
              <form onSubmit={sendReply} className="px-6 py-4 border-t border-gray-800 bg-gray-900 flex gap-3">
                <input
                  className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-indigo-500"
                  placeholder="Type a reply…"
                  value={reply}
                  onChange={e => setReply(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={busy || !reply.trim()}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-sm rounded-lg transition-colors"
                >
                  Send
                </button>
              </form>
            ) : (
              <div className="px-6 py-4 border-t border-gray-800 bg-gray-900 text-center text-xs text-gray-500">
                AI is managing this conversation · click <em>Take over</em> to reply manually
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
