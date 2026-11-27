import { memo } from 'react';
import { REPO_URL } from '../app-info';
import { useT } from '../i18n';
import { GitHubIcon } from './icons';

/** Link to the source repository. `variant="icon"` is a compact icon button. */
function GitHubLinkImpl({ variant = 'text' }: { variant?: 'text' | 'icon' }) {
  const t = useT();
  if (variant === 'icon') {
    return (
      <a
        className="icon-btn icon-btn--sm gh-link"
        href={REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        title={t('github.source')}
      >
        <GitHubIcon width={17} height={17} />
        <span className="sr-only">{t('github.source')}</span>
      </a>
    );
  }
  return (
    <a className="gh-text-link" href={REPO_URL} target="_blank" rel="noopener noreferrer">
      <GitHubIcon width={12} height={12} />
      {t('github.short')}
    </a>
  );
}

export const GitHubLink = memo(GitHubLinkImpl);
