import { useEffect, useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { useUiLanguage } from '../context/UiLanguageContext'
import { isLanOrLocalHost } from '../lib/config'
import { buildDrawJoinUrl, fetchJoinInfo, type JoinInfo } from '../lib/joinUrl'

type Props = {
  code: string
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

export function DrawInvite({ code }: Props) {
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
  const useSinglePublicQr =
    Boolean(joinInfo?.cloudHosted) || publicOriginUsable || pageIsPublic

  const siteOrigin = useMemo(() => {
    if (publicOriginUsable && publicOrigin) return publicOrigin
    if (pageIsPublic) return window.location.origin
    return joinInfo?.publicOrigin || window.location.origin
  }, [publicOrigin, publicOriginUsable, pageIsPublic, joinInfo?.publicOrigin])

  const siteUrl = useMemo(() => buildDrawJoinUrl(siteOrigin, code), [siteOrigin, code])

  const lanOrigin = useMemo(() => {
    if (selectedIp) {
      const port = joinInfo?.frontendPort || 5173
      return `http://${selectedIp}:${port}`
    }
    return joinInfo?.preferredOrigin || window.location.origin
  }, [joinInfo, selectedIp])

  const lanUrl = useMemo(() => buildDrawJoinUrl(lanOrigin, code), [lanOrigin, code])

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
      window.setTimeout(() => setCopied(null), 1500)
    } catch {
      // ignore
    }
  }

  const qrUrl = useSinglePublicQr ? siteUrl : lanUrl

  return (
    <div className="space-y-4">
      <p className="text-center text-sm font-bold text-white/80">
        {useSinglePublicQr ? t('draw.inviteCloud') : t('draw.inviteLan')}
      </p>
      <div className="mx-auto grid max-w-2xl gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-white p-5 text-center text-kahoot-purple shadow-xl">
          <p className="text-sm font-bold text-kahoot-purple/60">{t('draw.codeLabel')}</p>
          <div className="animate-pulse-pin my-4 whitespace-nowrap font-display text-3xl font-black tracking-[0.12em] sm:text-4xl">
            {code}
          </div>
          <p className="mb-4 text-xs text-kahoot-purple/70">{t('draw.codeHelp')}</p>
          <button
            type="button"
            onClick={() => void copy('code', code)}
            className="rounded-xl bg-kahoot-purple px-4 py-2 text-sm font-black text-white hover:bg-kahoot-purple-light"
          >
            {copied === 'code' ? t('common.copied') : t('draw.copyCode')}
          </button>
        </div>
        <div className="rounded-2xl bg-white p-5 text-center text-kahoot-purple shadow-xl">
          <p className="text-sm font-bold text-kahoot-purple/60">{t('draw.scanJoin')}</p>
          <div className="mx-auto mt-3 inline-flex flex-col items-center rounded-2xl border-2 border-kahoot-purple/20 bg-kahoot-purple/5 p-3">
            <QRCodeSVG value={qrUrl} size={168} level="M" bgColor="#ffffff" fgColor="#1a1a1a" />
          </div>
          <p className="mt-2 break-all px-1 text-[11px] text-kahoot-purple/60">{qrUrl}</p>
          <button
            type="button"
            onClick={() => void copy('link', qrUrl)}
            className="mt-2 rounded-xl bg-kahoot-purple px-3 py-2 text-xs font-black text-white"
          >
            {copied === 'link' ? t('common.copied') : t('draw.copyLink')}
          </button>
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
