import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
})

export async function getHealth() {
  const { data } = await api.get('/health')
  return data
}

export async function getMonitors() {
  const { data } = await api.get('/monitors')
  return data
}

export async function createMonitor(monitor) {
  const { data } = await api.post('/monitors', monitor)
  return data
}

export async function updateMonitor(id, updates) {
  const { data } = await api.put(`/monitors/${encodeURIComponent(id)}`, updates)
  return data
}

export async function checkMonitor(id) {
  const { data } = await api.post(`/monitors/${encodeURIComponent(id)}/check`)
  return data
}

export async function checkAllMonitors() {
  const { data } = await api.post('/monitors/check-all')
  return data
}

export async function getMonitorLogs(id) {
  const { data } = await api.get(`/monitors/${encodeURIComponent(id)}/logs`)
  return data
}

export async function deleteMonitor(id) {
  await api.delete(`/monitors/${encodeURIComponent(id)}`)
}

export function getApiErrorMessage(error) {
  const status = error.response?.status
  const serverMessage = error.response?.data?.message

  if (!status) {
    return 'PulseCheck API is unreachable. Check that the API is deployed and its database connection is configured.'
  }
  if (status === 502 || status === 504) {
    return `The API gateway could not reach the PulseCheck function (HTTP ${status}). Check the Vercel function logs and deployment status.`
  }
  if (status === 503) {
    return `PulseCheck is temporarily unavailable (HTTP 503). ${serverMessage || 'Check MONGODB_URI and the database connection.'}`
  }

  return `Request failed (HTTP ${status}). ${serverMessage || 'Please try again.'}`
}

export default api