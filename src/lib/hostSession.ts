export type HostAck = {
  ok?: boolean
  code?: string
  message?: string
  alreadyClosed?: boolean
}

export function isNeedLoginAck(payload?: HostAck | null) {
  if (!payload) return false
  if (payload.code === 'NEED_LOGIN') return true
  return payload.message === '请先登录' || payload.message === '登录已过期'
}

export function isRoomGoneAck(payload?: HostAck | null) {
  if (!payload) return false
  if (payload.alreadyClosed) return true
  if (payload.code === 'ROOM_NOT_FOUND' || payload.code === 'DRAW_NOT_FOUND') return true
  if (payload.code === 'ROOM_CLOSED') return true
  return (
    payload.message === '房间不存在' ||
    payload.message === '房间已关闭' ||
    payload.message === '主持人已关闭房间' ||
    payload.message === '抽签房间不存在' ||
    payload.message === '房间不存在或无权限' ||
    payload.message === '抽签房间不存在或无权限'
  )
}

export function isNoPermissionAck(payload?: HostAck | null) {
  if (!payload) return false
  return payload.code === 'NO_PERMISSION' || payload.message === '无权限'
}

export function isDrawRoomGoneAck(payload?: HostAck | null) {
  if (!payload) return false
  if (payload.alreadyClosed) return true
  return (
    payload.message === '抽签房间不存在' ||
    payload.message === '抽签房间不存在或无权限' ||
    payload.message === '抽签房间已关闭'
  )
}

export class HostRoomError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export function isNeedLoginError(error: unknown) {
  if (error instanceof HostRoomError) return error.code === 'NEED_LOGIN'
  const message = error instanceof Error ? error.message : String(error ?? '')
  return message === '请先登录' || message === '登录已过期' || message === '无法关闭房间'
}

export function hostLoginPath(nextPath: string) {
  const next = nextPath.startsWith('/host') ? nextPath : '/host'
  return `/host/login?next=${encodeURIComponent(next)}`
}

export function safeHostNext(raw: string | null) {
  if (!raw) return '/host'
  if (!raw.startsWith('/host') || raw.startsWith('/host/login')) return '/host'
  return raw
}
