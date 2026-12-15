import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Check,
  CircleCheck,
  CircleHelp,
  CircleX,
  Clock3,
  Pencil,
  Gauge,
  HeartPulse,
  History,
  LoaderCircle,
  Plus,
  RefreshCw,
  Save,
  Server,
  Trash2,
  X,
} from 'lucide-react'
import {
  checkAllMonitors,
  checkMonitor,
  createMonitor,
  deleteMonitor,
  getApiErrorMessage,
  getMonitorLogs,
  getMonitors,
  updateMonitor,
} from './services/api'

const emptySummary = { total: 0, healthy: 0, healthyPercent: 0, avgLatencyMs: 0 }

function errorMessage(error) {
  return getApiErrorMessage(error)
}

function formatLatency(value) {
  if (!Number.isFinite(value)) return 'No data'
  return `${Math.round(value)} ms`
}

function formatTimestamp(value) {
  if (!value) return 'Never checked'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Unknown time'
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function StatusBadge({ status }) {
  const icons = {
    PENDING: CircleHelp,
    HEALTHY: CircleCheck,
    DEGRADED: AlertTriangle,
    DOWN: CircleX,
  }
  const Icon = icons[status] || CircleHelp

  return (
    <span className={`status-badge status-${String(status || 'PENDING').toLowerCase()}`}>
      <Icon size={13} aria-hidden="true" />
      {status || 'PENDING'}
    </span>
  )
}

function App() {
  const [monitors, setMonitors] = useState([])
  const [summary, setSummary] = useState(emptySummary)
  const [selectedMonitorId, setSelectedMonitorId] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [pageError, setPageError] = useState('')
  const [formError, setFormError] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [checkingIds, setCheckingIds] = useState([])
  const [deletingIds, setDeletingIds] = useState([])
  const [logsRefresh, setLogsRefresh] = useState(0)
  const [logsState, setLogsState] = useState({ key: '', logs: [], error: '' })
  const [form, setForm] = useState({ name: '', url: '', expectedStatus: '200' })
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [isCheckingAll, setIsCheckingAll] = useState(false)
  const [editingMonitor, setEditingMonitor] = useState(null)
  const [editForm, setEditForm] = useState({ name: '', url: '', expectedStatus: '200' })
  const [editError, setEditError] = useState('')
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const createRequestInFlight = useRef(false)
  const editRequestInFlight = useRef(false)
  const checkAllRequestInFlight = useRef(false)
  const activeMonitorActions = useRef(new Set())
  const selectedMonitor = monitors.find((monitor) => monitor._id === selectedMonitorId)
  const logsKey = `${selectedMonitorId}:${logsRefresh}`
  const isLoadingLogs = Boolean(selectedMonitorId && logsState.key !== logsKey)

  function applyMonitorData(payload) {
    const nextMonitors = Array.isArray(payload.monitors) ? payload.monitors : []
    setMonitors(nextMonitors)
    setSummary(payload.summary || emptySummary)
    setSelectedMonitorId((currentId) => (
      nextMonitors.some((monitor) => monitor._id === currentId)
        ? currentId
        : nextMonitors[0]?._id || ''
    ))
  }

  useEffect(() => {
    let isCurrent = true
    getMonitors()
      .then((payload) => {
        if (isCurrent) applyMonitorData(payload)
      })
      .catch((error) => {
        if (isCurrent) setPageError(errorMessage(error))
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false)
      })

    return () => {
      isCurrent = false
    }
  }, [])

  useEffect(() => {
    if (!selectedMonitorId) return undefined

    let isCurrent = true
    getMonitorLogs(selectedMonitorId)
      .then((logs) => {
        if (isCurrent) setLogsState({ key: logsKey, logs: Array.isArray(logs) ? logs : [], error: '' })
      })
      .catch((error) => {
        if (isCurrent) setLogsState({ key: logsKey, logs: [], error: errorMessage(error) })
      })

    return () => {
      isCurrent = false
    }
  }, [selectedMonitorId, logsRefresh, logsKey])

  async function refreshMonitors() {
    setIsRefreshing(true)
    setPageError('')
    try {
      applyMonitorData(await getMonitors())
    } catch (error) {
      setPageError(errorMessage(error))
    } finally {
      setIsRefreshing(false)
    }
  }

  function updateForm(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  async function submitMonitor(event) {
    event.preventDefault()
    if (createRequestInFlight.current) return

    const name = form.name.trim()
    const url = form.url.trim()
    const expectedStatus = Number(form.expectedStatus)

    if (!name) {
      setFormError('Enter a service name.')
      return
    }
    if (name.length > 80) {
      setFormError('Service names must be 80 characters or fewer.')
      return
    }
    try {
      const parsedUrl = new URL(url)
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error()
    } catch {
      setFormError('Enter a valid HTTP or HTTPS URL.')
      return
    }
    if (!Number.isInteger(expectedStatus) || expectedStatus < 100 || expectedStatus > 599) {
      setFormError('Expected status must be a whole number from 100 to 599.')
      return
    }

    setFormError('')
    createRequestInFlight.current = true
    setIsCreating(true)
    try {
      const created = await createMonitor({ name, url, expectedStatus })
      await refreshMonitors()
      setSelectedMonitorId(created._id)
      setForm({ name: '', url: '', expectedStatus: '200' })
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      createRequestInFlight.current = false
      setIsCreating(false)
    }
  }

  async function runCheck(monitorId) {
    if (checkAllRequestInFlight.current || activeMonitorActions.current.has(monitorId)) return
    activeMonitorActions.current.add(monitorId)
    setCheckingIds((current) => [...current, monitorId])
    setPageError('')
    try {
      const result = await checkMonitor(monitorId)
      setMonitors((current) => current.map((monitor) => (
        monitor._id === monitorId ? result.monitor : monitor
      )))
      await refreshMonitors()
      if (monitorId === selectedMonitorId) setLogsRefresh((current) => current + 1)
    } catch (error) {
      setPageError(errorMessage(error))
    } finally {
      activeMonitorActions.current.delete(monitorId)
      setCheckingIds((current) => current.filter((id) => id !== monitorId))
    }
  }

  async function removeMonitor(monitorId) {
    if (checkAllRequestInFlight.current || activeMonitorActions.current.has(monitorId)) return
    activeMonitorActions.current.add(monitorId)
    setDeletingIds((current) => [...current, monitorId])
    setPageError('')
    try {
      await deleteMonitor(monitorId)
      await refreshMonitors()
    } catch (error) {
      setPageError(errorMessage(error))
    } finally {
      activeMonitorActions.current.delete(monitorId)
      setDeletingIds((current) => current.filter((id) => id !== monitorId))
    }
  }

  async function runCheckAll() {
    if (checkAllRequestInFlight.current || activeMonitorActions.current.size || monitors.length === 0) return
    checkAllRequestInFlight.current = true
    setIsCheckingAll(true)
    setCheckingIds(monitors.map((monitor) => monitor._id))
    setPageError('')

    try {
      const result = await checkAllMonitors()
      await refreshMonitors()
      if (selectedMonitorId) setLogsRefresh((current) => current + 1)
      if (result.failed || result.skipped) {
        setPageError(`Check all finished: ${result.checked} checked, ${result.skipped} skipped, ${result.failed} failed.`)
      }
    } catch (error) {
      setPageError(errorMessage(error))
    } finally {
      checkAllRequestInFlight.current = false
      setIsCheckingAll(false)
      setCheckingIds([])
    }
  }

  function openEdit(monitor) {
    setEditingMonitor(monitor)
    setEditForm({
      name: monitor.name,
      url: monitor.url,
      expectedStatus: String(monitor.expectedStatus),
    })
    setEditError('')
  }

  function updateEditForm(event) {
    const { name, value } = event.target
    setEditForm((current) => ({ ...current, [name]: value }))
  }

  async function submitEdit(event) {
    event.preventDefault()
    if (!editingMonitor || editRequestInFlight.current) return
    if (checkAllRequestInFlight.current) {
      setEditError('Wait for all monitor checks to finish before editing.')
      return
    }

    const monitorId = editingMonitor._id
    if (activeMonitorActions.current.has(monitorId)) {
      setEditError('Wait for the current monitor action to finish before editing.')
      return
    }

    const name = editForm.name.trim()
    const url = editForm.url.trim()
    const expectedStatus = Number(editForm.expectedStatus)
    if (!name || name.length > 80) {
      setEditError('Enter a service name of 1 to 80 characters.')
      return
    }
    try {
      const parsedUrl = new URL(url)
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error()
    } catch {
      setEditError('Enter a valid HTTP or HTTPS URL.')
      return
    }
    if (!Number.isInteger(expectedStatus) || expectedStatus < 100 || expectedStatus > 599) {
      setEditError('Expected status must be a whole number from 100 to 599.')
      return
    }

    editRequestInFlight.current = true
    activeMonitorActions.current.add(monitorId)
    setIsSavingEdit(true)
    setEditError('')
    try {
      const updated = await updateMonitor(monitorId, { name, url, expectedStatus })
      setMonitors((current) => current.map((monitor) => (
        monitor._id === monitorId ? updated : monitor
      )))
      setEditingMonitor(null)
      if (monitorId === selectedMonitorId) setLogsRefresh((current) => current + 1)
    } catch (error) {
      setEditError(errorMessage(error))
    } finally {
      editRequestInFlight.current = false
      activeMonitorActions.current.delete(monitorId)
      setIsSavingEdit(false)
    }
  }

  const hasLatency = monitors.some((monitor) => Number.isFinite(monitor.lastLatencyMs))
  const visibleMonitors = statusFilter === 'ALL'
    ? monitors
    : monitors.filter((monitor) => monitor.status === statusFilter)
  const canCheckAll = monitors.length > 0 && !isLoading && !isRefreshing
    && !isCheckingAll && checkingIds.length === 0 && deletingIds.length === 0 && !isSavingEdit

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="PulseCheck home">
          <span className="brand-mark"><Activity size={19} strokeWidth={2.5} /></span>
          <span>pulsecheck</span>
        </a>
        <span className="environment"><span className="environment-dot" /> MONITORING CONSOLE</span>
      </header>

      <div className="page-content">
        <section className="page-heading" aria-labelledby="page-title">
          <div>
            <p className="eyebrow">PULSECHECK <span>/</span> OPERATIONS</p>
            <h1 id="page-title">Service monitors</h1>
            <p className="lede">Track endpoint health, latency, and recent checks.</p>
          </div>
          <div className="page-actions">
            <button className="button button-primary" type="button" onClick={runCheckAll} disabled={!canCheckAll}>
              {isCheckingAll ? <LoaderCircle size={15} className="spin" /> : <Activity size={15} />}
              {isCheckingAll ? 'Checking all…' : 'Check all'}
            </button>
            <button className="button button-secondary page-refresh" type="button" onClick={refreshMonitors} disabled={isRefreshing || isLoading || isCheckingAll}>
              <RefreshCw size={15} className={isRefreshing ? 'spin' : ''} />
              Refresh
            </button>
          </div>
        </section>

        <section className="summary-grid" aria-label="Monitor summary">
          <article className="summary-card">
            <div className="summary-icon summary-icon-ink"><Server size={17} /></div>
            <div><p>Total Services</p><strong>{summary.total}</strong></div>
            <span className="summary-note">registered</span>
          </article>
          <article className="summary-card">
            <div className="summary-icon summary-icon-green"><HeartPulse size={17} /></div>
            <div><p>Healthy Rate</p><strong>{Number(summary.healthyPercent || 0).toFixed(Number(summary.healthyPercent) % 1 ? 1 : 0)}<small>%</small></strong></div>
            <span className="summary-note">{summary.healthy} healthy</span>
          </article>
          <article className="summary-card">
            <div className="summary-icon summary-icon-coral"><Gauge size={17} /></div>
            <div><p>Average Latency</p><strong>{hasLatency ? formatLatency(summary.avgLatencyMs) : '—'}</strong></div>
            <span className="summary-note">across checked services</span>
          </article>
        </section>

        {pageError && <div className="alert alert-error" role="alert"><CircleX size={16} />{pageError}</div>}

        <section className="create-section" aria-labelledby="create-title">
          <div className="section-title">
            <div><p className="eyebrow">CONFIGURATION</p><h2 id="create-title">Add a monitor</h2></div>
            <span className="section-index">01</span>
          </div>
          <form className="monitor-form" onSubmit={submitMonitor} noValidate>
            <label className="field">
              <span>Service name</span>
              <input name="name" value={form.name} onChange={updateForm} placeholder="Payments API" maxLength={80} required />
            </label>
            <label className="field field-url">
              <span>Endpoint URL</span>
              <input name="url" type="url" value={form.url} onChange={updateForm} placeholder="https://api.example.com/health" required />
            </label>
            <label className="field field-status">
              <span>Expected status</span>
              <input name="expectedStatus" type="number" min="100" max="599" step="1" value={form.expectedStatus} onChange={updateForm} required />
            </label>
            <button className="button button-primary create-button" type="submit" disabled={isCreating}>
              {isCreating ? <LoaderCircle size={16} className="spin" /> : <Plus size={16} />}
              {isCreating ? 'Adding…' : 'Add monitor'}
            </button>
          </form>
          {formError && <p className="form-error" role="alert"><CircleX size={14} />{formError}</p>}
        </section>

        <div className="monitor-layout">
          <section className="monitor-section" aria-labelledby="monitors-title">
            <div className="section-heading-row">
              <div><p className="eyebrow">LIVE INVENTORY</p><h2 id="monitors-title">Monitors <span className="count-pill">{monitors.length}</span></h2></div>
              <div className="inventory-controls">
                <label className="filter-label" htmlFor="status-filter">Status</label>
                <select id="status-filter" className="filter-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  <option value="ALL">All ({monitors.length})</option>
                  {['HEALTHY', 'DEGRADED', 'DOWN', 'PENDING'].map((status) => (
                    <option value={status} key={status}>
                      {status} ({monitors.filter((monitor) => monitor.status === status).length})
                    </option>
                  ))}
                </select>
                <span className="live-label"><span className="environment-dot" /> LIVE</span>
              </div>
            </div>

            {isLoading ? (
              <div className="empty-state"><LoaderCircle className="spin" size={22} /><p>Loading monitors…</p></div>
            ) : monitors.length === 0 ? (
              <div className="empty-state">
                <span className="empty-icon"><Server size={22} /></span>
                <h3>No monitors yet</h3>
                <p>Add an endpoint above to start tracking its health.</p>
              </div>
            ) : visibleMonitors.length === 0 ? (
              <div className="empty-state empty-filtered">
                <span className="empty-icon"><Activity size={22} /></span>
                <h3>No {statusFilter.toLowerCase()} monitors</h3>
                <p>Choose another status filter to see more services.</p>
              </div>
            ) : (
              <div className="monitor-list">
                {visibleMonitors.map((monitor) => {
                  const isChecking = checkingIds.includes(monitor._id)
                  const isDeleting = deletingIds.includes(monitor._id)
                  const isSelected = selectedMonitorId === monitor._id
                  return (
                    <article className={`monitor-card${isSelected ? ' monitor-card-selected' : ''}`} key={monitor._id}>
                      <div className="monitor-main">
                        <div className="monitor-identity">
                          <span className="monitor-symbol"><Activity size={17} /></span>
                          <div className="monitor-name-block">
                            <h3>{monitor.name}</h3>
                            <a href={monitor.url} target="_blank" rel="noreferrer" className="monitor-url">{monitor.url}</a>
                          </div>
                        </div>
                        <StatusBadge status={monitor.status} />
                      </div>
                      <div className="monitor-meta">
                        <span><Clock3 size={13} /> {formatLatency(monitor.lastLatencyMs)}</span>
                        <span>Last checked {formatTimestamp(monitor.lastCheckedAt)}</span>
                        <span>Expected HTTP {monitor.expectedStatus}</span>
                      </div>
                      <div className="monitor-actions">
                        <button className="button button-primary button-small" type="button" onClick={() => runCheck(monitor._id)} disabled={isChecking || isDeleting}>
                          {isChecking ? <LoaderCircle size={14} className="spin" /> : <Activity size={14} />}
                          {isChecking ? 'Checking…' : 'Check Now'}
                        </button>
                        <button className={`button button-secondary button-small${isSelected ? ' button-selected' : ''}`} type="button" onClick={() => setSelectedMonitorId(monitor._id)}>
                          <History size={14} /> Logs
                        </button>
                        <button className="button button-secondary button-small" type="button" onClick={() => openEdit(monitor)} disabled={isDeleting || isChecking || isCheckingAll} aria-label={`Edit ${monitor.name}`}>
                          <Pencil size={14} /> Edit
                        </button>
                        <button className="button button-danger button-small" type="button" onClick={() => removeMonitor(monitor._id)} disabled={isDeleting || isChecking || isCheckingAll} aria-label={`Delete ${monitor.name}`}>
                          {isDeleting ? <LoaderCircle size={14} className="spin" /> : <Trash2 size={14} />}
                          {isDeleting ? 'Deleting…' : 'Delete'}
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>

          <aside className="logs-section" aria-labelledby="logs-title">
            <div className="section-heading-row logs-heading">
              <div><p className="eyebrow">RECENT ACTIVITY</p><h2 id="logs-title">Check history</h2></div>
              {selectedMonitor && <button className="icon-button" type="button" onClick={() => setLogsRefresh((current) => current + 1)} title="Refresh check history" aria-label="Refresh check history"><RefreshCw size={15} className={isLoadingLogs ? 'spin' : ''} /></button>}
            </div>
            {selectedMonitor ? (
              <>
                <div className="log-monitor"><span className="log-monitor-mark"><Activity size={14} /></span><div><strong>{selectedMonitor.name}</strong><span>{selectedMonitor.url}</span></div></div>
                {logsState.error && logsState.key === logsKey && <p className="logs-error" role="alert">{logsState.error}</p>}
                {isLoadingLogs ? (
                  <div className="logs-empty"><LoaderCircle size={20} className="spin" /><span>Loading check history…</span></div>
                ) : logsState.error ? null : logsState.logs.length === 0 ? (
                  <div className="logs-empty"><History size={20} /><span>No checks recorded yet.</span><small>Run a check to create the first log.</small></div>
                ) : (
                  <ol className="log-list">
                    {logsState.logs.map((log) => (
                      <li className="log-item" key={log._id}>
                        <span className={`log-result ${log.isSuccess ? 'log-result-success' : 'log-result-failure'}`}>
                          {log.isSuccess ? <Check size={13} /> : <CircleX size={13} />}
                          {log.isSuccess ? 'Passed' : 'Failed'}
                        </span>
                        <div className="log-details">
                          <div><span>HTTP</span><strong>{log.statusCode || 'No response'}</strong></div>
                          <div><span>Latency</span><strong>{formatLatency(log.latencyMs)}</strong></div>
                          <time dateTime={log.checkedAt}>{formatTimestamp(log.checkedAt)}</time>
                          <p>{log.errorMessage || `Expected HTTP ${selectedMonitor.expectedStatus}.`}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
                {!isLoadingLogs && !logsState.error && logsState.logs.length > 0 && <p className="logs-footnote">Showing the latest {logsState.logs.length} checks</p>}
              </>
            ) : (
              <div className="logs-empty logs-unselected"><History size={21} /><span>Select a monitor to view its history.</span></div>
            )}
          </aside>
        </div>
      </div>

      {editingMonitor && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSavingEdit) setEditingMonitor(null) }}>
          <section className="edit-dialog" role="dialog" aria-modal="true" aria-labelledby="edit-title">
            <div className="dialog-heading">
              <div><p className="eyebrow">MONITOR SETTINGS</p><h2 id="edit-title">Edit service</h2></div>
              <button className="icon-button" type="button" onClick={() => setEditingMonitor(null)} disabled={isSavingEdit} aria-label="Close edit dialog"><X size={17} /></button>
            </div>
            <form className="edit-form" onSubmit={submitEdit} noValidate>
              <label className="field"><span>Service name</span><input name="name" value={editForm.name} onChange={updateEditForm} maxLength={80} required /></label>
              <label className="field"><span>Endpoint URL</span><input name="url" type="url" value={editForm.url} onChange={updateEditForm} required /></label>
              <label className="field"><span>Expected status</span><input name="expectedStatus" type="number" min="100" max="599" step="1" value={editForm.expectedStatus} onChange={updateEditForm} required /></label>
              {editError && <p className="form-error" role="alert">{editError}</p>}
              <div className="dialog-actions">
                <button className="button button-secondary" type="button" onClick={() => setEditingMonitor(null)} disabled={isSavingEdit}>Cancel</button>
                <button className="button button-primary" type="submit" disabled={isSavingEdit}>
                  {isSavingEdit ? <LoaderCircle size={15} className="spin" /> : <Save size={15} />}
                  {isSavingEdit ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      <footer className="page-footer">
        <span>PulseCheck <span className="footer-separator">/</span> Development</span>
        <span>API <code>/api/monitors</code></span>
      </footer>
    </main>
  )
}

export default App
