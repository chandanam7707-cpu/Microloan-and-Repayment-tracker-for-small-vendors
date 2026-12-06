import { STRINGS, CAL } from './strings.js';

let lang = 'en';
export const getLang = () => lang;
export const isSupported = (l) => Object.prototype.hasOwnProperty.call(STRINGS, l);
export const setLangState = (l) => { if (isSupported(l)) lang = l; };
export const calendar = () => CAL[lang] || CAL.en;

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? String(vars[k]) : `{${k}}`)) : s);

/** Translate `key`, falling back to English, then to the key itself. {name} placeholders come from `vars`. */
export function tr(key, vars) {
  return fill(STRINGS[lang][key] ?? STRINGS.en[key] ?? key, vars);
}

/** Plural-aware: looks up `key_one` when n === 1, otherwise `key_other` (falling back across languages). */
export function trn(key, n, vars) {
  const pick = (dict) => (n === 1 && dict[`${key}_one`]) || dict[`${key}_other`];
  const s = pick(STRINGS[lang]) ?? pick(STRINGS.en) ?? key;
  return fill(s, { n, ...vars });
}
