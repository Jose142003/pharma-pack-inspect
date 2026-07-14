/**
 * Parse common date formats found on pharmaceutical/food packaging.
 * Supports: DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, DD.MM.YYYY, "MES YYYY", "MES/AAAA", etc.
 */
export function parseExpirationDate(raw: string): Date | null {
  if (!raw) return null;
  const clean = raw.trim().toUpperCase();

  const monthsEs: Record<string, string> = {
    ENE: '01', FEB: '02', MAR: '03', ABR: '04', MAY: '05', JUN: '06',
    JUL: '07', AGO: '08', SEP: '09', OCT: '10', NOV: '11', DIC: '12',
    ENERO: '01', FEBRERO: '02', MARZO: '03', ABRIL: '04', MAYO: '05', JUNIO: '06',
    JULIO: '07', AGOSTO: '08', SEPTIEMBRE: '09', SEPT: '09', OCTUBRE: '10', NOVIEMBRE: '11', DICIEMBRE: '12',
  };

  // YYYY-MM-DD or YYYY/MM/DD
  let m = clean.match(/(\d{4})[\s.\-/](\d{1,2})[\s.\-/](\d{1,2})/);
  if (m) return new Date(parseInt(m[1]), parseInt(m[2]) - 1, parseInt(m[3]));

  // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
  m = clean.match(/(\d{1,2})[\s.\-/](\d{1,2})[\s.\-/](\d{4})/);
  if (m) return new Date(parseInt(m[3]), parseInt(m[2]) - 1, parseInt(m[1]));

  // DD/MM/YY or DD-MM-YY
  m = clean.match(/(\d{1,2})[\s.\-/](\d{1,2})[\s.\-/](\d{2})$/);
  if (m) {
    const year = parseInt(m[3]) + 2000;
    return new Date(year, parseInt(m[2]) - 1, parseInt(m[1]));
  }

  // MES YYYY or MES/AAAA
  m = clean.match(/(ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|SEPT|OCTUBRE|NOVIEMBRE|DICIEMBRE|ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|OCT|NOV|DIC)[\s.\-/](\d{4})/);
  if (m) {
    const monthStr = monthsEs[m[1]];
    if (monthStr) return new Date(parseInt(m[2]), parseInt(monthStr) - 1, 1);
  }

  return null;
}

export function daysUntilExpiration(expirationDate: string | null): number | null {
  if (!expirationDate) return null;
  const date = parseExpirationDate(expirationDate);
  if (!date || isNaN(date.getTime())) return null;
  const now = new Date();
  const diff = date.getTime() - now.getTime();
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}
