import { getSubjectLabels, DEFAULT_SUBJECT_LABELS, MARKET_SUBJECT_LABELS, GENERAL_SUBJECT_LABELS } from '../src/utils/analysisEngine';

describe('getSubjectLabels', () => {
  it('returns pharmacy labels for pharmacy industry', () => {
    expect(getSubjectLabels('pharmacy')).toEqual(DEFAULT_SUBJECT_LABELS);
  });

  it('returns market labels for markets industry', () => {
    expect(getSubjectLabels('markets')).toEqual(MARKET_SUBJECT_LABELS);
  });

  it('returns general labels for general industry', () => {
    expect(getSubjectLabels('general')).toEqual(GENERAL_SUBJECT_LABELS);
  });

  it('returns pharmacy labels as default for unknown industry', () => {
    expect(getSubjectLabels('unknown')).toEqual(DEFAULT_SUBJECT_LABELS);
  });
});

describe('DEFAULT_SUBJECT_LABELS', () => {
  it('has all three label keys', () => {
    expect(DEFAULT_SUBJECT_LABELS).toHaveProperty('detected');
    expect(DEFAULT_SUBJECT_LABELS).toHaveProperty('notDetected');
    expect(DEFAULT_SUBJECT_LABELS).toHaveProperty('possible');
  });
});

describe('MARKET_SUBJECT_LABELS', () => {
  it('has all three label keys', () => {
    expect(MARKET_SUBJECT_LABELS).toHaveProperty('detected');
    expect(MARKET_SUBJECT_LABELS).toHaveProperty('notDetected');
    expect(MARKET_SUBJECT_LABELS).toHaveProperty('possible');
  });
});

describe('GENERAL_SUBJECT_LABELS', () => {
  it('has all three label keys', () => {
    expect(GENERAL_SUBJECT_LABELS).toHaveProperty('detected');
    expect(GENERAL_SUBJECT_LABELS).toHaveProperty('notDetected');
    expect(GENERAL_SUBJECT_LABELS).toHaveProperty('possible');
  });
});
