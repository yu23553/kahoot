import type { Server, Socket } from 'socket.io'
import { verifyToken } from './auth.js'
import { drawDb } from './drawDb.js'
import { DrawRoomManager } from './DrawRoomManager.js'
import { isDrawCode, normalizeDrawCode } from './drawTypes.js'

export function registerDrawSocketHandlers(io: Server, draws: DrawRoomManager) {
  io.on('connection', (socket: Socket) => {
    socket.on('draw:createRoom', (payload, ack) => {
      try {
        const token = String(payload?.token ?? '')
        const listId = String(payload?.listId ?? '').trim()
        const title = String(payload?.title ?? '').trim()
        const user = verifyToken(token)
        if (!user) {
          ack?.({ ok: false, code: 'NEED_LOGIN', message: '请先登录' })
          return
        }
        let list = undefined
        if (listId) {
          const found = drawDb.getList(listId)
          if (!found || found.ownerId !== user.id) {
            ack?.({ ok: false, code: 'LIST_NOT_FOUND', message: '名单不存在' })
            return
          }
          list = found
        }
        const room = draws.createRoom(user.id, socket.id, { title: title || list?.title, list })
        void socket.join(`draw:${room.code}`)
        ack?.({ ok: true, snapshot: draws.snapshot(room) })
        draws.broadcast(room)
      } catch (e) {
        ack?.({
          ok: false,
          code: 'CREATE_FAILED',
          message: e instanceof Error ? e.message : '创建失败',
        })
      }
    })

    socket.on('draw:hostRejoin', (payload, ack) => {
      const token = String(payload?.token ?? '')
      const code = normalizeDrawCode(String(payload?.code ?? ''))
      const user = verifyToken(token)
      if (!user) {
        ack?.({ ok: false, code: 'NEED_LOGIN', message: '请先登录' })
        return
      }
      if (!isDrawCode(code)) {
        ack?.({ ok: false, code: 'DRAW_NOT_FOUND', message: '抽签房间不存在' })
        return
      }
      const room = draws.attachHost(code, user.id, socket.id)
      if (!room) {
        const exists = Boolean(draws.getRoom(code))
        ack?.({
          ok: false,
          code: exists ? 'NO_PERMISSION' : 'DRAW_NOT_FOUND',
          message: exists ? '无权限' : '抽签房间不存在',
        })
        return
      }
      void socket.join(`draw:${code}`)
      ack?.({ ok: true, snapshot: draws.snapshot(room) })
    })

    socket.on('draw:preview', (payload, ack) => {
      const code = normalizeDrawCode(String(payload?.code ?? ''))
      if (!isDrawCode(code)) {
        ack?.({ ok: false, code: 'DRAW_INVALID_CODE', message: '无效的抽签码' })
        return
      }
      const preview = draws.preview(code)
      if (!preview) {
        ack?.({ ok: false, code: 'DRAW_NOT_FOUND', message: '抽签房间不存在' })
        return
      }
      ack?.({ ok: true, ...preview })
    })

    socket.on('draw:join', (payload, ack) => {
      const code = normalizeDrawCode(String(payload?.code ?? ''))
      const name = String(payload?.name ?? '')
      if (!isDrawCode(code)) {
        ack?.({ ok: false, code: 'DRAW_INVALID_CODE', message: '无效的抽签码' })
        return
      }
      const result = draws.join(code, name, socket.id)
      if (!result.ok) {
        ack?.(result)
        return
      }
      void socket.join(`draw:${code}`)
      ack?.({
        ok: true,
        participant: { id: result.participant.id, name: result.participant.name },
        snapshot: draws.snapshot(result.room),
      })
    })

    socket.on('draw:rejoin', (payload, ack) => {
      const code = normalizeDrawCode(String(payload?.code ?? ''))
      const participantId = String(payload?.participantId ?? '')
      if (!isDrawCode(code) || !participantId) {
        ack?.({ ok: false, code: 'DRAW_REJOIN_FAILED', message: '重连参数无效' })
        return
      }
      const result = draws.rejoinParticipant(code, participantId, socket.id)
      if (!result.ok) {
        ack?.(result)
        return
      }
      void socket.join(`draw:${code}`)
      ack?.({
        ok: true,
        participant: { id: result.participant.id, name: result.participant.name },
        snapshot: draws.snapshot(result.room),
      })
    })

    socket.on('draw:setLocked', (payload, ack) => {
      const token = String(payload?.token ?? '')
      const code = normalizeDrawCode(String(payload?.code ?? ''))
      const locked = Boolean(payload?.locked)
      const user = verifyToken(token)
      if (!user) {
        ack?.({ ok: false, code: 'NEED_LOGIN', message: '请先登录' })
        return
      }
      ack?.(draws.setLocked(code, user.id, locked))
    })

    socket.on('draw:start', (payload, ack) => {
      const token = String(payload?.token ?? '')
      const code = normalizeDrawCode(String(payload?.code ?? ''))
      const user = verifyToken(token)
      if (!user) {
        ack?.({ ok: false, code: 'NEED_LOGIN', message: '请先登录' })
        return
      }
      ack?.(draws.startRoll(code, user.id))
    })

    socket.on('draw:stop', (payload, ack) => {
      const token = String(payload?.token ?? '')
      const code = normalizeDrawCode(String(payload?.code ?? ''))
      const user = verifyToken(token)
      if (!user) {
        ack?.({ ok: false, code: 'NEED_LOGIN', message: '请先登录' })
        return
      }
      ack?.(draws.stopRoll(code, user.id))
    })

    socket.on('draw:again', (payload, ack) => {
      const token = String(payload?.token ?? '')
      const code = normalizeDrawCode(String(payload?.code ?? ''))
      const user = verifyToken(token)
      if (!user) {
        ack?.({ ok: false, code: 'NEED_LOGIN', message: '请先登录' })
        return
      }
      ack?.(draws.drawAgain(code, user.id))
    })

    socket.on('draw:kick', (payload, ack) => {
      const token = String(payload?.token ?? '')
      const code = normalizeDrawCode(String(payload?.code ?? ''))
      const participantId = String(payload?.participantId ?? '')
      const user = verifyToken(token)
      if (!user) {
        ack?.({ ok: false, code: 'NEED_LOGIN', message: '请先登录' })
        return
      }
      if (!participantId) {
        ack?.({ ok: false, code: 'DRAW_NOT_FOUND', message: '缺少要移出的人' })
        return
      }
      ack?.(draws.kickParticipant(code, user.id, participantId))
    })

    socket.on('draw:close', (payload, ack) => {
      const token = String(payload?.token ?? '')
      const code = normalizeDrawCode(String(payload?.code ?? ''))
      const user = verifyToken(token)
      if (!user) {
        ack?.({ ok: false, code: 'NEED_LOGIN', message: '登录已过期' })
        return
      }
      ack?.(draws.closeRoomByHost(code, user.id))
    })

    socket.on('draw:sync', (payload, ack) => {
      const code = normalizeDrawCode(String(payload?.code ?? ''))
      const participantId = String(payload?.participantId ?? '').trim()
      if (!isDrawCode(code)) {
        ack?.({ ok: false, code: 'DRAW_INVALID_CODE', message: '无效的抽签码' })
        return
      }
      if (participantId) {
        const rejoined = draws.rejoinParticipant(code, participantId, socket.id)
        if (rejoined.ok) {
          void socket.join(`draw:${code}`)
          ack?.({
            ok: true,
            participant: { id: rejoined.participant.id, name: rejoined.participant.name },
            snapshot: draws.snapshot(rejoined.room),
          })
          return
        }
      }
      const room = draws.getRoom(code)
      if (!room) {
        ack?.({ ok: false, code: 'DRAW_NOT_FOUND', message: '抽签房间不存在' })
        return
      }
      const knownMember =
        room.hostSocketId === socket.id ||
        [...room.participants.values()].some((participant) => participant.socketId === socket.id)
      if (knownMember) void socket.join(`draw:${code}`)
      ack?.({ ok: true, snapshot: draws.snapshot(room) })
    })

    socket.on('disconnect', () => {
      draws.removeSocket(socket.id)
    })
  })
}
