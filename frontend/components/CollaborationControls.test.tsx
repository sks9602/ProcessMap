import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CollaborationControls } from './CollaborationControls';

const DEFAULT_PROPS = {
  enabled: true,
  open: true,
  role: 'OWNER' as const,
  members: [],
  applications: [],
  mapLock: null,
  realtimeStatus: 'CONNECTED' as const,
  readOnly: true,
  ownsLock: false,
  busy: false,
  error: null,
  onRefresh: vi.fn(),
  onClose: vi.fn(),
  onAcquireLock: vi.fn(),
  onReleaseLock: vi.fn(),
  onForceReleaseLock: vi.fn(),
  onUpdateMember: vi.fn(),
  onRemoveMember: vi.fn(),
  onAddMember: vi.fn(),
  onApproveApplication: vi.fn(),
  onRejectApplication: vi.fn(),
  onJoinProject: vi.fn(),
};

describe('CollaborationControls', () => {
  it('enables lock acquisition only while the project room is connected', () => {
    const onAcquireLock = vi.fn();
    const { rerender } = render(<CollaborationControls {...DEFAULT_PROPS} onAcquireLock={onAcquireLock} />);
    const roleBadge = screen.getByText('OWNER').closest('span');
    const lockButton = screen.getByRole('button', { name: 'Lock & Edit' });
    expect(roleBadge?.nextElementSibling).toBe(lockButton);
    expect(screen.getByTestId('collaboration-status')).toHaveClass('h-6');
    expect(roleBadge).toHaveClass('h-5');
    expect(lockButton).toHaveClass('h-5');
    fireEvent.click(lockButton);
    expect(onAcquireLock).toHaveBeenCalledOnce();

    rerender(<CollaborationControls {...DEFAULT_PROPS} realtimeStatus="RECONNECTING" />);
    expect(screen.getByRole('button', { name: 'Lock & Edit' })).toBeDisabled();
  });

  it('shows an owned lock with green lock-and-key icons and its acquisition time', () => {
    render(<CollaborationControls
      {...DEFAULT_PROPS}
      ownsLock
      mapLock={{
        projectId: 'project-1',
        mapId: 'map-1',
        lockToken: 'owned-token',
        clientInstanceId: 'client-1',
        holder: { id: 'user-1', email: 'owner@example.com', name: 'Owner' },
        acquiredAt: '2026-07-16T00:00:00Z',
        expiresAt: '2026-07-16T00:01:00Z',
      }}
    />);

    expect(screen.getByRole('button', { name: 'Unlock' })).toHaveClass('text-emerald-700');
    expect(screen.getByTestId('owned-lock-button-icon')).toHaveClass('relative', 'h-3.5', 'w-3.5', 'text-emerald-600');
    expect(screen.getByTestId('owned-lock-button-key')).toHaveAttribute('width', '7');
    expect(screen.getByText(/You hold the active map lock \(from : \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\)/)).toBeInTheDocument();
  });

  it('keeps another holder message and adds its acquisition time', () => {
    render(<CollaborationControls
      {...DEFAULT_PROPS}
      mapLock={{
        projectId: 'project-1',
        mapId: 'map-1',
        lockToken: '',
        clientInstanceId: 'client-2',
        holder: { id: 'user-2', email: 'editor@example.com', name: 'Editor' },
        acquiredAt: '2026-07-16T00:00:00Z',
        expiresAt: '2026-07-16T00:01:00Z',
      }}
    />);

    expect(screen.getByText(/Locked by Editor \(from : \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\)/)).toBeInTheDocument();
  });

  it('submits another project share code as an approval request', () => {
    const onJoinProject = vi.fn();
    render(<CollaborationControls {...DEFAULT_PROPS} onJoinProject={onJoinProject} />);
    fireEvent.change(screen.getByPlaceholderText('Enter share code'), { target: { value: ' PM-OTHER ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Join Project' }));
    expect(onJoinProject).toHaveBeenCalledWith('PM-OTHER');
    expect(screen.getByText(/only after its owner approves/i)).toBeInTheDocument();
  });

  it('requires an owner reason before force-unlocking another participant', () => {
    const onForceReleaseLock = vi.fn();
    render(<CollaborationControls
      {...DEFAULT_PROPS}
      onForceReleaseLock={onForceReleaseLock}
      mapLock={{
        projectId: 'project-1',
        mapId: 'map-1',
        lockToken: '',
        clientInstanceId: 'client-2',
        holder: { id: 'user-2', email: 'editor@example.com', name: 'Editor' },
        acquiredAt: '2026-07-16T00:00:00Z',
        expiresAt: '2026-07-16T00:01:00Z',
      }}
    />);
    const forceButton = screen.getByRole('button', { name: 'Force unlock' });
    expect(forceButton).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText('Reason for force unlock'), { target: { value: 'Owner recovery' } });
    fireEvent.click(forceButton);
    expect(onForceReleaseLock).toHaveBeenCalledWith('Owner recovery');
  });

  it('lets an owner add a registered email with a selected role', () => {
    const onAddMember = vi.fn();
    render(<CollaborationControls {...DEFAULT_PROPS} onAddMember={onAddMember} />);
    fireEvent.change(screen.getByLabelText('Participant email'), { target: { value: 'Editor@Example.com' } });
    fireEvent.change(screen.getByLabelText('Participant role'), { target: { value: 'ADMIN' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onAddMember).toHaveBeenCalledWith('editor@example.com', 'ADMIN');
  });

  it('exposes approve and reject actions for pending applications', () => {
    const onApproveApplication = vi.fn();
    const onRejectApplication = vi.fn();
    render(<CollaborationControls
      {...DEFAULT_PROPS}
      applications={[{ id: 'application-1', projectId: 'project-1', applicant: { id: 'user-2', email: 'pending@example.com', name: 'Pending User' }, requestedRole: 'VIEWER', status: 'PENDING', requestedAt: '2026-07-21T00:00:00Z' }]}
      onApproveApplication={onApproveApplication}
      onRejectApplication={onRejectApplication}
    />);
    fireEvent.click(screen.getByRole('button', { name: 'Approve pending@example.com' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reject pending@example.com' }));
    expect(onApproveApplication).toHaveBeenCalledWith('application-1');
    expect(onRejectApplication).toHaveBeenCalledWith('application-1');
  });
});
