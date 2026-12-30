import type { SurveyOptionShare } from '../lib/surveyDistribution'

const SURVEY_CHART_COLORS = [
  '#e21b3c',
  '#1368ce',
  '#d89e00',
  '#26890c',
  '#c039f3',
  '#ff6b35',
  '#00a3a1',
  '#7b2cbf',
  '#ef476f',
  '#118ab2',
  '#06d6a0',
  '#f4a261',
  '#9b5de5',
  '#2a9d8f',
  '#e76f51',
  '#457b9d',
  '#bc6c25',
  '#6d597a',
  '#588157',
  '#bc4749',
]

function surveyChartColor(index: number) {
  return SURVEY_CHART_COLORS[index % SURVEY_CHART_COLORS.length]
}

export function SurveyBarChart({
  options,
  shareLabel,
}: {
  options: SurveyOptionShare[]
  shareLabel: (row: SurveyOptionShare) => string
}) {
  return (
    <ul className="space-y-4">
      {options.map((row) => (
        <li key={`${row.index}-${row.label}`} className="space-y-2">
          <div className="flex items-start gap-3">
            <span
              className="mt-1 h-4 w-4 shrink-0 rounded-full"
              style={{ background: surveyChartColor(row.index) }}
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <p className="break-words text-base font-black leading-snug sm:text-sm">{row.label}</p>
              <p className="text-base font-bold text-kahoot-purple/85 sm:text-sm sm:text-kahoot-purple/80">
                {shareLabel(row)}
              </p>
            </div>
          </div>
          <div className="h-4 overflow-hidden rounded-full bg-kahoot-purple/10">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.max(0, Math.min(100, row.percent))}%`,
                background: surveyChartColor(row.index),
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}
