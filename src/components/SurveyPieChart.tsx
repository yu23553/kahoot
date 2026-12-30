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

function polar(cx: number, cy: number, radius: number, angle: number) {
  const rad = ((angle - 90) * Math.PI) / 180
  return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) }
}

function slicePath(cx: number, cy: number, radius: number, start: number, end: number) {
  const sweep = end - start
  if (sweep >= 359.99) {
    return `M ${cx} ${cy - radius} A ${radius} ${radius} 0 1 1 ${cx} ${cy + radius} A ${radius} ${radius} 0 1 1 ${cx} ${cy - radius} Z`
  }
  const from = polar(cx, cy, radius, start)
  const to = polar(cx, cy, radius, end)
  const large = sweep > 180 ? 1 : 0
  return `M ${cx} ${cy} L ${from.x} ${from.y} A ${radius} ${radius} 0 ${large} 1 ${to.x} ${to.y} Z`
}

export function SurveyPieChart({
  options,
  answeredLabel,
  shareLabel,
}: {
  options: SurveyOptionShare[]
  answeredLabel: string
  shareLabel: (row: SurveyOptionShare) => string
}) {
  const size = 240
  const radius = 108
  const cx = size / 2
  const cy = size / 2
  const slices = options
    .filter((row) => row.count > 0)
    .reduce<Array<SurveyOptionShare & { start: number; end: number }>>((list, row) => {
      const start = list.length ? list[list.length - 1].end : 0
      const sweep = (row.percent / 100) * 360
      list.push({ ...row, start, end: start + sweep })
      return list
    }, [])

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start sm:gap-6">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-52 w-52 shrink-0 sm:h-56 sm:w-56"
        role="img"
        aria-label={answeredLabel}
      >
        {slices.length === 0 ? (
          <circle cx={cx} cy={cy} r={radius} fill="#e8e0f5" />
        ) : (
          slices.map((slice) => (
            <path
              key={`${slice.index}-${slice.label}`}
              d={slicePath(cx, cy, radius, slice.start, slice.end)}
              fill={surveyChartColor(slice.index)}
              stroke="#fff"
              strokeWidth="2"
            />
          ))
        )}
      </svg>
      <ul className="w-full min-w-0 space-y-3">
        {options.map((row) => (
          <li key={`${row.index}-${row.label}`} className="flex items-start gap-3">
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
          </li>
        ))}
      </ul>
    </div>
  )
}
