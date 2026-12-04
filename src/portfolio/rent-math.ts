import { pad } from '../common/dates';

export type MonthPeriod = {
  year: number;
  month: number;
  startsOn: string;
  endsOn: string;
};

export function calendarMonthPeriod(year: number, month: number): MonthPeriod {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthText = pad(month);
  return {
    year,
    month,
    startsOn: `${year}-${monthText}-01`,
    endsOn: `${year}-${monthText}-${pad(lastDay)}`,
  };
}

export function receivedTotal(amounts: readonly number[]): number {
  return amounts.reduce((sum, amount) => sum + amount, 0);
}

export function isUnpaid(
  amountDueRupees: number,
  amountReceivedRupees: number,
): boolean {
  return amountReceivedRupees < amountDueRupees;
}
