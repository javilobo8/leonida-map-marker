import { memo } from 'react';
import { LOCALES, useLocaleStore, useT, type Locale } from '../i18n';

const NAMES: Record<Locale, string> = { es: 'Español', en: 'English' };

/** ES | EN toggle. Changes the language live, without reloading or losing state. */
function LanguageSwitchImpl() {
  const t = useT();
  const locale = useLocaleStore((s) => s.locale);
  const setLocale = useLocaleStore((s) => s.setLocale);

  return (
    <div className="lang" role="radiogroup" aria-label={t('language.label')}>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          lang={l}
          aria-checked={locale === l}
          className={locale === l ? 'lang__btn is-active' : 'lang__btn'}
          onClick={() => setLocale(l)}
          title={NAMES[l]}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export const LanguageSwitch = memo(LanguageSwitchImpl);
