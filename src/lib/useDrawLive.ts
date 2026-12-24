import { useEffect, useRef, useState } from 'react'
import { emitAck, getSocket } from './socket'

export function useDrawSocketStatus() {
  const [connected, setConnected] = useState(() => getSocket().connected)
  const [reconnecting, setReconnecting] = useState(() => !getSocket().connected)

  useEffect(() => {
    const socket = getSocket()
    const onConnect = () => {
      setConnected(true)
      setReconnecting(false)
    }
    const onDisconnect = () => {
      setConnected(false)
      setReconnecting(true)
    }
    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    setConnected(socket.connected)
    setReconnecting(!socket.connected)
    if (!socket.connected && !socket.active) socket.connect()
    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
    }
  }, [])

  return { connected, reconnecting }
}

export function isDrawSocketError(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err ?? '')
  return (
    msg.includes('DRAW_NOT_CONNECTED') ||
    msg.includes('无法连接服务器') ||
    msg.includes('服务器无响应')
  )
}

/** 抽签操作必须先连上 Socket；未连接时立刻失败，避免假成功或空等。 */
export function emitDrawAck<T = unknown>(
  event: string,
  payload?: unknown,
  timeoutMs = 10000,
): Promise<T> {
  if (!getSocket().connected) {
    return Promise.reject(new Error('DRAW_NOT_CONNECTED'))
  }
  return emitAck<T>(event, payload, timeoutMs)
}

export function useDrawCatchUp(enabled: boolean, catchUp: () => void, intervalMs = 2500) {
  const catchUpRef = useRef(catchUp)

  useEffect(() => {
    catchUpRef.current = catchUp
  }, [catchUp])

  useEffect(() => {
    if (!enabled) return
    const socket = getSocket()
    const run = () => catchUpRef.current()
    socket.on('connect', run)
    if (socket.connected) run()
    const timer = window.setInterval(run, intervalMs)
    const onVisible = () => {
      if (document.visibilityState === 'visible') run()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      socket.off('connect', run)
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [enabled, intervalMs])
}
