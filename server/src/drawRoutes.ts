import { Router } from 'express'
import { authMiddleware, type AuthUser } from './auth.js'
import { drawDb } from './drawDb.js'

type AuthedRequest = Parameters<typeof authMiddleware>[0] & { user?: AuthUser }

export const drawListRouter = Router()
drawListRouter.use(authMiddleware)

drawListRouter.get('/', (req, res) => {
  const user = (req as AuthedRequest).user!
  res.json(drawDb.listLists(user.id))
})

drawListRouter.get('/:id', (req, res) => {
  const user = (req as AuthedRequest).user!
  const list = drawDb.getList(req.params.id)
  if (!list || list.ownerId !== user.id) {
    res.status(404).json({ error: '名单不存在' })
    return
  }
  res.json(list)
})

drawListRouter.post('/', (req, res) => {
  try {
    const user = (req as AuthedRequest).user!
    const title = String(req.body?.title ?? '').trim()
    if (!title) throw new Error('请填写名单标题')
    const list = drawDb.createList(user.id, title, req.body?.names ?? [])
    res.status(201).json(list)
  } catch (e) {
    res.status(400).json({ error: e instanceof Error ? e.message : '保存失败' })
  }
})

drawListRouter.put('/:id', (req, res) => {
  try {
    const user = (req as AuthedRequest).user!
    const title = String(req.body?.title ?? '').trim()
    if (!title) throw new Error('请填写名单标题')
    const list = drawDb.updateList(req.params.id, user.id, title, req.body?.names ?? [])
    if (!list) {
      res.status(404).json({ error: '名单不存在' })
      return
    }
    res.json(list)
  } catch (e) {
    res.status(400).json({ error: e instanceof Error ? e.message : '保存失败' })
  }
})

drawListRouter.delete('/:id', (req, res) => {
  const user = (req as AuthedRequest).user!
  const ok = drawDb.deleteList(req.params.id, user.id)
  if (!ok) {
    res.status(404).json({ error: '名单不存在' })
    return
  }
  res.json({ ok: true })
})
