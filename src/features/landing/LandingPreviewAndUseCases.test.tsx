import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LandingPreview } from './LandingPreview';
import { LandingUseCases } from './LandingUseCases';

describe('LandingPreview and LandingUseCases', () => {
  it('renders interactive split mini-workbench preview and allows logging a note', () => {
    render(<LandingPreview />);
    expect(screen.getByText(/dashboard overview/i)).toBeInTheDocument();
    expect(screen.getByText(/17 Nov 2026/i)).toBeInTheDocument();
    expect(screen.getAllByText(/review q4 budget allocations/i)[0]).toBeInTheDocument();

    // Switch task in mini-workbench
    fireEvent.click(screen.getByText(/submit property insurance declaration/i));
    expect(screen.getByRole('heading', { name: /submit property insurance declaration/i })).toBeInTheDocument();

    // Add a demo checkpoint note inline
    fireEvent.change(screen.getByLabelText(/try adding a checkpoint note/i), {
      target: { value: 'Received PDF from broker' },
    });
    fireEvent.click(screen.getByRole('button', { name: /log/i }));
    expect(screen.getByText('Received PDF from broker')).toBeInTheDocument();
  });

  it('renders Personal, Home, and Work editorial rows', () => {
    render(<LandingUseCases />);
    expect(screen.getByText('Personal Tasks')).toBeInTheDocument();
    expect(screen.getByText('Household & Living')).toBeInTheDocument();
    expect(screen.getByText('Work & Projects')).toBeInTheDocument();
  });
});
