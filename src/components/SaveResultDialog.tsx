import { useUiLanguage } from '../context/UiLanguageContext'

type Props = {
  kind: 'success' | 'failure'
  onBackMenu: () => void
  onContinue: () => void
  onCloseFailure: () => void
}

export function SaveResultDialog({ kind, onBackMenu, onContinue, onCloseFailure }: Props) {
  const { t } = useUiLanguage()
  const success = kind === 'success'

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 px-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-result-title"
        className="w-full max-w-sm rounded-2xl bg-white p-6 text-center text-kahoot-purple shadow-xl"
      >
        <h2 id="save-result-title" className="text-2xl font-black">
          {success ? t('draw.saveSuccess') : t('draw.saveFailed')}
        </h2>
        {success ? (
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onBackMenu}
              className="rounded-xl bg-kahoot-purple px-3 py-3 text-sm font-black text-white"
            >
              {t('draw.backMenu')}
            </button>
            <button
              type="button"
              onClick={onContinue}
              className="rounded-xl bg-kahoot-magenta px-3 py-3 text-sm font-black text-white"
            >
              {t('draw.continueAdd')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onCloseFailure}
            className="mt-5 w-full rounded-xl bg-kahoot-purple px-3 py-3 text-sm font-black text-white"
          >
            {t('draw.closePopup')}
          </button>
        )}
      </div>
    </div>
  )
}
