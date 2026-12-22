import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Select } from './Select';

const OPTIONS = [
  { value: 'low', label: 'Low', dotColor: 'var(--accent)' },
  { value: 'medium', label: 'Medium', dotColor: 'var(--amber)' },
  { value: 'high', label: 'High', dotColor: 'var(--red)' },
];

describe('Select', () => {
  it('renders selected option label and opens themed listbox on click', () => {
    const onChange = vi.fn();
    render(
      <Select
        id="priority"
        label="Priority Level"
        value="medium"
        onChange={onChange}
        options={OPTIONS}
      />
    );

    const trigger = screen.getByRole('combobox', { name: /priority level/i });
    expect(trigger).toHaveTextContent('Medium');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('option', { name: 'High' }));
    expect(onChange).toHaveBeenCalledWith('high');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('supports keyboard navigation and Escape without propagating', () => {
    const onChange = vi.fn();
    const onParentKeyDown = vi.fn();
    render(
      <div onKeyDown={onParentKeyDown}>
        <Select
          id="priority-kbd"
          label="Priority"
          value="low"
          onChange={onChange}
          options={OPTIONS}
        />
      </div>
    );

    const trigger = screen.getByRole('combobox', { name: /priority/i });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    onParentKeyDown.mockClear();
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onParentKeyDown).not.toHaveBeenCalled();

    fireEvent.keyDown(trigger, { key: 'Enter' });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('medium');
  });

  it('filters options when searchable is enabled', () => {
    const onChange = vi.fn();
    render(
      <Select
        id="cat-search"
        ariaLabel="Filter by category"
        value="all"
        onChange={onChange}
        searchable
        searchPlaceholder="Search categories..."
        options={[
          { value: 'all', label: 'All categories', suffix: '5' },
          { value: 'work', label: 'Work', suffix: '2' },
          { value: 'fitness', label: 'Fitness', suffix: '1' },
          { value: 'reading', label: 'Reading', suffix: '2' },
        ]}
      />
    );

    fireEvent.click(screen.getByRole('combobox', { name: /filter by category/i }));
    const search = screen.getByLabelText(/search categories/i);
    fireEvent.change(search, { target: { value: 'fit' } });

    expect(screen.getByRole('option', { name: /fitness/i })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /work/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('option', { name: /fitness/i }));
    expect(onChange).toHaveBeenCalledWith('fitness');
  });
});
