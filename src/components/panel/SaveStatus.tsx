import { memo } from 'react';
import { useAnnotations } from '../../annotations/store';
import { useT } from '../../i18n';
import { AlertIcon, CloudCheckIcon } from '../icons';

function SaveStatusImpl() {
  const t = useT();
  const storage = useAnnotations((s) => s.storage);
  const saveState = useAnnotations((s) => s.saveState);
  const loaded = useAnnotations((s) => s.loaded);

  if (!loaded) return <span className="save-status">{t('save.loading')}</span>;

  if (saveState === 'error') {
    return (
      <span className="save-status is-error" title={t('save.errorHint')}>
        <AlertIcon width={15} height={15} />
        {t('save.error')}
      </span>
    );
  }
  if (saveState === 'saving') return <span className="save-status">{t('save.saving')}</span>;

  return storage === 'file' ? (
    <span className="save-status" title="data/annotations.json">
      <CloudCheckIcon width={15} height={15} />
      {t('save.disk')}
    </span>
  ) : (
    <span className="save-status is-warn" title={t('save.browserHint')}>
      <AlertIcon width={15} height={15} />
      {t('save.browser')}
    </span>
  );
}

export const SaveStatus = memo(SaveStatusImpl);
