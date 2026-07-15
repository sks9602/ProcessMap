import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from './App';

vi.mock('./api', () => ({
  authApi: {
    login: vi.fn().mockResolvedValue({ email: 'designer@example.com', name: 'Mock Designer', token: 'mock-token' }),
    signup: vi.fn().mockResolvedValue({ email: 'designer@example.com', name: 'Mock Designer', token: 'mock-token' }),
    oauthLogin: vi.fn().mockResolvedValue({ email: 'google.user@gmail.com', name: 'Google User', token: 'mock-oauth-token' }),
    updateUser: vi.fn(),
  },
  projectApi: {
    getList: vi.fn().mockResolvedValue([
      { id: 'project-test', name: '테스트 프로젝트', customer: '고객사', startDate: '2026-01-01', endDate: '2026-12-31' },
    ]),
  },
  dataApi: {},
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
  it('gates the workspace until mock login and returns to login after logout', async () => {
    render(<App/>);

    expect(screen.getByRole('dialog', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close authentication' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('ID · Email'), { target: { value: 'designer@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Process1!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByText('Mock Designer')).toBeInTheDocument();
    expect(screen.getByText('designer@example.com')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Logout'));

    expect(screen.getByRole('dialog', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('shows the OAuth user in the toolbar after provider login', async () => {
    render(<App/>);

    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));

    expect(await screen.findByText('Google User')).toBeInTheDocument();
    expect(screen.getByText('google.user@gmail.com')).toBeInTheDocument();
  });

  it('opens the registered-project modal from the toolbar', async () => {
    render(<App/>);

    fireEvent.click(screen.getByRole('button', { name: 'Load Project' }));

    expect(await screen.findByRole('heading', { name: '프로젝트 열기' })).toBeInTheDocument();
    expect(screen.getByText('테스트 프로젝트')).toBeInTheDocument();
  });

  it('retains an applied toolbar color as the active creation color', () => {
    render(<App/>);

    fireEvent.click(screen.getByRole('button', { name: 'Fill Color: #ffffff' }));
    fireEvent.change(screen.getByPlaceholderText('#RRGGBB'), { target: { value: '#FDE68A' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(screen.getByRole('button', { name: 'Fill Color: #FDE68A' })).toBeInTheDocument();
    expect(screen.getByTestId('active-fill-color')).toHaveStyle({ backgroundColor: '#FDE68A' });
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
});
