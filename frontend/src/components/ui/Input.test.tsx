import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Input } from './Input';

describe('Input', () => {
  it('links its visible label to the control', () => {
    render(<Input label="Email" name="email" type="email" autoComplete="email" />);

    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('name', 'email');
    expect(input).toHaveAttribute('type', 'email');
    expect(input).toHaveAttribute('autocomplete', 'email');
  });

  it('describes the control with its hint', () => {
    render(<Input label="Password" name="password" type="password" hint="8 to 72 characters." />);

    const input = screen.getByLabelText('Password');
    expect(input).toHaveAccessibleDescription('8 to 72 characters.');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('marks an error with aria-invalid and describes the control with hint and error', () => {
    render(
      <Input
        label="Password"
        name="password"
        hint="8 to 72 characters."
        error="Use 8 to 72 characters."
      />,
    );

    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription('8 to 72 characters. Use 8 to 72 characters.');
  });

  it('reveals the error message with the M8 transition class and an icon', () => {
    render(<Input label="Email" name="email" error="Enter a valid email address." />);

    const message = screen.getByText('Enter a valid email address.');
    expect(message.closest('.t-error-msg')).not.toBeNull();
    expect(message.closest('.t-error-msg')?.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });

  it('marks the control for the submit shake (M7)', () => {
    render(<Input label="Email" name="email" />);

    expect(screen.getByLabelText('Email')).toHaveClass('t-input');
  });

  it('renders a leading adornment outside the accessible name', () => {
    render(<Input label="Min price" name="minPriceCents" adornment="₹" inputMode="decimal" />);

    expect(screen.getByLabelText('Min price')).toHaveAttribute('inputmode', 'decimal');
    expect(screen.getByText('₹')).toHaveAttribute('aria-hidden', 'true');
  });

  it('uses a given id', () => {
    render(<Input id="filter-name" label="Name" name="name" />);

    expect(screen.getByLabelText('Name')).toHaveAttribute('id', 'filter-name');
  });
});
