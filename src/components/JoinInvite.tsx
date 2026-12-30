import { useEffect, useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { useUiLanguage } from '../context/UiLanguageContext'
import { isLanOrLocalHost } from '../lib/config'
import { buildJoinUrl, fetchJoinInfo, type JoinInfo } from '../lib/joinUrl'

type Props = {
  pin: string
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

export function JoinInvite({ pin }: Props) {
  const { t } = useUiLanguage()
  const [joinInfo, setJoinInfo] = useState<JoinInfo | null>(null)
  const [selectedIp, setSelectedIp] = useState('')
  const [copied, setCopied] = useState<string | null>(null)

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
  // 云端部署，或已有可用公网地址时：只展示一个公网二维码（WiFi/蜂窝通用）
  const useSinglePublicQr =
    Boolean(joinInfo?.cloudHosted) || publicOriginUsable || pageIsPublic

  const siteOrigin = useMemo(() => {
    if (publicOriginUsable && publicOrigin) return publicOrigin
    if (pageIsPublic) return window.location.origin
    return joinInfo?.publicOrigin || window.location.origin
  }, [publicOrigin, publicOriginUsable, pageIsPublic, joinInfo?.publicOrigin])

  const siteUrl = useMemo(() => buildJoinUrl(siteOrigin, pin), [siteOrigin, pin])

  const lanOrigin = useMemo(() => {
    if (selectedIp) {
      const port = joinInfo?.frontendPort || 5173
      return `http://${selectedIp}:${port}`
    }
    return joinInfo?.preferredOrigin || window.location.origin
  }, [joinInfo, selectedIp])

  const lanUrl = useMemo(() => buildJoinUrl(lanOrigin, pin), [lanOrigin, pin])

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
      window.setTimeout(() => setCopied(null), 1500)
    } catch {
      // ignore
    }
  }

  if (useSinglePublicQr) {
    return (
      <div className="space-y-4">
        <p className="text-center text-sm font-bold text-white/80">{t('invite.cloudHint')}</p>
        <div className="mx-auto grid max-w-2xl gap-4 sm:grid-cols-2">
          <div className="rounded-2xl bg-white p-5 text-center text-kahoot-purple shadow-xl">
            <p className="text-base font-bold text-kahoot-purple/85 sm:text-sm sm:text-kahoot-purple/60">{t('invite.pinLabel')}</p>
            <div className="animate-pulse-pin my-4 font-display text-4xl font-black tracking-[0.2em] sm:text-5xl">
              {pin}
            </div>
            <button
              type="button"
              onClick={() => void copy('pin', pin)}
              className="rounded-xl bg-kahoot-purple px-4 py-2 text-sm font-black text-white hover:bg-kahoot-purple-light"
            >
              {copied === 'pin' ? t('common.copied') : t('invite.copyPin')}
            </button>
          </div>
          <div className="rounded-2xl bg-white p-5 text-center text-kahoot-purple shadow-xl">
            <p className="text-base font-bold text-kahoot-purple/85 sm:text-sm sm:text-kahoot-purple/60">{t('invite.scanJoin')}</p>
            <div className="mx-auto mt-3 inline-flex flex-col items-center rounded-2xl border-2 border-kahoot-purple/20 bg-kahoot-purple/5 p-3">
              <QRCodeSVG value={siteUrl} size={168} level="M" bgColor="#ffffff" fgColor="#1a1a1a" />
            </div>
            <p className="mt-2 break-all px-1 text-sm font-bold leading-relaxed text-kahoot-purple/80 sm:text-[11px] sm:font-normal sm:text-kahoot-purple/60">{siteUrl}</p>
            <button
              type="button"
              onClick={() => void copy('site', siteUrl)}
              className="mt-2 min-h-11 rounded-xl bg-kahoot-purple px-4 py-2.5 text-base font-black text-white sm:min-h-0 sm:px-3 sm:py-2 sm:text-xs"
            >
              {copied === 'site' ? t('common.copied') : t('invite.copyLink')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <p className="text-center text-sm font-bold text-white/80">{t('invite.lanOnlyHint')}</p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-white p-5 text-center text-kahoot-purple shadow-xl">
          <p className="text-base font-bold text-kahoot-purple/85 sm:text-sm sm:text-kahoot-purple/60">{t('invite.pinLabel')}</p>
          <div className="animate-pulse-pin my-4 font-display text-4xl font-black tracking-[0.2em] sm:text-5xl">
            {pin}
          </div>
            <p className="mb-4 text-sm text-kahoot-purple/80 sm:text-xs sm:text-kahoot-purple/70">{t('invite.pinHelpLan')}</p>
          <button
            type="button"
            onClick={() => void copy('pin', pin)}
            className="rounded-xl bg-kahoot-purple px-4 py-2 text-sm font-black text-white hover:bg-kahoot-purple-light"
          >
            {copied === 'pin' ? t('common.copied') : t('invite.copyPin')}
          </button>
        </div>

        <div className="rounded-2xl bg-white p-5 text-center text-kahoot-purple shadow-xl">
            <p className="text-base font-bold text-kahoot-purple/85 sm:text-sm sm:text-kahoot-purple/60">{t('invite.wifiLabel')}</p>
          <div className="mx-auto mt-3 inline-flex flex-col items-center rounded-2xl border-2 border-kahoot-purple/20 bg-kahoot-purple/5 p-3">
            <div className="mb-2 text-sm font-black text-kahoot-purple sm:text-xs">{t('invite.wifiScan')}</div>
            <QRCodeSVG value={lanUrl} size={148} level="M" bgColor="#ffffff" fgColor="#1a1a1a" />
          </div>
          <p className="mt-2 break-all px-1 text-sm font-bold leading-relaxed text-kahoot-purple/80 sm:text-[11px] sm:font-normal sm:text-kahoot-purple/60">{lanUrl}</p>
          <button
            type="button"
            onClick={() => void copy('lan', lanUrl)}
            className="mt-2 min-h-11 rounded-xl bg-kahoot-purple px-4 py-2.5 text-base font-black text-white sm:min-h-0 sm:px-3 sm:py-2 sm:text-xs"
          >
            {copied === 'lan' ? t('common.copied') : t('invite.copyWifi')}
          </button>
          {(joinInfo?.ips?.length ?? 0) > 0 && (
            <label className="mt-3 block text-left text-sm font-bold text-kahoot-purple/85 sm:text-[11px] sm:text-kahoot-purple/70">
              {t('invite.lanNic')}
              <select
                value={selectedIp}
                onChange={(e) => setSelectedIp(e.target.value)}
                className="mt-1 w-full rounded-lg border-2 border-kahoot-purple/20 px-3 py-2.5 text-base font-bold outline-none sm:border-kahoot-purple/15 sm:px-2 sm:py-1.5 sm:text-xs"
              >
                {joinInfo!.ips.map((ip) => (
                  <option key={ip.address} value={ip.address}>
                    {ip.address}（{ip.name}）
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
    </div>
  )
}
