import { initializeGT } from 'gt-svelte';

export type Lang = 'en' | 'zh';
type SetLocale = (locale: string) => Promise<void>;

const DEFAULT_LOCALE = 'en';

function readStoredLocale(): Lang {
    if (typeof window === 'undefined') return DEFAULT_LOCALE;
    try {
        const saved = localStorage.getItem('lang');
        if (saved === 'en' || saved === 'zh') return saved;
    } catch {
        /* Storage is optional. */
    }
    return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

export function loadTranslations(locale: string) {
    if (locale === DEFAULT_LOCALE) return Promise.resolve({});
    return import(`../_gt/${locale}.json`).then((module) => module.default);
}

/**
 * Configure translations for the whole site. The default locale renders source content;
 * `initializeLanguage()` switches to the stored or browser locale after
 * hydration, matching the previous hand-rolled behavior.
 */
initializeGT({
    defaultLocale: DEFAULT_LOCALE,
    locales: ['en', 'zh'],
    loadTranslations,
});

export function initializeLanguage(setLocale: SetLocale) {
    void setLang(readStoredLocale(), setLocale);
}

export async function setLang(next: Lang, setLocale: SetLocale) {
    await setLocale(next);
    if (typeof document === 'undefined') return;
    document.documentElement.lang = next === 'zh' ? 'zh-CN' : 'en';
    try {
        localStorage.setItem('lang', next);
    } catch {
        /* Storage is optional. */
    }
}
