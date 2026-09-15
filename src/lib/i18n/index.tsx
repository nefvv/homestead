import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { de, enUS, ja, ko, ru, type Locale } from 'date-fns/locale'
import { en, type Dictionary } from './en'
import { de as deDict } from './de'
import { ja as jaDict } from './ja'
import { ko as koDict } from './ko'
import { ru as ruDict } from './ru'

export type Lang = 'en' | 'de' | 'ja' | 'ko' | 'ru'
const key = 'homestead:lang'

const dictionaries: Record<Lang, Dictionary> = { en, de: deDict, ja: jaDict, ko: koDict, ru: ruDict }
const dateLocales: Record<Lang, Locale> = { en: enUS, de, ja, ko, ru }
// BCP-47 tags for Intl.NumberFormat (currency formatting). English keeps the
// existing en-IE convention (symbol-first, matches the app's prior output).
const intlLocales: Record<Lang, string> = {
  en: 'en-IE',
  de: 'de-DE',
  ja: 'ja-JP',
  ko: 'ko-KR',
  ru: 'ru-RU',
}
const supported: Lang[] = ['en', 'de', 'ja', 'ko', 'ru']

function detectLang(): Lang {
  try {
    const stored = localStorage.getItem(key)
    if (stored && supported.includes(stored as Lang)) return stored as Lang
  } catch {
    // ignore
  }
  const browser = navigator.language?.slice(0, 2).toLowerCase()
  return supported.includes(browser as Lang) ? (browser as Lang) : 'en'
}

type I18nContextValue = {
  lang: Lang
  setLang: (lang: Lang) => void
  t: Dictionary
  dateLocale: Locale
  intlLocale: string
}

const I18nContext = createContext<I18nContextValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detectLang)
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  const setLang = (next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem(key, next)
    } catch {
      // Storage unavailable; language still applies for this session.
    }
  }
  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang,
      t: dictionaries[lang],
      dateLocale: dateLocales[lang],
      intlLocale: intlLocales[lang],
    }),
    [lang],
  )
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const context = useContext(I18nContext)
  if (!context) throw new Error('useI18n must be used within I18nProvider')
  return context
}

export const languageNames: Record<Lang, string> = {
  en: 'English',
  de: 'Deutsch',
  ja: '日本語',
  ko: '한국어',
  ru: 'Русский',
}

export const supportedLangs = supported
