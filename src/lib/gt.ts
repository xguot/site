import { createGT } from 'gt-svelte';
import type { GTSvelteRuntime } from 'gt-svelte';

export type Lang = 'en' | 'zh';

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
 * One runtime for the whole site. The default locale renders source content;
 * `initializeLanguage()` switches to the stored or browser locale after
 * hydration, matching the previous hand-rolled behavior.
 */
export const gt: GTSvelteRuntime = createGT({
    defaultLocale: DEFAULT_LOCALE,
    locale: DEFAULT_LOCALE,
    loadTranslations,
});

export function initializeLanguage() {
    void setLang(readStoredLocale());
}

export async function setLang(next: Lang) {
    await gt.setLocale(next);
    if (typeof document === 'undefined') return;
    document.documentElement.lang = next === 'zh' ? 'zh-CN' : 'en';
    try {
        localStorage.setItem('lang', next);
    } catch {
        /* Storage is optional. */
    }
}
