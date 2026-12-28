import { useTranslation } from 'react-i18next';
import { LANGS, useLang } from '../../i18n';
import { cn } from '../../lib/format';

const NAMES = { fr: 'Français', en: 'English', ar: 'العربية' };
const SHORT = { fr: 'FR', en: 'EN', ar: 'ع' };

export function LangSwitch({ className, long }: { className?: string; long?: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = useLang();
  return (
    <div role="group" aria-label={t('nav.language')} className={cn('flex items-center', className)}>
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={lang === l}
          aria-label={NAMES[l]}
          onClick={() => void i18n.changeLanguage(l)}
          className="min-h-11 min-w-9 px-1.5 text-[0.95rem] opacity-65 hover:opacity-100 aria-pressed:font-bold aria-pressed:opacity-100"
        >
          {long ? NAMES[l] : SHORT[l]}
        </button>
      ))}
    </div>
  );
}
