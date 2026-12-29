import { Router } from 'express'
import { authMiddleware, type AuthUser } from './auth.js'
import { surveyDb, validateSurveyQuestions } from './surveyDb.js'

type AuthedRequest = Parameters<typeof authMiddleware>[0] & { user?: AuthUser }

export const surveyRouter = Router()
surveyRouter.use(authMiddleware)

surveyRouter.get('/', (req, res) => {
  const user = (req as AuthedRequest).user!
  res.json(surveyDb.listSurveys(user.id))
})

surveyRouter.get('/:id', (req, res) => {
  const user = (req as AuthedRequest).user!
  const survey = surveyDb.getSurvey(req.params.id)
  if (!survey || survey.ownerId !== user.id) {
    res.status(404).json({ error: '调查文件不存在' })
    return
  }
  res.json(survey)
})

/** 新增调查文件：归属当前登录账号 */
surveyRouter.post('/', (req, res) => {
  try {
    const user = (req as AuthedRequest).user!
    const title = String(req.body?.title ?? '').trim()
    if (!title) throw new Error('请填写调查文件标题')
    const survey = surveyDb.createSurvey(user.id, title, req.body?.questions ?? [])
    res.status(201).json(survey)
  } catch (e) {
    res.status(400).json({ error: e instanceof Error ? e.message : '保存失败' })
  }
})

surveyRouter.put('/:id', (req, res) => {
  try {
    const user = (req as AuthedRequest).user!
    const title = String(req.body?.title ?? '').trim()
    if (!title) throw new Error('请填写调查文件标题')
    const questions = req.body?.questions ?? []
    validateSurveyQuestions(
      Array.isArray(questions)
        ? questions.map((item) => {
            const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {}
            return {
              id: typeof row.id === 'string' ? row.id : '',
              type: row.type === 'fill' ? 'fill' : 'choice',
              text: String(row.text ?? '').trim(),
              options: Array.isArray(row.options) ? row.options.map((opt) => String(opt ?? '').trim()) : undefined,
            }
          })
        : [],
    )
    const survey = surveyDb.updateSurvey(req.params.id, user.id, title, questions)
    if (!survey) {
      res.status(404).json({ error: '调查文件不存在' })
      return
    }
    res.json(survey)
  } catch (e) {
    res.status(400).json({ error: e instanceof Error ? e.message : '更新失败' })
  }
})

surveyRouter.delete('/:id', (req, res) => {
  const user = (req as AuthedRequest).user!
  const ok = surveyDb.deleteSurvey(req.params.id, user.id)
  if (!ok) {
    res.status(404).json({ error: '调查文件不存在' })
    return
  }
  res.json({ ok: true })
})
