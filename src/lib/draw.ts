export type DrawPhase = 'idle' | 'ready' | 'rolling' | 'result'

export type DrawName = {
  id: string
  name: string
}

export type DrawSnapshot = {
  code: string
  title: string
  phase: DrawPhase
  locked: boolean
  started: boolean
  names: DrawName[]
  winner: { id: string; name: string } | null
  nameCount: number
}

export type RemoteDrawList = {
  id: string
  ownerId: string
  title: string
  names: string[]
  createdAt: number
  updatedAt: number
}

export type DrawAck = {
  ok: boolean
  code?: string
  message?: string
  alreadyClosed?: boolean
  snapshot?: DrawSnapshot
  participant?: { id: string; name: string }
}

const JOIN_KEY = 'kahoot_draw_join_v1'

export type DrawJoinPersist = {
  code: string
  participantId: string
  name: string
}

export function loadDrawJoin(): DrawJoinPersist | null {
  try {
    const raw = localStorage.getItem(JOIN_KEY)
    return raw ? (JSON.parse(raw) as DrawJoinPersist) : null
  } catch {
    return null
  }
}

export function saveDrawJoin(value: DrawJoinPersist | null) {
  if (!value) localStorage.removeItem(JOIN_KEY)
  else localStorage.setItem(JOIN_KEY, JSON.stringify(value))
}

export function isDrawCode(value: string) {
  const code = value.trim().toUpperCase()
  return /^[A-Z0-9]{6}$/.test(code) && /[A-Z]/.test(code)
}

export const NEW_DRAW_LIST_ID = 'new'

type PendingDrawListCreate = {
  promise: Promise<RemoteDrawList>
  result?: RemoteDrawList
}

let pendingDrawListCreate: PendingDrawListCreate | null = null

/** 进入新建编辑页后后台创建名单；StrictMode 重挂载时复用同一次请求。 */
export function beginCreateDrawList(
  create: () => Promise<RemoteDrawList>,
): Promise<RemoteDrawList> {
  if (!pendingDrawListCreate) {
    const slot: PendingDrawListCreate = {
      promise: create().then((item) => {
        if (pendingDrawListCreate === slot) slot.result = item
        return item
      }),
    }
    pendingDrawListCreate = slot
  }
  return pendingDrawListCreate.promise
}

export function peekCreatedDrawList() {
  return pendingDrawListCreate?.result ?? null
}

export function releasePendingDrawListCreate() {
  pendingDrawListCreate = null
}
