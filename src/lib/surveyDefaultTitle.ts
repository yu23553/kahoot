import { translate, UI_LANGUAGES } from '../i18n/translations'

const DEFAULT_TITLES = new Set(UI_LANGUAGES.map((item) => translate(item.code, 'survey.defaultTitle')))

/** 未保存的新建问卷若仍是某种语言的默认标题，切换问卷内容语言时跟着改。已保存标题不改。 */
export function isSurveyDefaultTitle(title: string) {
  return DEFAULT_TITLES.has(title.trim())
}
