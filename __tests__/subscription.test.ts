import { hasAccess, getAccountTypeLabel, PAID_FEATURES } from '../src/utils/subscription';

describe('hasAccess', () => {
  it('personal can access personal features', () => {
    expect(hasAccess('personal', 'personal')).toBe(true);
  });

  it('personal cannot access empresa features', () => {
    expect(hasAccess('personal', 'empresa')).toBe(false);
  });

  it('empresa can access personal features', () => {
    expect(hasAccess('empresa', 'personal')).toBe(true);
  });

  it('empresa can access empresa features', () => {
    expect(hasAccess('empresa', 'empresa')).toBe(true);
  });
});

describe('getAccountTypeLabel', () => {
  it('returns Empresa for empresa', () => {
    expect(getAccountTypeLabel('empresa')).toBe('Empresa');
  });

  it('returns Personal for personal', () => {
    expect(getAccountTypeLabel('personal')).toBe('Personal');
  });
});

describe('PAID_FEATURES', () => {
  it('has correct count', () => {
    expect(PAID_FEATURES.length).toBe(4);
  });

  it('each feature has requiredType', () => {
    PAID_FEATURES.forEach((feature) => {
      expect(feature.requiredType).toBeDefined();
      expect(['personal', 'empresa']).toContain(feature.requiredType);
    });
  });
});
