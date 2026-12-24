type FsDocument = Document & {
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => Promise<void> | void
  webkitCancelFullScreen?: () => Promise<void> | void
}

type FsElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void
  webkitRequestFullScreen?: () => Promise<void> | void
}

export function isPlayFullscreen(): boolean {
  const doc = document as FsDocument
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement)
}

export function canUsePlayFullscreen(): boolean {
  const el = document.documentElement as FsElement
  return Boolean(
    el.requestFullscreen || el.webkitRequestFullscreen || el.webkitRequestFullScreen,
  )
}

export async function enterPlayFullscreen(): Promise<boolean> {
  if (isPlayFullscreen()) return true
  const el = document.documentElement as FsElement
  try {
    if (el.requestFullscreen) {
      await el.requestFullscreen()
    } else if (el.webkitRequestFullscreen) {
      await el.webkitRequestFullscreen()
    } else if (el.webkitRequestFullScreen) {
      await el.webkitRequestFullScreen()
    } else {
      return false
    }
    return isPlayFullscreen()
  } catch {
    return false
  }
}

export async function exitPlayFullscreen(): Promise<void> {
  if (!isPlayFullscreen()) return
  const doc = document as FsDocument
  try {
    if (doc.exitFullscreen) await doc.exitFullscreen()
    else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen()
    else if (doc.webkitCancelFullScreen) await doc.webkitCancelFullScreen()
  } catch {
    // 退出失败时保持当前页面，不影响答题或抽签
  }
}
