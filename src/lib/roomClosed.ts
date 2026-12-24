export const ROOM_CLOSED_CODE = 'ROOM_CLOSED'
export const HOST_CLOSED_REASON = 'host_closed'

export function isRoomClosedPayload(payload: {
  code?: string
  reason?: string
  hostClosed?: boolean
  message?: string
} | null | undefined) {
  if (!payload) return false
  if (payload.code === ROOM_CLOSED_CODE) return true
  if (payload.hostClosed) return true
  if (payload.reason === HOST_CLOSED_REASON) return true
  return payload.message === '主持人已关闭房间' || payload.message === '房间已关闭'
}

export function isHostClosedPayload(payload: {
  code?: string
  reason?: string
  hostClosed?: boolean
  message?: string
} | null | undefined) {
  if (!payload) return false
  if (payload.hostClosed) return true
  if (payload.reason === HOST_CLOSED_REASON) return true
  return payload.message === '主持人已关闭房间'
}
