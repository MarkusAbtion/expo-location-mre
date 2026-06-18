/**
 * Minimal reproducible example for:
 * expo-location: foreground service notification does not reappear after swipe-close
 * on Android devices where the process survives task removal (Samsung OneUI).
 *
 * Root cause: LocationTaskService.onTaskRemoved() sets mStopped=true.
 * onStartCommand() never resets it. On process-alive devices, a subsequent
 * startLocationUpdatesAsync() call hits setOptions (not didRegister), so
 * startForegroundService is never invoked, onStartCommand never fires, and
 * the notification never reappears.
 */

import { useEffect, useRef, useState } from 'react'
import { AppState, Button, StyleSheet, Text, View } from 'react-native'
import * as Location from 'expo-location'
import * as TaskManager from 'expo-task-manager'

const TASK_NAME = 'foreground-location-task'

TaskManager.defineTask(TASK_NAME, ({ data, error }) => {
  if (error) {
    console.error('[Task] error:', error.message)
    return
  }
  console.log('[Task] locations received:', data.locations.length)
})

async function startTracking() {
  await Location.startLocationUpdatesAsync(TASK_NAME, {
    accuracy: Location.LocationAccuracy.High,
    timeInterval: 1000 * 60 * 5,
    foregroundService: {
      notificationTitle: 'MRE tracking',
      notificationBody: 'Foreground location active',
      killServiceOnDestroy: true,
    },
  })
}

export default function App() {
  const [status, setStatus] = useState('idle')
  const [log, setLog] = useState([])
  const appState = useRef(AppState.currentState)

  const addLog = (msg) => {
    const ts = new Date().toISOString().slice(11, 23)
    setLog((prev) => [`[${ts}] ${msg}`, ...prev].slice(0, 20))
  }

  // Simulate session restore: on every foreground transition, call
  // startLocationUpdatesAsync if the task is registered. This is the
  // pattern that triggers the bug — on a process-alive device the task
  // is still registered but LocationTaskService has mStopped=true.
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (next) => {
      if (appState.current !== 'active' && next === 'active') {
        const isRunning = await Location.hasStartedLocationUpdatesAsync(TASK_NAME).catch(() => false)
        if (isRunning) {
          addLog('AppState→active: task registered, calling startLocationUpdatesAsync (session restore)')
          try {
            await startTracking()
            addLog('startLocationUpdatesAsync resolved — check if notification is visible')
            setStatus('tracking (resumed) — is notification visible?')
          } catch (e) {
            addLog(`startLocationUpdatesAsync threw: ${e.message}`)
            setStatus(`error: ${e.message}`)
          }
        }
      }
      appState.current = next
    })
    return () => sub.remove()
  }, [])

  const handleStart = async () => {
    setStatus('requesting permissions…')
    const { status: fg } = await Location.requestForegroundPermissionsAsync()
    if (fg !== 'granted') { setStatus('foreground permission denied'); return }
    const { status: bg } = await Location.requestBackgroundPermissionsAsync()
    if (bg !== 'granted') { setStatus('background permission denied'); return }

    try {
      await startTracking()
      addLog('startLocationUpdatesAsync called — notification should appear')
      setStatus('tracking — notification should be visible')
    } catch (e) {
      addLog(`start failed: ${e.message}`)
      setStatus(`error: ${e.message}`)
    }
  }

  const handleStop = async () => {
    await Location.stopLocationUpdatesAsync(TASK_NAME).catch(() => null)
    addLog('stopped')
    setStatus('stopped')
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>expo-location MRE</Text>
      <Text style={styles.subtitle}>foreground notification after swipe-close</Text>
      <Text style={styles.status}>Status: {status}</Text>
      <View style={styles.buttons}>
        <Button title="Start tracking" onPress={handleStart} />
        <Button title="Stop tracking" onPress={handleStop} />
      </View>
      <Text style={styles.logHeader}>Log:</Text>
      {log.map((line, i) => (
        <Text key={i} style={styles.logLine}>{line}</Text>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, paddingTop: 60, backgroundColor: '#fff' },
  title: { fontSize: 18, fontWeight: 'bold', marginBottom: 4 },
  subtitle: { fontSize: 12, color: '#888', marginBottom: 20 },
  status: { marginBottom: 16, color: '#333' },
  buttons: { gap: 8, marginBottom: 24 },
  logHeader: { fontWeight: 'bold', marginBottom: 4 },
  logLine: { fontSize: 11, fontFamily: 'monospace', color: '#555', marginBottom: 2 },
})
