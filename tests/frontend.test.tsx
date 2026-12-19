// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PriorityText, StatusText } from '../src/components/StatusLabel';
import { EmptyState } from '../src/components/EmptyState';
import { Pagination } from '../src/components/Pagination';

describe('UI Components', () => {
  it('renders readable semantic status and priority labels', () => {
    render(
      <div>
        <StatusText status="IN_PROGRESS" />
        <PriorityText priority="URGENT" />
      </div>
    );
    expect(screen.getByText('In Progress')).toBeInTheDocument();
    expect(screen.getByText('Urgent')).toBeInTheDocument();
  });

  it('renders EmptyState title and description', () => {
    render(
      <EmptyState
        title="No matching requests"
        description="Adjust filters to see more results."
      />
    );
    expect(screen.getByText('No matching requests')).toBeInTheDocument();
    expect(screen.getByText('Adjust filters to see more results.')).toBeInTheDocument();
  });

  it('disables Previous button on page 1 and enables Next when has_next is true', () => {
    render(
      <Pagination
        pagination={{
          page: 1,
          page_size: 10,
          total: 24,
          total_pages: 3,
          has_prev: false,
          has_next: true,
        }}
        onPageChange={() => {}}
      />
    );
    expect(screen.getByRole('button', { name: /Previous/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Next/i })).toBeEnabled();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
  });
});
