/* Small pieces shared by the easter egg list and detail views. */
import type { ComponentType, SVGProps } from 'react';
import type { EasterEgg, RequirementKind } from '../../eggs/types';
import { useT } from '../../i18n';
import { AreaIcon, ClockIcon, CloudIcon, FlagIcon, InfoIcon, KeyIcon, MapPinIcon, UserIcon } from '../icons';

export const REQUIREMENT_ICON: Record<RequirementKind, ComponentType<SVGProps<SVGSVGElement>>> = {
  time: ClockIcon,
  weather: CloudIcon,
  story: FlagIcon,
  character: UserIcon,
  item: KeyIcon,
  other: InfoIcon,
};

export const requirementKey = (kind: RequirementKind) => `eggs.req.${kind}` as const;

/** "Confirmed" stays implicit in lists; the other two always say so. */
export function StatusBadge({ egg, always = false }: { egg: EasterEgg; always?: boolean }) {
  const t = useT();
  if (egg.status === 'confirmed' && !always) return null;
  const label = t(`eggs.${egg.status}`);
  const hint =
    egg.status === 'unconfirmed' ? t('eggs.unconfirmedHint') : egg.status === 'debunked' ? t('eggs.debunkedHint') : undefined;
  return (
    <span className={`egg-badge egg-badge--${egg.status}`} title={hint}>
      {label}
    </span>
  );
}

export function LocationBadge({ egg }: { egg: EasterEgg }) {
  const t = useT();
  if (!egg.location) return <span className="egg-loc is-none">{t('eggs.noLocation')}</span>;
  const exact = egg.location.precision === 'exact';
  const Icon = exact ? MapPinIcon : AreaIcon;
  return (
    <span className="egg-loc">
      <Icon width={14} height={14} />
      {exact ? t('eggs.exact') : t('eggs.approx')}
    </span>
  );
}
