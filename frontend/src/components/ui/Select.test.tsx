import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Select } from './Select';

const options = [
  { value: '', label: 'All categories' },
  { value: 'CONCERT', label: 'Concert' },
  { value: 'COMEDY', label: 'Comedy' },
];

describe('Select', () => {
  it('links its visible label to a native select with the given options', async () => {
    render(<Select label="Category" name="category" options={options} defaultValue="" />);

    const select = screen.getByLabelText('Category');
    expect(select.tagName).toBe('SELECT');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'All categories',
      'Concert',
      'Comedy',
    ]);

    await userEvent.selectOptions(select, 'Comedy');
    expect(select).toHaveValue('COMEDY');
  });

  it('marks an error with aria-invalid and describes the select with it', () => {
    render(
      <Select label="Category" name="category" options={options} error="Choose a category." />,
    );

    const select = screen.getByLabelText('Category');
    expect(select).toHaveAttribute('aria-invalid', 'true');
    expect(select).toHaveAccessibleDescription('Choose a category.');
  });

  it('hides the chevron from assistive tech', () => {
    render(<Select label="Category" name="category" options={options} />);

    expect(screen.getByLabelText('Category').parentElement?.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });
});
