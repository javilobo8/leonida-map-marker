import { memo, useEffect, useRef } from 'react';
import { useUi } from '../../state/ui';
import { useAnnotations } from '../../annotations/store';
import { foundOf, text, useEgg, useVisibleEggs } from '../../eggs/query';
import { focusEgg, toggleEggFound } from '../../eggs/actions';
import type { EasterEgg } from '../../eggs/types';
import { formatDate, formatDay, useLocale, useT } from '../../i18n';
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CrosshairIcon,
  ExternalIcon,
  EyeIcon,
  EyeOffIcon,
} from '../icons';
import { LocationBadge, REQUIREMENT_ICON, StatusBadge, requirementKey } from './EggParts';

/** Everything that gives the egg away, behind one deliberate click. */
function SpoilerVault({ egg }: { egg: EasterEgg }) {
  const t = useT();
  const locale = useLocale();
  const revealed = useUi((s) => Boolean(s.revealed[egg.id]));
  const setRevealed = useUi((s) => s.setRevealed);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (revealed) contentRef.current?.focus({ preventScroll: false });
  }, [revealed]);

  if (!revealed) {
    return (
      <section className="vault" aria-label={t('eggs.spoilers')}>
        <div className="vault__seal">
          <EyeOffIcon width={20} height={20} />
          <p className="vault__text">{t('eggs.spoilersHidden')}</p>
          <button type="button" className="btn btn--vault" onClick={() => setRevealed(egg.id, true)}>
            <EyeIcon width={16} height={16} />
            {t('eggs.reveal')}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="vault is-open" aria-label={t('eggs.spoilers')}>
      <div className="vault__content" ref={contentRef} tabIndex={-1}>
        <div className="vault__head">
          <h3 className="vault__name">{text(egg.name, locale)}</h3>
          <button type="button" className="text-btn" onClick={() => setRevealed(egg.id, false)}>
            <EyeOffIcon width={15} height={15} />
            {t('eggs.hide')}
          </button>
        </div>
        <h4 className="egg-section__title">{t('eggs.what')}</h4>
        <p className="egg-section__text">{text(egg.summary, locale)}</p>
        {egg.steps.length > 0 && (
          <>
            <h4 className="egg-section__title">{t('eggs.steps')}</h4>
            <ol className="egg-steps">
              {egg.steps.map((step, index) => (
                <li key={index}>{text(step, locale)}</li>
              ))}
            </ol>
          </>
        )}
        {egg.reward && (
          <>
            <h4 className="egg-section__title">{t('eggs.reward')}</h4>
            <p className="egg-section__text">{text(egg.reward, locale)}</p>
          </>
        )}
        {egg.notes && (
          <>
            <h4 className="egg-section__title">{t('eggs.notes')}</h4>
            <p className="egg-section__text">{text(egg.notes, locale)}</p>
          </>
        )}
        <h4 className="egg-section__title">{t('eggs.sources')}</h4>
        <ul className="egg-sources">
          {egg.sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noopener noreferrer">
                <span className="egg-sources__site">{source.site}</span>
                <span className="egg-sources__title">{source.title}</span>
                <ExternalIcon width={13} height={13} />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Previous / next egg in the list as it is sorted and filtered right now. */
function EggPager({ id }: { id: string }) {
  const t = useT();
  const list = useVisibleEggs();
  const index = list.findIndex((egg) => egg.id === id);
  // Opened from the map while the filters hide it: nothing to step through.
  if (index === -1 || list.length < 2) return null;
  const prev = list[index - 1];
  const next = list[index + 1];
  return (
    <div className="egg-pager">
      <button
        type="button"
        className="icon-btn icon-btn--sm"
        disabled={!prev}
        onClick={() => prev && focusEgg(prev.id)}
        title={t('eggs.prev')}
      >
        <ChevronLeftIcon width={17} height={17} />
        <span className="sr-only">{t('eggs.prev')}</span>
      </button>
      <span className="egg-pager__pos">{t('eggs.position', { n: index + 1, total: list.length })}</span>
      <button
        type="button"
        className="icon-btn icon-btn--sm"
        disabled={!next}
        onClick={() => next && focusEgg(next.id)}
        title={t('eggs.next')}
      >
        <ChevronRightIcon width={17} height={17} />
        <span className="sr-only">{t('eggs.next')}</span>
      </button>
    </div>
  );
}

function EggDetailViewImpl({ id }: { id: string }) {
  const t = useT();
  const locale = useLocale();
  const egg = useEgg(id);
  const found = useAnnotations((s) => (egg ? foundOf(egg, s.eggs) : undefined));
  const selectEgg = useUi((s) => s.selectEgg);
  const revealed = useUi((s) => Boolean(s.revealed[id]));
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [id]);

  if (!egg) return null;
  // Source titles and addresses can name the egg: only site names until revealed.
  const sites = [...new Set(egg.sources.map((source) => source.site))].join(', ');

  return (
    <div className="view view--detail">
      <div className="view-bar">
        <button type="button" className="text-btn" onClick={() => selectEgg(null)}>
          <ArrowLeftIcon width={17} height={17} />
          {t('eggs.back')}
        </button>
        <EggPager id={id} />
      </div>

      <div className="detail egg-detail">
        <div className="egg-detail__badges">
          <StatusBadge egg={egg} always />
          <LocationBadge egg={egg} />
        </div>
        <h2 ref={headingRef} tabIndex={-1} className={found ? 'detail__title is-done' : 'detail__title'}>
          {text(egg.label, locale)}
        </h2>
        {egg.area.length > 0 && <p className="egg-detail__area">{[...egg.area].reverse().join(', ')}</p>}

        <button
          type="button"
          className={found ? 'done-btn is-done' : 'done-btn'}
          aria-pressed={Boolean(found)}
          onClick={() => toggleEggFound(egg.id)}
        >
          <span className="done-btn__check">
            <CheckIcon width={15} height={15} strokeWidth={3} />
          </span>
          <span className="done-btn__label">
            {found ? t('eggs.foundBtn') : t('eggs.markFoundBtn')}
            {found && <span className="done-btn__sub">{formatDate(found.foundAt, locale)}</span>}
          </span>
          {found && <span className="done-btn__undo">{t('eggs.unmark')}</span>}
        </button>

        <section className="egg-section">
          <h3 className="egg-section__title">{t('eggs.where')}</h3>
          <p className="egg-section__text">{text(egg.start, locale)}</p>
        </section>

        <section className="egg-section">
          <h3 className="egg-section__title">{t('eggs.requirements')}</h3>
          {egg.requirements.length === 0 ? (
            <p className="egg-section__text is-empty">{t('eggs.noRequirements')}</p>
          ) : (
            <ul className="egg-reqs">
              {egg.requirements.map((requirement, index) => {
                const Icon = REQUIREMENT_ICON[requirement.kind];
                return (
                  <li key={index} className="egg-req">
                    <span className="egg-req__icon" title={t(requirementKey(requirement.kind))}>
                      <Icon width={16} height={16} />
                    </span>
                    <span>
                      <span className="sr-only">{t(requirementKey(requirement.kind))}: </span>
                      {text(requirement.text, locale)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <SpoilerVault egg={egg} />

        {!revealed && egg.sources.length > 0 && (
          <p className="egg-detail__sources">{t('eggs.sourcesSummary', { n: egg.sources.length, sites })}</p>
        )}
        <p className="egg-detail__dates">
          <span title={t('eggs.discoveredHint')}>
            {egg.discoveredAt !== null
              ? t('eggs.discovered', { date: formatDay(egg.discoveredAt, locale) })
              : t('eggs.discoveredUnknown')}
          </span>
          <span>{t('eggs.added', { date: formatDay(egg.firstSeenAt, locale) })}</span>
          <span>{t('eggs.updated', { date: formatDate(egg.updatedAt, locale) })}</span>
        </p>
      </div>

      {egg.location && (
        <div className="view-actions">
          <button type="button" className="btn btn--ghost btn--block" onClick={() => focusEgg(egg.id, { always: true })}>
            <CrosshairIcon width={16} height={16} />
            {t('eggs.locate')}
          </button>
        </div>
      )}
    </div>
  );
}

export const EggDetailView = memo(EggDetailViewImpl);
