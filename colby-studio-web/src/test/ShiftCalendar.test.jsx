import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ShiftCalendar, { hourLabel } from '../components/ShiftCalendar';

const SHIFTS = [
  { id: 1, engineer: 'Henry Olson', day: 2, start_hour: 16, length: 4 },
  { id: 2, engineer: 'Early Bird', day: 0, start_hour: 6, length: 2 },
];

describe('hourLabel', () => {
  it('turns 24-hour numbers into am/pm', () => {
    expect([0, 9, 12, 15, 23, 24].map(hourLabel)).toEqual(['12 am', '9 am', '12 pm', '3 pm', '11 pm', '12 am']);
  });
});

describe('ShiftCalendar', () => {
  it('shows each shift with its engineer, day and hours, and edits it on click', async () => {
    const onEdit = vi.fn();
    render(<ShiftCalendar shifts={SHIFTS} onEdit={onEdit} onAdd={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Henry Olson Tuesday 4 pm–8 pm' }));
    expect(onEdit).toHaveBeenCalledWith(SHIFTS[0]);
  });

  it('adds a shift at the clicked day and hour', async () => {
    const onAdd = vi.fn();
    render(<ShiftCalendar shifts={SHIFTS} onEdit={vi.fn()} onAdd={onAdd} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add a shift on Saturday at 10 am' }));
    expect(onAdd).toHaveBeenCalledWith(6, 10);
  });

  it('stretches the hours to fit early and late shifts', () => {
    render(<ShiftCalendar shifts={[...SHIFTS, { id: 3, engineer: 'Night Owl', day: 5, start_hour: 21, length: 3 }]}
                          onEdit={vi.fn()} onAdd={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Add a shift on Monday at 6 am' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add a shift on Monday at 11 pm' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add a shift on Monday at 5 am' })).not.toBeInTheDocument();
  });

  it('shows 8 am to 10 pm when the schedule is empty', () => {
    render(<ShiftCalendar shifts={[]} onEdit={vi.fn()} onAdd={vi.fn()} />);
    expect(screen.getAllByRole('button')).toHaveLength(7 * 14);
  });
});
