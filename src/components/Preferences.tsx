import { Monitor, Moon, Sun } from 'lucide-react'
import { languageNames, supportedLangs, useI18n, type Lang } from '../lib/i18n'
import { useTheme } from '../lib/theme'

const themeIcons = { light: Sun, dark: Moon, system: Monitor } as const

export function PreferencesBar({ fixed = true }: { fixed?: boolean }) {
  const { t, lang, setLang } = useI18n()
  const { theme, cycle } = useTheme()
  const ThemeIcon = themeIcons[theme]
  const themeLabel =
    theme === 'light' ? t.preferences.themeLight : theme === 'dark' ? t.preferences.themeDark : t.preferences.themeSystem
  return (
    <div className={fixed ? 'preferences-bar' : 'preferences-bar inline'}>
      <button
        type="button"
        className="icon-button preferences-theme"
        title={t.preferences.themeToggleLabel(themeLabel)}
        aria-label={t.preferences.themeToggleLabel(themeLabel)}
        onClick={cycle}
      >
        <ThemeIcon size={16} />
      </button>
      <label className="sr-only" htmlFor="preferences-lang">
        {t.preferences.languageLabel}
      </label>
      <select
        id="preferences-lang"
        className="preferences-lang"
        value={lang}
        onChange={(event) => setLang(event.target.value as Lang)}
        aria-label={t.preferences.languageLabel}
      >
        {supportedLangs.map((code) => (
          <option key={code} value={code}>
            {languageNames[code]}
          </option>
        ))}
      </select>
    </div>
  )
}
