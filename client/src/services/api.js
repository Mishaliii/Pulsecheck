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

export async function checkMonitor(id) {
  const { data } = await api.post(`/monitors/${encodeURIComponent(id)}/check`)
  return data
}

export async function getMonitorLogs(id) {
  const { data } = await api.get(`/monitors/${encodeURIComponent(id)}/logs`)
  return data
}

export async function deleteMonitor(id) {
  await api.delete(`/monitors/${encodeURIComponent(id)}`)
}

export default api