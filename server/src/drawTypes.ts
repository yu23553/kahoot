export type DrawList = {
  id: string
  ownerId: string
  title: string
  names: string[]
  createdAt: number
  updatedAt: number
}

export type DrawPhase = 'idle' | 'ready' | 'rolling' | 'result'

export type DrawParticipant = {
  id: string
  name: string
  socketId: string | null
  /** 从已保存名单复制进房间的名字，没有对应入场设备 */
  seeded: boolean
}

export type DrawRoom = {
  code: string
  hostId: string
  hostSocketId: string | null
  title: string
  listId: string | null
  participants: Map<string, DrawParticipant>
  locked: boolean
  phase: DrawPhase
  started: boolean
  winner: { id: string; name: string } | null
  createdAt: number
  lastActiveAt: number
}

export type PublicDrawName = {
  id: string
  name: string
}

export const DRAW_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const DRAW_CODE_LENGTH = 6
export const DRAW_NAME_MAX = 40
export const DRAW_TITLE_MAX = 40
export const DRAW_LIST_MAX_NAMES = 300
export const DRAW_ROOM_MAX_NAMES = 300
export const DRAW_IDLE_MS = 45 * 60 * 1000

/** 抽签码必须含字母，避免与 6 位数字测验 PIN 落在同一空间 */
export function isDrawCode(value: string) {
  const code = value.trim().toUpperCase()
  if (code.length !== DRAW_CODE_LENGTH) return false
  if (!/^[A-Z0-9]+$/.test(code)) return false
  if (!/[A-Z]/.test(code)) return false
  return [...code].every((ch) => DRAW_CODE_ALPHABET.includes(ch))
}

export function normalizeDrawCode(value: string) {
  return value.trim().toUpperCase()
}

export function sanitizeDrawName(raw: string) {
  return raw.trim().replace(/\s+/g, ' ').slice(0, DRAW_NAME_MAX)
}

export function parseDrawNames(text: string) {
  return text
    .split(/[,，\n]+/)
    .map((item) => sanitizeDrawName(item))
    .filter(Boolean)
}

export function uniqueDrawNames(list: string[]) {
  const seen = new Set<string>()
  const result: string[] = []
  for (const name of list) {
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(name)
  }
  return result
}
