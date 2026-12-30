import { Router } from 'express'
import { authMiddleware, type AuthUser } from './auth.js'
import { normalizeSurveyQuestions, surveyDb, validateSurveyQuestions } from './surveyDb.js'

type AuthedRequest = Parameters<typeof authMiddleware>[0] & { user?: AuthUser }

/** 扫码填写：不要求主持人登录，也不返回归属账号。 */
export const surveyPublicRouter = Router()

surveyPublicRouter.get('/public/:id', (req, res) => {
  const survey = surveyDb.getPublicSurvey(req.params.id)
  if (!survey) {
    res.status(404).json({ error: '调查问卷不存在' })
    return
  }
  res.json(survey)
})

surveyPublicRouter.post('/public/:id/responses', (req, res) => {
  try {
    const saved = surveyDb.submitResponse(req.params.id, req.body?.answers ?? {})
    res.status(201).json({ id: saved.id, submittedAt: saved.submittedAt })
  } catch (e) {
    const message = e instanceof Error ? e.message : '提交失败'
    res.status(message === '调查问卷不存在' ? 404 : 400).json({ error: message })
  }
})

export const surveyRouter = Router()
surveyRouter.use(authMiddleware)

surveyRouter.get('/', (req, res) => {
  const user = (req as AuthedRequest).user!
  res.json(surveyDb.listSurveys(user.id))
})

surveyRouter.get('/:id/responses', (req, res) => {
  const user = (req as AuthedRequest).user!
  const responses = surveyDb.listResponses(req.params.id, user.id)
  if (!responses) {
    res.status(404).json({ error: '调查问卷不存在' })
    return
  }
  res.json(responses)
})

surveyRouter.get('/:id', (req, res) => {
  const user = (req as AuthedRequest).user!
  const survey = surveyDb.getSurvey(req.params.id)
  if (!survey || survey.ownerId !== user.id) {
    res.status(404).json({ error: '调查问卷不存在' })
    return
  }
  res.json(survey)
})

/** 新增调查问卷：归属当前登录账号 */
surveyRouter.post('/', (req, res) => {
  try {
    const user = (req as AuthedRequest).user!
    const title = String(req.body?.title ?? '').trim()
    if (!title) throw new Error('请填写调查问卷标题')
    const questions = normalizeSurveyQuestions(req.body?.questions ?? [])
    validateSurveyQuestions(questions)
    const survey = surveyDb.createSurvey(user.id, title, questions, {
      intro: req.body?.intro,
      closing: req.body?.closing,
      defaultLanguage: req.body?.defaultLanguage,
      locales: req.body?.locales,
    })
    res.status(201).json(survey)
  } catch (e) {
    res.status(400).json({ error: e instanceof Error ? e.message : '保存失败' })
  }
})

surveyRouter.put('/:id', (req, res) => {
  try {
    const user = (req as AuthedRequest).user!
    const title = String(req.body?.title ?? '').trim()
    if (!title) throw new Error('请填写调查问卷标题')
    const questions = normalizeSurveyQuestions(req.body?.questions ?? [])
    validateSurveyQuestions(questions)
    const survey = surveyDb.updateSurvey(req.params.id, user.id, title, questions, {
      intro: req.body?.intro,
      closing: req.body?.closing,
      defaultLanguage: req.body?.defaultLanguage,
      locales: req.body?.locales,
    })
    if (!survey) {
      res.status(404).json({ error: '调查问卷不存在' })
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
    res.status(404).json({ error: '调查问卷不存在' })
    return
  }
  res.json({ ok: true })
})
