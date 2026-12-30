import { useEffect, useMemo, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { useUiLanguage } from '../context/UiLanguageContext'
import { isLanOrLocalHost } from '../lib/config'
import { buildSurveyFillUrl, fetchJoinInfo, type JoinInfo } from '../lib/joinUrl'

type Props = {
  surveyId: string
  title: string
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

function downloadSvgAsPng(svg: SVGSVGElement, filename: string) {
  const xml = new XMLSerializer().serializeToString(svg)
  const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const image = new Image()
  image.onload = () => {
    const size = 512
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      URL.revokeObjectURL(url)
      return
    }
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, size, size)
    ctx.drawImage(image, 0, 0, size, size)
    URL.revokeObjectURL(url)
    const link = document.createElement('a')
    link.href = canvas.toDataURL('image/png')
    link.download = filename
    link.click()
  }
  image.src = url
}

export function SurveyQrInvite({ surveyId, title }: Props) {
  const { t } = useUiLanguage()
  const qrRef = useRef<HTMLDivElement>(null)
  const [joinInfo, setJoinInfo] = useState<JoinInfo | null>(null)
  const [selectedIp, setSelectedIp] = useState('')
  const [copied, setCopied] = useState(false)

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

  const download = () => {
    const svg = qrRef.current?.querySelector('svg')
    if (!svg) return
    const safe = title.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 40) || 'survey'
    downloadSvgAsPng(svg, `${safe}-qr.png`)
  }

  return (
    <div className="rounded-2xl bg-white p-5 text-center text-kahoot-purple shadow-xl">
      <p className="text-sm font-bold text-kahoot-purple/60">{t('survey.scanFill')}</p>
      <div
        ref={qrRef}
        className="mx-auto mt-3 inline-flex flex-col items-center rounded-2xl border-2 border-kahoot-purple/20 bg-kahoot-purple/5 p-3"
      >
        <QRCodeSVG value={fillUrl} size={220} level="M" bgColor="#ffffff" fgColor="#1a1a1a" />
      </div>
      <p className="mt-2 break-all px-1 text-[11px] text-kahoot-purple/60">{fillUrl}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={() => void copy()}
          className="rounded-xl bg-kahoot-purple px-3 py-2 text-xs font-black text-white"
        >
          {copied ? t('common.copied') : t('survey.copyFillLink')}
        </button>
        <button
          type="button"
          onClick={download}
          className="rounded-xl bg-kahoot-magenta px-3 py-2 text-xs font-black text-white"
        >
          {t('survey.downloadQr')}
        </button>
      </div>
      {!useSinglePublicQr && (joinInfo?.ips?.length ?? 0) > 0 && (
        <label className="mt-3 block text-left text-[11px] font-bold text-kahoot-purple/70">
          {t('invite.lanNic')}
          <select
            value={selectedIp}
            onChange={(e) => setSelectedIp(e.target.value)}
            className="mt-1 w-full rounded-lg border-2 border-kahoot-purple/15 px-2 py-1.5 text-xs font-bold outline-none"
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
