import type { Expense, Repair, Staff, TimeEntry } from '../types';

export function payrollPeriod(period: 'month' | 'year', month: string, year: string) {
  const y = Number(period === 'month' ? month.slice(0, 4) : year);
  const m = period === 'month' ? Number(month.slice(5, 7)) - 1 : 0;
  const start = new Date(y, m, 1);
  const end = new Date(y, m + (period === 'month' ? 1 : 12), 1);
  const days = (Date.UTC(end.getFullYear(), end.getMonth(), 1) - Date.UTC(y, m, 1)) / 86400000;
  return { start, end, weeks: days / 7 };
}

function utcTime(value: string): number {
  return new Date(/[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`).getTime();
}

export function ambiguousPayrollNames(staff: Staff[], repairs: Repair[]): string[] {
  const counts = new Map<string, number>();
  for (const member of staff) {
    const name = member.name.trim().toLowerCase();
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...new Set(repairs.map(repair => repair.mechanic_name?.trim().toLowerCase())
    .filter((name): name is string => !!name && (counts.get(name) ?? 0) > 1))];
}

export function calculatePayroll(
  staff: Staff[], repairs: Repair[], expenses: Expense[], entries: TimeEntry[],
  period: ReturnType<typeof payrollPeriod>, now: number,
) {
  return staff.map(member => {
    const billable = repairs.filter(repair =>
      repair.mechanic_name?.trim().toLowerCase() === member.name.trim().toLowerCase()
    ).reduce((sum, repair) => sum + (Number(repair.labor_hours) || 0), 0);
    const clocked = entries.filter(entry => entry.staff_id === member.id).reduce((sum, entry) => {
      const start = Math.max(utcTime(entry.clock_in), period.start.getTime());
      const end = Math.min(entry.clock_out ? utcTime(entry.clock_out) : now, period.end.getTime(), now);
      return sum + Math.max(0, end - start) / 3600000;
    }, 0);
    const hours = member.pay_type === 'hourly_clock' ? clocked : billable;
    const pay = member.pay_type === 'owner_draw' ? 0
      : member.pay_type === 'weekly_salary' ? member.pay_rate * period.weeks
      : hours * member.pay_rate;
    const staffExpenses = expenses.filter(expense => expense.staff_id === member.id)
      .reduce((sum, expense) => sum + Number(expense.amount), 0);
    return { member, hours, pay, staffExpenses };
  });
}
