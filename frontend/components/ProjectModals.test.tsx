import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProjectFormModal, ProjectListModal } from './ProjectModals';

describe('ProjectFormModal', () => {
  it('shows owner-visible share-code metadata for an existing project', () => {
    render(<ProjectFormModal
      isOpen
      title="Project Info"
      initialData={{ id: 'project-1', name: 'Project', customer: 'Customer', startDate: '2026-01-01', endDate: '2026-12-31', myRole: 'OWNER', shareCode: 'PM-ABCD1234' }}
      onClose={vi.fn()}
      onSave={vi.fn()}
    />);

    expect(screen.getByText('Project Share Code')).toBeInTheDocument();
    expect(screen.getByText('PM-ABCD1234')).toBeInTheDocument();
  });
});

describe('ProjectListModal', () => {
  it('passes the selected registered project to the loader', () => {
    const project = {
      id: 'project-1', name: '테스트 프로젝트', customer: '고객사', startDate: '2026-01-01', endDate: '2026-12-31',
      participantCount: 3, ownerName: '최초 소유자', ownerEmail: 'owner@example.com', myRole: 'VIEWER' as const,
    };
    const onSelect = vi.fn();

    render(<ProjectListModal isOpen projects={[project]} onSelect={onSelect} onClose={vi.fn()} isLoading={false} loadingProjectId={null} error={null} onRetry={vi.fn()}/>);
    fireEvent.click(screen.getByRole('button', { name: '테스트 프로젝트 프로젝트 열기' }));

    expect(onSelect).toHaveBeenCalledWith(project);
    expect(screen.getByText('2026-01-01 ~ 2026-12-31')).toHaveClass('whitespace-nowrap');
    expect(screen.getByText('3명')).toBeInTheDocument();
    expect(screen.getByText('최초 소유자')).toBeInTheDocument();
    expect(screen.getByText('owner@example.com')).toBeInTheDocument();
    expect(screen.getByText('VIEWER')).toBeInTheDocument();
  });
});
