import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { translations, KHMER_MONTHS, KHMER_DAYS } from './translations';

const I18nContext = createContext(null);
const KH_DIGITS = ['០', '១', '២', '៣', '៤', '៥', '៦', '៧', '៨', '៩'];

function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors (e.g. private mode or disabled storage)
  }
}

export function toKhmerDigits(input) {
  return String(input ?? '').replace(/[0-9]/g, (d) => KH_DIGITS[Number(d)]);
}

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(() => {
    try {
      const paramLang = new URLSearchParams(window.location.search).get('lang');
      if (paramLang === 'km' || paramLang === 'en') {
        safeSet('salasmart_lang', paramLang);
        return paramLang;
      }
    } catch {
      // Ignore URL parse issues
    }
    const stored = safeGet('salasmart_lang');
    return stored === 'en' ? 'en' : 'km'; // Khmer by default
  });

  const [useKhmerNumerals, setUseKhmerNumerals] = useState(
    () => safeGet('salasmart_kh_num') === 'true'
  );

  useEffect(() => {
    safeSet('salasmart_lang', lang);
    document.documentElement.lang = lang;
    document.documentElement.classList.toggle('lang-km', lang === 'km');
  }, [lang]);

  useEffect(() => {
    safeSet('salasmart_kh_num', String(useKhmerNumerals));
  }, [useKhmerNumerals]);

  const toggleLang = useCallback(() => {
    setLang((prev) => (prev === 'km' ? 'en' : 'km'));
  }, []);

  const t = useCallback(
    (key, fallback) => translations[lang]?.[key] || translations.en[key] || fallback || key,
    [lang]
  );

  const pick = useCallback(
    (obj, khKey, enKey) => {
      if (!obj) return '';
      return lang === 'km' ? obj[khKey] || obj[enKey] || '' : obj[enKey] || obj[khKey] || '';
    },
    [lang]
  );

  const num = useCallback(
    (value) => {
      if (value === null || value === undefined) return '';
      const str = String(value);
      return useKhmerNumerals ? toKhmerDigits(str) : str;
    },
    [useKhmerNumerals]
  );

  const formatDate = useCallback(
    (dateInput, includeWeekday = false) => {
      if (!dateInput) return '';
      const d = new Date(dateInput);
      if (Number.isNaN(d.getTime())) return String(dateInput);

      if (lang === 'km') {
        const day = String(d.getDate()).padStart(2, '0');
        const month = KHMER_MONTHS[d.getMonth()];
        const year = d.getFullYear();
        const weekday = includeWeekday ? `ថ្ងៃ${KHMER_DAYS[d.getDay()]} ` : '';
        const formatted = `${weekday}ទី ${day} ខែ${month} ឆ្នាំ ${year}`;
        return useKhmerNumerals ? toKhmerDigits(formatted) : formatted;
      }

      return d.toLocaleDateString('en-GB', {
        weekday: includeWeekday ? 'short' : undefined,
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    },
    [lang, useKhmerNumerals]
  );

  return (
    <I18nContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        useKhmerNumerals,
        setUseKhmerNumerals,
        t,
        pick,
        num,
        formatDate,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
