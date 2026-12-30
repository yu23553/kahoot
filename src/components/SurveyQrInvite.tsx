import { useEffect, useMemo, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { useUiLanguage } from '../context/UiLanguageContext'
import { isLanOrLocalHost } from '../lib/config'
import { buildSurveyFillUrl, fetchJoinInfo, type JoinInfo } from '../lib/joinUrl'
import { downloadSurveyQrPoster } from '../lib/surveyQrPoster'

type Props = {
  surveyId: string
  title: string
  intro?: string
}

function hostnameOf(originOrHost: string) {
  try {
    if (originOrHost.includes('://')) return new URL(originOrHost).hostname
    return originOrHost.split(':')[0] || originOrHost
  } catch {
    return originOrHost
  }
}

function isPublicAccessOrigin(origin: string | null | undefined) {
  if (!origin) return false
  return !isLanOrLocalHost(hostnameOf(origin))
}

export function SurveyQrInvite({ surveyId, title, intro }: Props) {
  const { t } = useUiLanguage()
  const qrRef = useRef<HTMLDivElement>(null)
  const [joinInfo, setJoinInfo] = useState<JoinInfo | null>(null)
  const [selectedIp, setSelectedIp] = useState('')
  const [copied, setCopied] = useState(false)
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    let alive = true
    const load = () => {
      void fetchJoinInfo().then((info) => {
        if (!alive || !info) return
        setJoinInfo(info)
        if (info.ips?.length) {
          setSelectedIp((prev) => prev || info.ips[0].address)
        }
      })
    }
    load()
    const timer = window.setInterval(load, 4000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [])

  const pageIsPublic = !isLanOrLocalHost(window.location.hostname)
  const publicOrigin = joinInfo?.publicOrigin || null
  const publicOriginUsable = isPublicAccessOrigin(publicOrigin)
  const useSinglePublicQr = Boolean(joinInfo?.cloudHosted) || publicOriginUsable || pageIsPublic

  const siteOrigin = useMemo(() => {
    if (publicOriginUsable && publicOrigin) return publicOrigin
    if (pageIsPublic) return window.location.origin
    return joinInfo?.publicOrigin || window.location.origin
  }, [publicOrigin, publicOriginUsable, pageIsPublic, joinInfo?.publicOrigin])

  const lanOrigin = useMemo(() => {
    if (selectedIp) {
      const port = joinInfo?.frontendPort || 5173
      return `http://${selectedIp}:${port}`
    }
    return joinInfo?.preferredOrigin || window.location.origin
  }, [joinInfo, selectedIp])

  const fillUrl = useMemo(
    () => buildSurveyFillUrl(useSinglePublicQr ? siteOrigin : lanOrigin, surveyId),
    [useSinglePublicQr, siteOrigin, lanOrigin, surveyId],
  )

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fillUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // ignore
    }
  }

  const download = async () => {
    const svg = qrRef.current?.querySelector('svg')
    if (!svg || downloading) return
    setDownloading(true)
    try {
      await downloadSurveyQrPoster({
        title,
        intro,
        fillUrl,
        qrSvg: svg,
        t,
      })
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="rounded-2xl bg-white p-5 text-center text-kahoot-purple shadow-xl">
      <p className="text-base font-bold text-kahoot-purple/85 sm:text-sm sm:text-kahoot-purple/60">{t('survey.scanFill')}</p>
      <div
        ref={qrRef}
        className="mx-auto mt-3 inline-flex flex-col items-center rounded-2xl border-2 border-kahoot-purple/20 bg-kahoot-purple/5 p-3"
      >
        <QRCodeSVG value={fillUrl} size={220} level="M" bgColor="#ffffff" fgColor="#1a1a1a" />
      </div>
      <p className="mt-3 break-all px-1 text-sm font-bold leading-relaxed text-kahoot-purple/80 sm:mt-2 sm:text-[11px] sm:font-normal sm:text-kahoot-purple/60">{fillUrl}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-3 sm:mt-3 sm:gap-2">
        <button
          type="button"
          onClick={() => void copy()}
          className="min-h-12 rounded-xl bg-kahoot-purple px-4 py-3 text-base font-black text-white sm:min-h-0 sm:px-3 sm:py-2 sm:text-xs"
        >
          {copied ? t('common.copied') : t('survey.copyFillLink')}
        </button>
        <button
          type="button"
          disabled={downloading}
          onClick={() => void download()}
          className="min-h-12 rounded-xl bg-kahoot-magenta px-4 py-3 text-base font-black text-white disabled:opacity-60 sm:min-h-0 sm:px-3 sm:py-2 sm:text-xs"
        >
          {t('survey.downloadQr')}
        </button>
      </div>
      {!useSinglePublicQr && (joinInfo?.ips?.length ?? 0) > 0 && (
        <label className="mt-4 block text-left text-sm font-bold text-kahoot-purple/85 sm:mt-3 sm:text-[11px] sm:text-kahoot-purple/70">
          {t('invite.lanNic')}
          <select
            value={selectedIp}
            onChange={(e) => setSelectedIp(e.target.value)}
            className="mt-1 w-full rounded-lg border-2 border-kahoot-purple/20 px-3 py-2.5 text-base font-bold outline-none sm:px-2 sm:py-1.5 sm:text-xs"
          >
            {joinInfo!.ips.map((ip) => (
              <option key={ip.address} value={ip.address}>
                {ip.address} ({ip.name})
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}
