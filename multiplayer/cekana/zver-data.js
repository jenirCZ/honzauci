// Doby lovu podle vyhlášky č. 245/2002 Sb. ve znění účinném od 1. 4. 2025 (§ 1 a dočasný § 2a do 31. 3. 2030).
// Rozsah je [měsíc*100+den, měsíc*100+den]; přes přelom roku je první číslo větší.
export const ZVER = {
  kanec:     { n: 'Kňour', doba: [101, 1231], noc: 1 },
  lonchak:   { n: 'Lončák', doba: [101, 1231], noc: 1, art: 'kanec', m: 0.66 },
  bachyne:   { n: 'Bachyně se selaty', doba: null, noc: 1, proc: 'Bachyně vodí selata, šetří se.' },
  liska:     { n: 'Liška', doba: [701, 229], noc: 1, hajeni: 'Liška se loví od 1. 7. do konce února.' },
  srnec:     { n: 'Srnec', doba: [501, 930], hajeni: 'Srnec se loví od 1. 5. do 30. 9.' },
  srna:      { n: 'Srna', doba: [801, 1231], hajeni: 'Srna se loví od 1. 8. do 31. 12.' },
  jelen:     { n: 'Jelen', doba: [701, 131], hajeni: 'Jelen se loví od 1. 7. do 31. 1.' },
  lan:       { n: 'Laň', doba: [801, 131], hajeni: 'Laň se loví od 1. 8. do 31. 1.' },
  danek:     { n: 'Daněk', doba: [701, 131], hajeni: 'Daněk se loví od 1. 7. do 31. 1.' },
  muflon:    { n: 'Muflon', doba: [701, 331], hajeni: 'Muflon se loví od 1. 7. do 31. 3.' },
  jezevec:   { n: 'Jezevec', doba: [901, 1130], hajeni: 'Jezevec se loví od 1. 9. do 30. 11.' },
  zajic:     { n: 'Zajíc', doba: [1101, 1231], hajeni: 'Zajíc se loví od 1. 11. do 31. 12.' },
  pes:       { n: 'Lovecký pes', doba: null, proc: 'To je kolegův pes!' },
  clovek:    { n: 'Člověk', doba: null, proc: 'Houbař v revíru. Nikdy nemiř na nejasný cíl.' },
  vlk:       { n: 'Vlk', doba: null, proc: 'Vlk nemá dobu lovu.' },
};
export const vDobe = (d, den) => !!d && (d[0] <= d[1] ? den >= d[0] && den <= d[1] : den >= d[0] || den <= d[1]);
/** smí se druh lovit v daný den a denní dobu? */
export function smi(druh, den, noc) {
  const z = ZVER[druh];
  if (!z.doba) return { ok: false, proc: z.proc };
  if (!vDobe(z.doba, den)) return { ok: false, proc: z.hajeni };
  if (noc && !z.noc) return { ok: false, proc: 'V noci se smí lovit jen prase divoké a liška.' };
  return { ok: true, proc: z.n + ' má dobu lovu.' };
}
