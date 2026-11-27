import { memo, useEffect } from 'react';
import { useEggData } from '../../eggs/data';
import { probeUpdater, startUpdate, useUpdater } from '../../eggs/updater';
import { formatRelative, useLocale, useT } from '../../i18n';
import { RefreshIcon } from '../icons';

export function useUpdaterAvailable(): boolean {
  useEffect(() => {
    void probeUpdater();
  }, []);
  return useUpdater((s) => s.available === true);
}

/**
 * When the list was last updated, and (only with the local server) a button
 * to look for new easter eggs. Progress shows counts only: search queries and
 * page addresses would give the eggs away.
 */
function EggUpdaterImpl() {
  const t = useT();
  const locale = useLocale();
  const available = useUpdaterAvailable();
  const status = useUpdater((s) => s.status);
  const starting = useUpdater((s) => s.starting);
  const updatedAt = useEggData((s) => s.doc.updatedAt);
  const running = Boolean(status?.running);

  if (!available && !updatedAt) return null;

  return (
    <div className={running ? 'egg-updater is-running' : 'egg-updater'} aria-live="polite">
      <span className="egg-updater__text">
        {running ? (
          <>
            <span className="egg-updater__title">{t('eggs.checking')}</span>
            <span className="egg-updater__sub">
              {t('eggs.checkingProgress', { searches: status?.searches ?? 0, pages: status?.pages ?? 0 })}
            </span>
          </>
        ) : (
          updatedAt > 0 && (
            <span className="egg-updater__sub">{t('eggs.updatedAt', { time: formatRelative(updatedAt, locale) })}</span>
          )
        )}
      </span>
      {available && (
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() => void startUpdate()}
          disabled={running || starting}
          title={t('eggs.checkHint')}
        >
          <RefreshIcon width={15} height={15} className={running ? 'spin' : undefined} />
          {t('eggs.check')}
        </button>
      )}
    </div>
  );
}

export const EggUpdater = memo(EggUpdaterImpl);
