import {
  calendarMonthPeriod,
  isUnpaid,
  receivedTotal,
} from './rent-math';

describe('rent line math', () => {
  it('treats a calendar month as the 1st through the last day', () => {
    expect(calendarMonthPeriod(2026, 12)).toEqual({
      year: 2026,
      month: 12,
      startsOn: '2026-12-01',
      endsOn: '2026-12-31',
    });
    expect(calendarMonthPeriod(2026, 11).endsOn).toBe('2026-11-30');
    expect(calendarMonthPeriod(2024, 2).endsOn).toBe('2024-02-29');
  });

  it('sums receipts and stays unpaid only while received is below due', () => {
    expect(receivedTotal([5000, 7000])).toBe(12000);
    expect(isUnpaid(15000, 0)).toBe(true);
    expect(isUnpaid(12000, 5000)).toBe(true);
    expect(isUnpaid(15000, 15000)).toBe(false);
    expect(isUnpaid(15000, 16000)).toBe(false);
  });
});
