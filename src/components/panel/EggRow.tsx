import { memo, type ComponentType, type SVGProps } from 'react';
import { useUi } from '../../state/ui';
import type { EasterEgg } from '../../eggs/types';
import { areaLabel, text, useEggFound } from '../../eggs/query';
import { focusEgg, toggleEggFound } from '../../eggs/actions';
import { useLocale, useT } from '../../i18n';
import { CompleteToggle } from './CompleteToggle';
import { AreaIcon, MapPinIcon } from '../icons';
import { REQUIREMENT_ICON, StatusBadge, requirementKey } from './EggParts';
import { useEggsSeen } from '../../eggs/seen';
import { isNewEgg } from '../../eggs/listing';

function MetaIcon({ Icon, label }: { Icon: ComponentType<SVGProps<SVGSVGElement>>; label: string }) {
  return (
    <span className="egg-row__icon" title={label}>
      <Icon width={14} height={14} />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** One egg in the list: only spoiler-free fields. */
function EggRowImpl({ egg }: { egg: EasterEgg }) {
  const t = useT();
  const locale = useLocale();
  const found = Boolean(useEggFound(egg));
  const hovered = useUi((s) => s.hoveredEggId === egg.id);
  const selected = useUi((s) => s.selectedEggId === egg.id);
  const isNew = useEggsSeen((s) => isNewEgg(egg, s.newSince));
  const label = text(egg.label, locale);
  const area = areaLabel(egg);
  const kinds = [...new Set(egg.requirements.map((r) => r.kind))];

  const className = ['row', 'egg-row', found && 'is-done', hovered && 'is-hovered', selected && 'is-selected']
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={className}
      onMouseEnter={() => useUi.getState().setHoveredEgg(egg.id)}
      onMouseLeave={() => useUi.getState().setHoveredEgg(null)}
    >
      <CompleteToggle
        checked={found}
        onToggle={() => toggleEggFound(egg.id)}
        label={found ? t('eggs.markPending', { label }) : t('eggs.markFound', { label })}
      />
      <button type="button" className="row__main" onClick={() => focusEgg(egg.id)}>
        <span className="row__title">{label}</span>
        {area && <span className="row__desc">{area}</span>}
        <span className="row__meta egg-row__meta">
          {egg.location && (
            <MetaIcon
              Icon={egg.location.precision === 'exact' ? MapPinIcon : AreaIcon}
              label={egg.location.precision === 'exact' ? t('eggs.exact') : t('eggs.approx')}
            />
          )}
          {kinds.map((kind) => (
            <MetaIcon key={kind} Icon={REQUIREMENT_ICON[kind]} label={t(requirementKey(kind))} />
          ))}
          <StatusBadge egg={egg} />
          {isNew && (
            <span className="egg-badge egg-badge--new" title={t('eggs.newHint')}>
              {t('eggs.new')}
            </span>
          )}
        </span>
      </button>
    </div>
  );
}

export const EggRow = memo(EggRowImpl);
