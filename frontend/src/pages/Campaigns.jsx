import { useEffect, useState } from 'react'

function campaignDisplayStatus(c) {
  if (c.status === 'sent') return 'sent'
  if (c.scheduled_at) {
    return new Date(c.scheduled_at) > new Date() ? 'scheduled' : 'overdue'
  }
  return 'draft'
}

function Badge({ campaign }) {
  const s = campaignDisplayStatus(campaign)
  const cls = {
    draft:     'bg-gray-800 text-gray-400',
    sent:      'bg-green-900 text-green-300',
    scheduled: 'bg-indigo-900 text-indigo-300',
    overdue:   'bg-orange-900 text-orange-300',
  }[s]
  return <span className={`text-xs px-2 py-0.5 rounded-full ${cls}`}>{s}</span>
}

function Countdown({ scheduledAt }) {
  const diff = new Date(scheduledAt) - new Date()
  if (diff <= 0) return <span className="text-xs text-orange-400">overdue</span>
  const h = Math.floor(diff / 3600000)
  const m = Math.floor((diff % 3600000) / 60000)
  if (h >= 24) return <span className="text-xs text-indigo-400">in {Math.floor(h / 24)}d {h % 24}h</span>
  if (h > 0)   return <span className="text-xs text-indigo-400">in {h}h {m}m</span>
  return <span className="text-xs text-indigo-400">in {m}m</span>
}

// Returns datetime-local min value (now, rounded to next minute)
function nowLocal() {
  const d = new Date(Math.ceil(Date.now() / 60000) * 60000)
  return d.toISOString().slice(0, 16)
}

const emptyForm = { name: '', message_template: '', system_prompt: '', scheduled_at: '', contact_ids: [] }

export default function Campaigns() {
  const [campaigns, setCampaigns]   = useState([])
  const [contacts, setContacts]     = useState([])
  const [showCreate, setShowCreate] = useState(false)
  const [editCampaign, setEditCampaign] = useState(null)
  const [sendModal, setSendModal]   = useState(null)
  const [selectedIds, setSelectedIds] = useState([])
  const [form, setForm]             = useState(emptyForm)
  const [editForm, setEditForm]     = useState(emptyForm)
  const [busy, setBusy]             = useState(false)
  const [msg, setMsg]               = useState('')

  const loadCampaigns = () => fetch('/api/campaigns').then(r => r.json()).then(setCampaigns)
  const loadContacts  = () => fetch('/api/contacts').then(r => r.json()).then(setContacts)

  useEffect(() => { loadCampaigns(); loadContacts() }, [])

  // Re-render countdowns every 30s
  useEffect(() => {
    const id = setInterval(() => setCampaigns(c => [...c]), 30000)
    return () => clearInterval(id)
  }, [])

  const createCampaign = async e => {
    e.preventDefault()
    setBusy(true)
    try {
      const body = { ...form }
      if (!body.scheduled_at) { delete body.scheduled_at; delete body.contact_ids }
      else body.contact_ids = form.contact_ids

      const res = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error((await res.json()).error || res.statusText)
      await loadCampaigns()
      setForm(emptyForm)
      setShowCreate(false)
      setMsg(form.scheduled_at ? 'Campaign scheduled.' : 'Campaign created.')
    } catch (err) {
      setMsg('Error: ' + err.message)
    } finally {
      setBusy(false)
    }
  }

  const saveEdit = async e => {
    e.preventDefault()
    setBusy(true)
    try {
      const body = { ...editForm }
      if (!body.scheduled_at) { delete body.scheduled_at; delete body.contact_ids }

      const res = await fetch(`/api/campaigns/${editCampaign.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error((await res.json()).error || res.statusText)
      await loadCampaigns()
      setEditCampaign(null)
      setMsg('Campaign updated.')
    } catch (err) {
      setMsg('Error: ' + err.message)
    } finally {
      setBusy(false)
    }
  }

  const sendCampaign = async () => {
    if (!selectedIds.length) return
    setBusy(true)
    try {
      const res = await fetch(`/api/campaigns/${sendModal.id}/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contact_ids: selectedIds }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || res.statusText)
      await loadCampaigns()
      setSendModal(null)
      setSelectedIds([])
      setMsg(`Sent to ${data.sent_to} contact(s).`)
    } catch (err) {
      setMsg('Error: ' + err.message)
    } finally {
      setBusy(false)
    }
  }

  const openEdit = c => {
    setEditCampaign(c)
    const scheduled_at = c.scheduled_at ? new Date(c.scheduled_at + 'Z').toISOString().slice(0, 16) : ''
    const contact_ids  = c.scheduled_contact_ids ? JSON.parse(c.scheduled_contact_ids) : []
    setEditForm({ name: c.name, message_template: c.message_template, system_prompt: c.system_prompt || '', scheduled_at, contact_ids })
  }

  const toggleId = (_list, setList, id) =>
    setList(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])

  const selectAll = setList =>
    setList(contacts.filter(c => !c.opted_out).map(c => c.id))

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">Campaigns</h2>
        <button onClick={() => setShowCreate(true)}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-sm rounded-lg transition-colors">
          + New Campaign
        </button>
      </div>

      {msg && (
        <div className="mb-4 px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg text-sm text-gray-300 flex justify-between">
          {msg}
          <button onClick={() => setMsg('')} className="text-gray-500 hover:text-white ml-4">✕</button>
        </div>
      )}

      <div className="bg-gray-900 border border-gray-800 rounded-xl">
        {campaigns.length === 0 ? (
          <div className="p-8 text-center text-gray-500 text-sm">No campaigns yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-500 text-xs border-b border-gray-800">
                <th className="px-5 py-3 text-left font-normal">Name</th>
                <th className="px-5 py-3 text-left font-normal">Status</th>
                <th className="px-5 py-3 text-left font-normal">Scheduled for</th>
                <th className="px-5 py-3 text-left font-normal">Contacts</th>
                <th className="px-5 py-3 text-left font-normal">Replies</th>
                <th className="px-5 py-3 text-left font-normal">Actions</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map(c => (
                <tr key={c.id} className="border-b border-gray-800 last:border-0 hover:bg-gray-800/50">
                  <td className="px-5 py-3 font-medium">{c.name}</td>
                  <td className="px-5 py-3"><Badge campaign={c} /></td>
                  <td className="px-5 py-3">
                    {c.scheduled_at && c.status === 'draft' ? (
                      <div>
                        <p className="text-xs text-gray-300">
                          {new Date(c.scheduled_at + 'Z').toLocaleString()}
                        </p>
                        <Countdown scheduledAt={c.scheduled_at + 'Z'} />
                      </div>
                    ) : c.sent_at ? (
                      <span className="text-xs text-gray-500">
                        {new Date(c.sent_at + 'Z').toLocaleString()}
                      </span>
                    ) : (
                      <span className="text-gray-600">—</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-gray-400">{c.contact_count}</td>
                  <td className="px-5 py-3 text-gray-400">{c.reply_count}</td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(c)} title="Edit"
                        className="p-1.5 rounded-lg text-gray-500 hover:text-indigo-400 hover:bg-indigo-500/10 transition-colors">
                        <IconEdit />
                      </button>
                      <button
                        onClick={() => { setSendModal(c); setSelectedIds([]) }}
                        title={c.status === 'sent' ? 'Resend' : 'Send now'}
                        className={`p-1.5 rounded-lg transition-colors ${
                          c.status === 'sent'
                            ? 'text-gray-500 hover:text-green-400 hover:bg-green-500/10'
                            : 'text-gray-500 hover:text-indigo-400 hover:bg-indigo-500/10'
                        }`}>
                        {c.status === 'sent' ? <IconResend /> : <IconSend />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showCreate && (
        <Modal title="New Campaign" onClose={() => setShowCreate(false)}>
          <CampaignForm
            form={form} setForm={setForm}
            contacts={contacts} busy={busy}
            onSubmit={createCampaign}
            submitLabel={form.scheduled_at ? 'Schedule Campaign' : 'Create Campaign'}
            onCancel={() => setShowCreate(false)}
          />
        </Modal>
      )}

      {editCampaign && (
        <Modal title={`Edit "${editCampaign.name}"`} onClose={() => setEditCampaign(null)}>
          <CampaignForm
            form={editForm} setForm={setEditForm}
            contacts={contacts} busy={busy}
            onSubmit={saveEdit}
            submitLabel="Save Changes"
            onCancel={() => setEditCampaign(null)}
          />
        </Modal>
      )}

      {sendModal && (
        <Modal
          title={sendModal.status === 'sent' ? `Resend "${sendModal.name}"` : `Send "${sendModal.name}"`}
          onClose={() => setSendModal(null)}>
          {sendModal.status === 'sent' && (
            <p className="text-xs text-yellow-500 mb-3">
              Already sent — contacts will receive another message.
            </p>
          )}
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs text-gray-500">{selectedIds.length} selected</span>
            <button onClick={() => selectAll(setSelectedIds)} className="text-xs text-indigo-400 hover:text-indigo-300">
              Select all
            </button>
          </div>
          <ContactPicker contacts={contacts} selectedIds={selectedIds}
            onChange={id => toggleId(selectedIds, setSelectedIds, id)} />
          <div className="flex gap-3 mt-4">
            <button onClick={sendCampaign} disabled={busy || !selectedIds.length}
              className={btnPrimary + ' disabled:opacity-40 disabled:cursor-not-allowed'}>
              {busy ? 'Sending…' : `${sendModal.status === 'sent' ? 'Resend' : 'Send'} to ${selectedIds.length}`}
            </button>
            <button onClick={() => setSendModal(null)} className={btnSecondary}>Cancel</button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function CampaignForm({ form, setForm, contacts, busy, onSubmit, submitLabel, onCancel }) {
  const scheduled = !!form.scheduled_at

  const toggleContact = id =>
    setForm(f => ({
      ...f,
      contact_ids: f.contact_ids.includes(id)
        ? f.contact_ids.filter(x => x !== id)
        : [...f.contact_ids, id],
    }))

  const selectAll = () =>
    setForm(f => ({ ...f, contact_ids: contacts.filter(c => !c.opted_out).map(c => c.id) }))

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Campaign name" required>
        <input className={inp} value={form.name} required
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
          placeholder="Summer Promo" />
      </Field>

      <Field label="Message template" required>
        <textarea className={inp + ' resize-none h-20'} value={form.message_template} required
          onChange={e => setForm(f => ({ ...f, message_template: e.target.value }))}
          placeholder="Hi {{name}}, we have a special offer…" />
        <p className="text-xs text-gray-500 mt-1">Use {'{{name}}'} for personalization.</p>
      </Field>

      <Field label="AI system prompt (optional)">
        <textarea className={inp + ' resize-none h-16'} value={form.system_prompt}
          onChange={e => setForm(f => ({ ...f, system_prompt: e.target.value }))}
          placeholder="You are a helpful assistant…" />
      </Field>

      {/* Schedule toggle */}
      <div className="flex items-center gap-3 pt-1">
        <button type="button"
          onClick={() => setForm(f => ({ ...f, scheduled_at: f.scheduled_at ? '' : nowLocal(), contact_ids: [] }))}
          className={`relative w-9 h-5 rounded-full transition-colors ${scheduled ? 'bg-indigo-600' : 'bg-gray-700'}`}>
          <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${scheduled ? 'left-[18px]' : 'left-0.5'}`} />
        </button>
        <span className="text-sm text-gray-300">Schedule send</span>
      </div>

      {scheduled && (
        <>
          <Field label="Send at" required>
            <input type="datetime-local" className={inp}
              value={form.scheduled_at}
              min={nowLocal()}
              onChange={e => setForm(f => ({ ...f, scheduled_at: e.target.value }))}
              required />
          </Field>

          <Field label={`Recipients (${form.contact_ids.length} selected)`} required>
            <div className="flex justify-end mb-1">
              <button type="button" onClick={selectAll}
                className="text-xs text-indigo-400 hover:text-indigo-300">Select all</button>
            </div>
            <ContactPicker contacts={contacts} selectedIds={form.contact_ids} onChange={toggleContact} />
          </Field>
        </>
      )}

      <div className="flex gap-3 pt-2">
        <button type="submit" disabled={busy || (scheduled && !form.contact_ids.length)}
          className={btnPrimary + ' disabled:opacity-40'}>
          {busy ? 'Saving…' : submitLabel}
        </button>
        <button type="button" onClick={onCancel} className={btnSecondary}>Cancel</button>
      </div>
    </form>
  )
}

function ContactPicker({ contacts, selectedIds, onChange }) {
  const active = contacts.filter(c => !c.opted_out)
  return (
    <div className="max-h-48 overflow-y-auto border border-gray-800 rounded-lg p-2 space-y-0.5">
      {active.length === 0
        ? <p className="text-xs text-gray-500 px-2 py-1">No active contacts.</p>
        : active.map(c => (
          <label key={c.id} className="flex items-center gap-3 px-2 py-1.5 rounded hover:bg-gray-800 cursor-pointer text-sm">
            <input type="checkbox" checked={selectedIds.includes(c.id)}
              onChange={() => onChange(c.id)} className="accent-indigo-500" />
            <span className="font-medium">{c.name || c.phone_number}</span>
            {c.name && <span className="text-gray-500 text-xs">{c.phone_number}</span>}
          </label>
        ))
      }
    </div>
  )
}

function Modal({ title, children, onClose }) {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-xl w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800 sticky top-0 bg-gray-900">
          <h3 className="font-semibold">{title}</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-white">✕</button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  )
}

function Field({ label, required, children }) {
  return (
    <div>
      <label className="block text-sm text-gray-400 mb-1">
        {label}{required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      {children}
    </div>
  )
}

function IconEdit() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  )
}
function IconSend() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  )
}
function IconResend() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 .49-3.96" />
    </svg>
  )
}

const inp       = 'w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-indigo-500'
const btnPrimary   = 'px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-sm rounded-lg transition-colors'
const btnSecondary = 'px-4 py-2 bg-gray-800 hover:bg-gray-700 text-sm rounded-lg transition-colors text-gray-300'
