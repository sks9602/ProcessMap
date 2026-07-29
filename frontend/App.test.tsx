import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from './App';
import { authApi, collaborationApi, dataApi, projectApi } from './api';
import { getProcessMapUpdateNotice, replaceRefreshedProcessMap } from './utils/processMapRefresh';

vi.mock('./components/CollaborationControls', () => ({
  /** Renders only the lock action and state needed by App integration tests. */
  CollaborationControls: function MockCollaborationControls({
    ownsLock,
    error,
    onAcquireLock,
    onReleaseLock,
    onJoinProject,
  }: {
    ownsLock: boolean;
    error: string | null;
    onAcquireLock: () => void;
    onReleaseLock: () => void;
    onJoinProject: (shareCode: string) => void;
  }) {
    return (
      <div>
        <button type="button" onClick={ownsLock ? onReleaseLock : onAcquireLock}>
          {ownsLock ? 'Unlock' : 'Lock & Edit'}
        </button>
        {ownsLock && <span>You hold the active map lock</span>}
        <button type="button" onClick={() => onJoinProject('FREY-DVQB-WECS-MNG9')}>
          Join test project
        </button>
        {error && <div role="alert">{error}</div>}
      </div>
    );
  },
}));

vi.mock('./api', () => ({
  authApi: {
    login: vi.fn().mockResolvedValue({ email: 'designer@example.com', name: 'Mock Designer', token: 'mock-token' }),
    signup: vi.fn().mockResolvedValue({ email: 'designer@example.com', name: 'Mock Designer', token: 'mock-token' }),
    updateUser: vi.fn(),
    me: vi.fn().mockRejectedValue(new Error('No session')),
    logout: vi.fn().mockResolvedValue(undefined),
    refresh: vi.fn().mockResolvedValue('mock-token'),
  },
  projectApi: {
    getLastViewed: vi.fn().mockResolvedValue(null),
    setLastViewed: vi.fn().mockImplementation(async projectId => ({ id: projectId })),
    getList: vi.fn().mockResolvedValue([
      { id: 'process-map-studio-default', name: 'Process Map Studio', customer: 'ProcessMap', startDate: '2026-01-01', endDate: '2026-12-31', myRole: 'OWNER' },
      { id: 'project-test', name: '테스트 프로젝트', customer: '고객사', startDate: '2026-01-01', endDate: '2026-12-31', myRole: 'ADMIN' },
    ]),
    create: vi.fn().mockImplementation(async project => ({ ...project, id: 'project-created', myRole: 'OWNER' })),
    update: vi.fn().mockImplementation(async project => project),
  },
  dataApi: {
    save: vi.fn().mockResolvedValue({}),
    loadMap: vi.fn(),
    load: vi.fn().mockResolvedValue({
      project: { id: 'project-test', name: '테스트 프로젝트', customer: '고객사', startDate: '2026-01-01', endDate: '2026-12-31', myRole: 'ADMIN' },
      diagrams: [{ ID: 'loaded-map', NAME: 'Loaded Process Map', DESCRIPTION: '', NODES: [], LINKS: [], ROLES: [], PHASES: [], PAPER_SIZE: 'A4' }],
      mapVersions: { 'loaded-map': 0 },
    }),
  },
  collaborationApi: {
    getMembers: vi.fn().mockResolvedValue([]),
    getMembershipApplications: vi.fn().mockResolvedValue([]),
    getMapLock: vi.fn().mockResolvedValue(null),
    acquireMapLock: vi.fn(),
    releaseMapLock: vi.fn().mockResolvedValue(undefined),
    joinProject: vi.fn(),
  },
  getAccessToken: vi.fn().mockReturnValue(null),
  getApiErrorMessage: vi.fn((_error, fallback) => fallback),
}));

/** Creates the minimal mutable DataTransfer contract used by drag-and-drop tests. */
function createDataTransfer() {
  const values = new Map<string, string>();

  return {
    effectAllowed: 'none',
    getData: (type: string) => values.get(type) ?? '',
    setData: (type: string, value: string) => values.set(type, value),
  };
}

describe('App project loading flow', () => {
  it('clears a previous Join Project error after a later share-code request succeeds', async () => {
    vi.mocked(collaborationApi.joinProject)
      .mockRejectedValueOnce(new Error('Invalid share code'))
      .mockResolvedValueOnce({
        id: 'application-1',
        projectId: 'project-shared',
        applicant: { id: 'user-1', email: 'designer@example.com', name: 'Mock Designer' },
        requestedRole: 'VIEWER',
        status: 'PENDING',
        requestedAt: '2026-07-28T00:00:00Z',
      });

    render(<App />);
    fireEvent.change(await screen.findByLabelText('ID · Email'), { target: { value: 'designer@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Process1!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    await screen.findByText('Mock Designer');

    fireEvent.click(screen.getByRole('button', { name: 'Join test project' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Join test project' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('identifies every external saved page and replaces only that page when refreshed', () => {
    const diagrams = [
      { ID: 'map-1', NAME: 'Current', DESCRIPTION: '', NODES: [], LINKS: [], ROLES: [], PHASES: [], PAPER_SIZE: 'A4' as const },
      { ID: 'map-2', NAME: 'Changed', DESCRIPTION: '', NODES: [], LINKS: [], ROLES: [], PHASES: [], PAPER_SIZE: 'A4' as const },
    ];
    const event = {
      eventId: 'event-1', type: 'PROCESS_MAP_UPDATED', projectId: 'project-1', mapId: 'map-2',
      occurredAt: '2026-07-22T00:00:00Z', payload: { mapName: 'Changed Page', clientInstanceId: 'other-session' },
    };

    expect(getProcessMapUpdateNotice(event, 'this-session', diagrams)).toEqual({ mapId: 'map-2', mapName: 'Changed Page' });
    expect(getProcessMapUpdateNotice(event, 'other-session', diagrams)).toBeNull();

    const refreshed = { ...diagrams[1], NAME: 'Reloaded' };
    const result = replaceRefreshedProcessMap(diagrams, refreshed);
    expect(result[0]).toBe(diagrams[0]);
    expect(result[1]).toBe(refreshed);
  });

  it('opens New Project with an empty create form instead of editing the active project', async () => {
    render(<App />);
    fireEvent.click(await screen.findByTitle('New Project'));
    expect(screen.getByRole('heading', { name: 'New Project' })).toBeInTheDocument();
    const dialog = screen.getByRole('heading', { name: 'New Project' }).parentElement?.parentElement;
    expect(dialog?.querySelector('input[type="text"]')).toHaveValue('');
  });

  it('gates the workspace until mock login and returns to login after logout', async () => {
    render(<App/>);

    expect(await screen.findByRole('dialog', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close authentication' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('ID · Email'), { target: { value: 'designer@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Process1!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByText('Mock Designer')).toBeInTheDocument();
    expect(screen.getByText('designer@example.com')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Logout'));

    expect(await screen.findByRole('dialog', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('shows the initial project name and period in the upper-left toolbar', () => {
    render(<App/>);
    const projectInfo = screen.getByTestId('project-info');

    expect(within(projectInfo).getByText('Process Map Studio')).toBeInTheDocument();
    expect(within(projectInfo).getByText('2026-01-01 ~ 2026-12-31')).toBeInTheDocument();
  });

  it('opens the same New Map actor flow from the Process Overview add button', () => {
    render(<App/>);

    fireEvent.click(screen.getByRole('button', { name: 'Add Process Map' }));

    expect(screen.getByRole('heading', { name: 'Select Actors for New Map' })).toBeInTheDocument();
  });

  it('evenly fills the paper with initial roles and newly added phases', () => {
    render(<App/>);

    expect(screen.getByTestId('role-resizer-role-1').closest('g.cursor-ns-resize')).toHaveAttribute(
      'transform',
      'translate(0, 288.66666666666663)',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Manage Phases' }));
    const phaseNameInput = screen.getByPlaceholderText('New Phase Name');
    fireEvent.change(phaseNameInput, { target: { value: 'Plan' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add phase' }));
    fireEvent.change(phaseNameInput, { target: { value: 'Execute' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add phase' }));

    const phaseResizers = document.querySelectorAll<SVGGElement>('[data-testid^="phase-width-resizer-"]');
    expect(phaseResizers).toHaveLength(2);
    expect(phaseResizers[0]).toHaveAttribute('transform', 'translate(581.5, 56)');
    expect(phaseResizers[1]).toHaveAttribute('transform', 'translate(1123, 56)');
    expect(screen.getByTestId('role-resizer-role-1').closest('g.cursor-ns-resize')).toHaveAttribute(
      'transform',
      'translate(0, 315.33333333333337)',
    );
  });

  it('handles Ctrl+S with a lower-right save notification', async () => {
    render(<App/>);

    fireEvent.keyDown(window, { key: 'S', ctrlKey: true });

    expect(await screen.findByRole('status')).toHaveTextContent('Process Map이 서버에 저장되었습니다.');
  });

  it('registers a browser-close warning after the Process Map changes', () => {
    render(<App/>);
    const cleanCloseEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanCloseEvent);
    expect(cleanCloseEvent.defaultPrevented).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Manage Phases' }));
    fireEvent.change(screen.getByPlaceholderText('New Phase Name'), { target: { value: 'Unsaved phase' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add phase' }));

    const dirtyCloseEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyCloseEvent);
    expect(dirtyCloseEvent.defaultPrevented).toBe(true);
  });

  it('asks before changing projects when the current workspace is unsaved', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<App/>);

    fireEvent.click(screen.getByRole('button', { name: 'Manage Phases' }));
    fireEvent.change(screen.getByPlaceholderText('New Phase Name'), { target: { value: 'Unsaved phase' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add phase' }));
    fireEvent.click(screen.getByTitle('Load Project'));

    expect(await screen.findByRole('heading', { name: '프로젝트 열기' })).toBeInTheDocument();
    expect(confirmSpy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '테스트 프로젝트 프로젝트 열기' }));

    expect(confirmSpy).toHaveBeenCalledWith('저장되지 않은 변경사항이 있습니다. 프로젝트를 변경하면 변경사항이 사라집니다. 계속하시겠습니까?');
    expect(screen.getByRole('heading', { name: '프로젝트 열기' })).toBeInTheDocument();

    confirmSpy.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: '테스트 프로젝트 프로젝트 열기' }));
    expect(await within(screen.getByTestId('project-info')).findByText('테스트 프로젝트')).toBeInTheDocument();
    confirmSpy.mockRestore();
  });

  it('closes the selector without loading when the current project is selected', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    vi.mocked(dataApi.load).mockClear();
    render(<App/>);

    fireEvent.click(screen.getByTitle('Load Project'));
    fireEvent.click(await screen.findByRole('button', { name: 'Process Map Studio 프로젝트 열기' }));

    expect(screen.queryByRole('heading', { name: '프로젝트 열기' })).not.toBeInTheDocument();
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(dataApi.load).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('opens the registered-project modal from the toolbar', async () => {
    render(<App/>);

    fireEvent.click(screen.getByRole('button', { name: 'Load Project' }));

    expect(await screen.findByRole('heading', { name: '프로젝트 열기' })).toBeInTheDocument();
    expect(screen.getByText('테스트 프로젝트')).toBeInTheDocument();
  });

  it('restores and records the last viewed project after email login', async () => {
    vi.mocked(projectApi.getLastViewed).mockResolvedValueOnce({ id: 'project-test', name: '테스트 프로젝트', customer: '고객사', startDate: '2026-01-01', endDate: '2026-12-31', myRole: 'ADMIN' });
    render(<App />);
    fireEvent.change(await screen.findByLabelText('ID · Email'), { target: { value: 'designer@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Process1!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await within(screen.getByTestId('project-info')).findByText('테스트 프로젝트')).toBeInTheDocument();
    expect(projectApi.setLastViewed).toHaveBeenCalledWith('project-test');
  });

  it('retains an applied toolbar color as the active creation color', () => {
    render(<App/>);

    fireEvent.click(screen.getByRole('button', { name: 'Fill Color: #ffffff' }));
    fireEvent.change(screen.getByPlaceholderText('#RRGGBB'), { target: { value: '#FDE68A' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(screen.getByRole('button', { name: 'Fill Color: #FDE68A' })).toBeInTheDocument();
    expect(screen.getByTestId('active-fill-color')).toHaveStyle({ backgroundColor: '#FDE68A' });
  });

  it('restores the last selected object colors as the next object and line creation defaults', async () => {
    render(<App/>);

    fireEvent.click(screen.getByRole('button', { name: 'Fill Color: #ffffff' }));
    fireEvent.change(screen.getByPlaceholderText('#RRGGBB'), { target: { value: '#FDE68A' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    fireEvent.click(screen.getByRole('button', { name: /Border\/Line Color/ }));
    fireEvent.change(screen.getByPlaceholderText('#RRGGBB'), { target: { value: '#7C3AED' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    fireEvent.click(screen.getByRole('button', { name: /Text Color/ }));
    fireEvent.change(screen.getByPlaceholderText('#RRGGBB'), { target: { value: '#92400E' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    fireEvent.click(screen.getByTitle('Unit Process (ID)'));
    const canvas = document.getElementById('process-map-svg')!;
    Object.defineProperty(canvas, 'createSVGPoint', {
      value: () => ({
        x: 0,
        y: 0,
        matrixTransform() { return { x: this.x, y: this.y }; },
      }),
    });
    Object.defineProperty(canvas, 'getScreenCTM', { value: () => ({ inverse: () => ({}) }) });
    fireEvent.mouseDown(canvas, { button: 0, clientX: 500, clientY: 350 });
    const createdNode = await screen.findByTestId(/process-node-node-/);

    fireEvent.doubleClick(canvas);
    fireEvent.click(screen.getByRole('button', { name: 'Fill Color: #FDE68A' }));
    fireEvent.change(screen.getByPlaceholderText('#RRGGBB'), { target: { value: '#DCFCE7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    fireEvent.doubleClick(createdNode);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Fill Color: #FDE68A' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Border/Line Color: #7C3AED' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Text Color: #92400E' })).toBeInTheDocument();
    });
  });

  it('preserves Korean IME composition while adding a child actor', () => {
    render(<App/>);

    fireEvent.click(screen.getByRole('button', { name: 'Manage Actors' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Add Child Actor' })[0]);

    const childNameInput = screen.getByPlaceholderText('New Child Name');
    fireEvent.change(childNameInput, { target: { value: '한글역할' } });

    expect(screen.getByPlaceholderText('New Child Name')).toBe(childNameInput);
    expect(childNameInput).toHaveValue('한글역할');

    fireEvent.keyDown(childNameInput, { key: 'Enter', code: 'Enter', isComposing: true, keyCode: 229 });
    expect(screen.getByPlaceholderText('New Child Name')).toBe(childNameInput);

    fireEvent.keyDown(childNameInput, { key: 'Enter', code: 'Enter', isComposing: false, keyCode: 13 });
    expect(screen.getByText('한글역할')).toBeInTheDocument();
  });

  it('reorders sibling actors by drag and keeps the order after applying changes', () => {
    render(<App/>);

    fireEvent.click(screen.getByRole('button', { name: 'Manage Actors' }));
    const actorList = screen.getByRole('list', { name: 'Actor order' });
    const dataTransfer = createDataTransfer();
    const userHandle = within(actorList).getByRole('button', { name: 'Reorder actor User' });
    const systemRow = within(actorList).getByRole('listitem', { name: 'Actor System' });

    fireEvent.dragStart(userHandle, { dataTransfer });
    fireEvent.dragOver(systemRow, { dataTransfer });
    fireEvent.drop(systemRow, { dataTransfer });

    expect(within(actorList).getAllByRole('listitem').map(item => item.getAttribute('aria-label'))).toEqual([
      'Actor System',
      'Actor User',
      'Actor Administrator',
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Apply Changes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Manage Actors' }));

    const reopenedActorList = screen.getByRole('list', { name: 'Actor order' });
    expect(within(reopenedActorList).getAllByRole('listitem').map(item => item.getAttribute('aria-label'))).toEqual([
      'Actor System',
      'Actor User',
      'Actor Administrator',
    ]);
  });

  it('reorders phases by drag and keeps their order after reopening the manager', () => {
    render(<App/>);

    fireEvent.click(screen.getByRole('button', { name: 'Manage Phases' }));
    const newPhaseInput = screen.getByPlaceholderText('New Phase Name');

    fireEvent.change(newPhaseInput, { target: { value: 'First phase' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add phase' }));
    fireEvent.change(newPhaseInput, { target: { value: 'Second phase' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add phase' }));

    const phaseList = screen.getByRole('list', { name: 'Phase order' });
    const dataTransfer = createDataTransfer();
    const firstHandle = within(phaseList).getByRole('button', { name: 'Reorder phase First phase' });
    const secondRow = within(phaseList).getByRole('listitem', { name: 'Phase Second phase' });

    fireEvent.dragStart(firstHandle, { dataTransfer });
    fireEvent.dragOver(secondRow, { dataTransfer });
    fireEvent.drop(secondRow, { dataTransfer });

    expect(within(phaseList).getAllByRole('listitem').map(item => item.getAttribute('aria-label'))).toEqual([
      'Phase Second phase',
      'Phase First phase',
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Manage Phases' }));

    const reopenedPhaseList = screen.getByRole('list', { name: 'Phase order' });
    expect(within(reopenedPhaseList).getAllByRole('listitem').map(item => item.getAttribute('aria-label'))).toEqual([
      'Phase Second phase',
      'Phase First phase',
    ]);
  });

  it('keeps Lock & Edit state scoped to the Process Map page that requested it', async () => {
    const project = { id: 'project-lock', name: 'Lock Project', customer: 'Customer', startDate: '2026-01-01', endDate: '2026-12-31', myRole: 'OWNER' as const };
    const diagrams = [
      { ID: 'map-1', NAME: 'Primary Map', DESCRIPTION: '', NODES: [], LINKS: [], ROLES: [], PHASES: [], PAPER_SIZE: 'A4' as const },
      { ID: 'map-2', NAME: 'Secondary Map', DESCRIPTION: '', NODES: [], LINKS: [], ROLES: [], PHASES: [], PAPER_SIZE: 'A4' as const },
    ];
    const serverLocks = new Map<string, NonNullable<Awaited<ReturnType<typeof collaborationApi.getMapLock>>>>();
    vi.mocked(authApi.me).mockResolvedValueOnce({ id: 'user-1', email: 'owner@example.com', name: 'Owner' });
    vi.mocked(projectApi.getLastViewed).mockResolvedValueOnce(project);
    vi.mocked(dataApi.load).mockResolvedValueOnce({ project, diagrams, mapVersions: { 'map-1': 0, 'map-2': 0 } });
    vi.mocked(collaborationApi.getMapLock).mockImplementation(async (_projectId, mapId) => serverLocks.get(mapId) ?? null);
    vi.mocked(collaborationApi.acquireMapLock).mockImplementation(async (projectId, mapId, clientInstanceId) => {
      const serverLock = {
        projectId,
        mapId,
        clientInstanceId,
        lockToken: `token-${mapId}`,
        holder: { id: 'user-1', email: 'owner@example.com', name: 'Owner' },
        acquiredAt: '2026-07-22T00:00:00Z',
        expiresAt: '2026-07-22T00:01:30Z',
        version: 1,
      };
      serverLocks.set(mapId, serverLock);
      return serverLock;
    });
    vi.mocked(collaborationApi.releaseMapLock).mockImplementation(async (_projectId, mapId) => { serverLocks.delete(mapId); });

    render(<App />);
    await waitFor(() => expect(collaborationApi.getMapLock).toHaveBeenCalledWith('project-lock', 'map-2'));
    fireEvent.click(await screen.findByRole('button', { name: 'Lock & Edit' }));
    expect(await screen.findByRole('button', { name: 'Unlock' })).toBeInTheDocument();
    expect(await screen.findByTestId('process-map-lock-map-1')).toHaveAttribute('title', 'Locked by Owner');

    fireEvent.click(screen.getByRole('group', { name: /Page 2: Secondary Map/ }));

    expect(await screen.findByRole('button', { name: 'Lock & Edit' })).toBeInTheDocument();
    expect(collaborationApi.releaseMapLock).not.toHaveBeenCalled();
    expect(collaborationApi.acquireMapLock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('process-map-lock-map-1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('group', { name: /Page 1: Primary Map/ }));

    expect(await screen.findByRole('button', { name: 'Unlock' })).toBeInTheDocument();
    expect(screen.getByText('You hold the active map lock')).toBeInTheDocument();
  });
});
