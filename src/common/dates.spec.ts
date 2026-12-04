import { indiaDate, parseIsoDate } from './dates';

describe('indiaDate', () => {
  it('uses the Asia/Kolkata calendar day', () => {
    expect(indiaDate(new Date('2026-12-04T04:30:00.000Z'))).toEqual({
      year: 2026,
      month: 12,
      day: 4,
      isoDate: '2026-12-04',
    });
    expect(indiaDate(new Date('2026-12-03T18:30:00.000Z')).isoDate).toBe(
      '2026-12-04',
    );
    expect(indiaDate(new Date('2026-12-03T18:29:00.000Z')).isoDate).toBe(
      '2026-12-03',
    );
  });
});

describe('parseIsoDate', () => {
  it('rejects dates that are not real calendar days', () => {
    expect(parseIsoDate('2026-12-04')).toEqual({
      year: 2026,
      month: 12,
      day: 4,
    });
    expect(parseIsoDate('2026-02-31')).toBeNull();
    expect(parseIsoDate('04-12-2026')).toBeNull();
  });
});
