import { parseExpirationDate, daysUntilExpiration } from '../src/utils/dateUtils';

describe('parseExpirationDate', () => {
  it('parses DD/MM/YYYY format', () => {
    const result = parseExpirationDate('12/06/2025');
    expect(result).toEqual(new Date(2025, 5, 12));
  });

  it('parses YYYY-MM-DD format', () => {
    const result = parseExpirationDate('2025-06-12');
    expect(result).toEqual(new Date(2025, 5, 12));
  });

  it('parses DD/MM/YY format', () => {
    const result = parseExpirationDate('12/06/25');
    expect(result).toEqual(new Date(2025, 5, 12));
  });

  it('parses Spanish month abbreviation ENE 2025', () => {
    const result = parseExpirationDate('ENE 2025');
    expect(result).toEqual(new Date(2025, 0, 1));
  });

  it('parses Spanish month name FEBRERO 2026', () => {
    const result = parseExpirationDate('FEBRERO 2026');
    expect(result).toEqual(new Date(2026, 1, 1));
  });

  it('returns null for invalid input', () => {
    expect(parseExpirationDate('abc')).toBeNull();
  });

  it('returns null for empty string', () => {
    expect(parseExpirationDate('')).toBeNull();
  });
});

describe('daysUntilExpiration', () => {
  it('returns correct number of days for a future date', () => {
    const future = new Date();
    future.setDate(future.getDate() + 10);
    const dd = String(future.getDate()).padStart(2, '0');
    const mm = String(future.getMonth() + 1).padStart(2, '0');
    const yyyy = future.getFullYear();
    const dateStr = `${dd}/${mm}/${yyyy}`;
    const result = daysUntilExpiration(dateStr);
    expect(result).toBeGreaterThanOrEqual(9);
    expect(result).toBeLessThanOrEqual(11);
  });

  it('returns null for null input', () => {
    expect(daysUntilExpiration(null)).toBeNull();
  });
});
