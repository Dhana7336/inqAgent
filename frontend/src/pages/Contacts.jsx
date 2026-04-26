import { useEffect, useState } from 'react'

export default function Contacts() {
  const [contacts, setContacts] = useState([])
  const [showAdd, setShowAdd] = useState(false)
  const [editContact, setEditContact] = useState(null)
  const [form, setForm] = useState({ phone_number: '', name: '' })
  const [editForm, setEditForm] = useState({ phone_number: '', name: '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [search, setSearch] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(null)

  const load = () =>
    fetch('/api/contacts').then(r => r.json()).then(setContacts)

  useEffect(() => { load() }, [])

  const addContact = async e => {
    e.preventDefault()
    setBusy(true)
    try {
      const res = await fetch('/api/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (!res.ok) throw new Error(await res.text())
      await load()
      setForm({ phone_number: '', name: '' })
      setShowAdd(false)
      setMsg('Contact added.')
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
      const res = await fetch(`/api/contacts/${editContact.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm),
      })
      if (!res.ok) throw new Error(await res.text())
      await load()
      setEditContact(null)
      setMsg('Contact updated.')
    } catch (err) {
      setMsg('Error: ' + err.message)
    } finally {
      setBusy(false)
    }
  }

  const deleteContact = async id => {
    setBusy(true)
    try {
      const res = await fetch(`/api/contacts/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error(await res.text())
      await load()
      setConfirmDelete(null)
      setMsg('Contact deleted.')
    } catch (err) {
      setMsg('Error: ' + err.message)
    } finally {
      setBusy(false)
    }
  }

  const openEdit = c => {
    setEditContact(c)
    setEditForm({ phone_number: c.phone_number, name: c.name || '' })
  }

  const importCSV = e => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async ev => {
      const lines = ev.target.result.trim().split('\n')
      const headers = lines[0].split(',').map(h => h.trim().toLowerCase())
      const phoneIdx = headers.findIndex(h => h.includes('phone'))
      const nameIdx = headers.findIndex(h => h.includes('name'))
      if (phoneIdx === -1) { setMsg('CSV must have a "phone" column.'); return }

      const rows = lines.slice(1).map(line => {
        const cols = line.split(',').map(c => c.trim().replace(/^"|"$/g, ''))
        return {
          phone_number: cols[phoneIdx],
          name: nameIdx !== -1 ? cols[nameIdx] : undefined,
        }
      }).filter(r => r.phone_number)

      setBusy(true)
      try {
        const res = await fetch('/api/contacts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(rows),
        })
        const created = await res.json()
        await load()
        setMsg(`Imported ${created.length} contact(s).`)
      } catch (err) {
        setMsg('Import error: ' + err.message)
      } finally {
        setBusy(false)
        e.target.value = ''
      }
    }
    reader.readAsText(file)
  }

  const optOut = async id => {
    await fetch(`/api/contacts/${id}/optout`, { method: 'POST' })
    load()
  }

  const visible = contacts.filter(c => {
    const q = search.toLowerCase()
    return !q || c.phone_number.includes(q) || (c.name || '').toLowerCase().includes(q)
  })

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">
          Contacts <span className="text-gray-500 text-base font-normal">({contacts.length})</span>
        </h2>
        <div className="flex gap-2">
          <label className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-sm rounded-lg transition-colors cursor-pointer text-gray-300">
            ↑ Import CSV
            <input type="file" accept=".csv" onChange={importCSV} className="hidden" />
          </label>
          <button
            onClick={() => setShowAdd(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-sm rounded-lg transition-colors"
          >
            + Add Contact
          </button>
        </div>
      </div>

      {msg && (
        <div className="mb-4 px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg text-sm text-gray-300 flex justify-between">
          {msg}
          <button onClick={() => setMsg('')} className="text-gray-500 hover:text-white ml-4">✕</button>
        </div>
      )}

      <div className="mb-4">
        <input
          className="w-full max-w-sm bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-indigo-500"
          placeholder="Search by name or phone…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-xl">
        {visible.length === 0 ? (
          <div className="p-8 text-center text-gray-500 text-sm">
            {search ? 'No contacts match your search.' : 'No contacts yet. Add one or import a CSV.'}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-500 text-xs border-b border-gray-800">
                <th className="px-5 py-3 text-left font-normal">Name</th>
                <th className="px-5 py-3 text-left font-normal">Phone</th>
                <th className="px-5 py-3 text-left font-normal">Status</th>
                <th className="px-5 py-3 text-left font-normal">Added</th>
                <th className="px-5 py-3 text-left font-normal">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(c => (
                <tr key={c.id} className="border-b border-gray-800 last:border-0 hover:bg-gray-800/50">
                  <td className="px-5 py-3 font-medium">{c.name || <span className="text-gray-500">—</span>}</td>
                  <td className="px-5 py-3 text-gray-300">{c.phone_number}</td>
                  <td className="px-5 py-3">
                    {c.opted_out ? (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-red-900 text-red-300">opted out</span>
                    ) : (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-green-900 text-green-300">active</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-gray-500 text-xs">
                    {new Date(c.created_at + 'Z').toLocaleDateString()}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEdit(c)}
                        title="Edit contact"
                        className="p-1.5 rounded-lg text-gray-500 hover:text-indigo-400 hover:bg-indigo-500/10 transition-colors"
                      >
                        <IconEdit />
                      </button>
                      {!c.opted_out && (
                        <button
                          onClick={() => optOut(c.id)}
                          title="Opt out"
                          className="p-1.5 rounded-lg text-gray-500 hover:text-yellow-400 hover:bg-yellow-500/10 transition-colors"
                        >
                          <IconOptOut />
                        </button>
                      )}
                      <button
                        onClick={() => setConfirmDelete(c)}
                        title="Delete contact"
                        className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        <IconTrash />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Add contact modal */}
      {showAdd && (
        <Modal title="Add Contact" onClose={() => setShowAdd(false)}>
          <form onSubmit={addContact} className="space-y-4">
            <Field label="Phone number" required>
              <input
                className={inp}
                placeholder="+14155551234"
                value={form.phone_number}
                onChange={e => setForm(f => ({ ...f, phone_number: e.target.value }))}
                required
              />
            </Field>
            <Field label="Name (optional)">
              <input
                className={inp}
                placeholder="Jane Smith"
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              />
            </Field>
            <div className="flex gap-3 pt-1">
              <button type="submit" disabled={busy} className={btnPrimary}>
                {busy ? 'Adding…' : 'Add Contact'}
              </button>
              <button type="button" onClick={() => setShowAdd(false)} className={btnSecondary}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit contact modal */}
      {editContact && (
        <Modal title="Edit Contact" onClose={() => setEditContact(null)}>
          <form onSubmit={saveEdit} className="space-y-4">
            <Field label="Phone number" required>
              <input
                className={inp}
                value={editForm.phone_number}
                onChange={e => setEditForm(f => ({ ...f, phone_number: e.target.value }))}
                required
              />
            </Field>
            <Field label="Name">
              <input
                className={inp}
                placeholder="Jane Smith"
                value={editForm.name}
                onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))}
              />
            </Field>
            <div className="flex gap-3 pt-1">
              <button type="submit" disabled={busy} className={btnPrimary}>
                {busy ? 'Saving…' : 'Save Changes'}
              </button>
              <button type="button" onClick={() => setEditContact(null)} className={btnSecondary}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete confirmation modal */}
      {confirmDelete && (
        <Modal title="Delete Contact" onClose={() => setConfirmDelete(null)}>
          <p className="text-sm text-gray-300 mb-2">
            Are you sure you want to delete <span className="font-semibold text-white">{confirmDelete.name || confirmDelete.phone_number}</span>?
          </p>
          <p className="text-xs text-gray-500 mb-5">This cannot be undone. Existing conversations will remain.</p>
          <div className="flex gap-3">
            <button
              onClick={() => deleteContact(confirmDelete.id)}
              disabled={busy}
              className="px-4 py-2 bg-red-700 hover:bg-red-600 disabled:opacity-40 text-sm rounded-lg transition-colors"
            >
              {busy ? 'Deleting…' : 'Delete'}
            </button>
            <button onClick={() => setConfirmDelete(null)} className={btnSecondary}>
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function Modal({ title, children, onClose }) {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-xl w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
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

const inp = 'w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-indigo-500'
const btnPrimary = 'px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-sm rounded-lg transition-colors'
const btnSecondary = 'px-4 py-2 bg-gray-800 hover:bg-gray-700 text-sm rounded-lg transition-colors text-gray-300'

function IconEdit() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  )
}

function IconTrash() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  )
}

function IconOptOut() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
    </svg>
  )
}
