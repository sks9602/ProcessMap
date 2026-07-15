import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProjectListModal } from './ProjectModals';

describe('ProjectListModal', () => {
  it('passes the selected registered project to the loader', () => {
    const project = { id: 'project-1', name: '테스트 프로젝트', customer: '고객사', startDate: '2026-01-01', endDate: '2026-12-31' };
    const onSelect = vi.fn();

    render(<ProjectListModal isOpen projects={[project]} onSelect={onSelect} onClose={vi.fn()} isLoading={false} loadingProjectId={null} error={null} onRetry={vi.fn()}/>);
    fireEvent.click(screen.getByRole('button', { name: '테스트 프로젝트 프로젝트 열기' }));

    expect(onSelect).toHaveBeenCalledWith(project);
  });
});
