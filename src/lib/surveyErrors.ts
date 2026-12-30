import { useCallback, useState } from 'react'
import { useUiLanguage } from '../context/UiLanguageContext'

type TFn = (key: string, params?: Record<string, string | number>) => string

type SurveyMessage = {
  key?: string
  params?: Record<string, string | number>
  raw?: string
}

/** 服务端问卷接口目前固定返回中文。界面按当前网站语言显示。 */
const SURVEY_ERROR_KEYS: Record<string, string> = {
  调查问卷不存在: 'survey.fillMissing',
  请填写调查问卷标题: 'survey.needTitle',
  请填写每一道题目: 'survey.needEveryQuestion',
  '请为选择题、排序题和量表题填写至少两个选项': 'survey.needOptions',
  '多选题最多只能选 2 项或 3 项': 'survey.multiMaxInvalid',
  多选题最多可选数量无效: 'survey.multiMaxInvalid',
  请为矩阵题填写每一行: 'survey.needMatrixRows',
  显示条件必须引用前面的题目: 'survey.showIfMustEarlier',
  '显示条件只能根据单选、多选或量表题': 'survey.showIfSourceType',
  显示条件的选项无效: 'survey.showIfBadOption',
  '跳题只能设在单选、多选或量表题上': 'survey.jumpOnlyChoice',
  跳题选项无效: 'survey.jumpBadOption',
  跳题目标必须是后面的题目: 'survey.jumpTargetLater',
  关联选项只能用在带选项的题目上: 'survey.linkedNeedOptions',
  关联题必须引用前面的题目: 'survey.linkedMustEarlier',
  '关联题只能根据单选、多选或量表题': 'survey.linkedSourceType',
  答卷格式无效: 'survey.invalidAnswers',
  多选题超过可选上限: 'survey.multiOverMax',
  请完成全部必答题: 'survey.needAllRequired',
  答卷选项无效: 'survey.invalidOption',
  保存失败: 'survey.saveFailed',
  更新失败: 'survey.updateFailed',
  提交失败: 'survey.submitFailed',
  未登录: 'survey.needLogin',
  登录已过期: 'survey.loginExpired',
}

export function surveyErrorMessage(error: unknown, fallbackKey: string): SurveyMessage {
  const message = error instanceof Error ? error.message : ''
  const mapped = SURVEY_ERROR_KEYS[message]
  if (mapped) return { key: mapped }
  if (!message || /^请求失败 \(\d+\)$/.test(message)) return { key: fallbackKey }
  return { raw: message }
}

export function surveyErrorText(error: unknown, t: TFn, fallbackKey: string) {
  const message = surveyErrorMessage(error, fallbackKey)
  if (message.key) return t(message.key, message.params)
  return message.raw || t(fallbackKey)
}

export function useSurveyMessage() {
  const { t } = useUiLanguage()
  const [message, setMessage] = useState<SurveyMessage | null>(null)

  const text = message?.key ? t(message.key, message.params) : message?.raw || ''

  const clear = useCallback(() => setMessage(null), [])
  const setKey = useCallback((key: string, params?: Record<string, string | number>) => {
    setMessage({ key, params })
  }, [])
  const setFromError = useCallback((error: unknown, fallbackKey: string) => {
    setMessage(surveyErrorMessage(error, fallbackKey))
  }, [])

  return { text, clear, setKey, setFromError }
}
