import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LineStyle, NodeType, type DiagramData, type ProcessMapLock } from '../types';
import { SidebarLeft } from './SidebarLeft';

const diagrams: DiagramData[] = [
  { ID: 'map-1', NAME: '첫 번째 맵', DESCRIPTION: '첫 번째 Process Map 전체 설명', NODES: [], LINKS: [], ROLES: [], PHASES: [] },
  { ID: 'map-2', NAME: '두 번째 맵', DESCRIPTION: '두 번째 Process Map 전체 설명', NODES: [], LINKS: [], ROLES: [], PHASES: [] },
];

/** Renders the sidebar with replaceable interaction spies. */
function renderSidebar(onReorderDiagrams = vi.fn(), onAddProcessMap = vi.fn(), staleDiagramIds = new Set<string>(), onRefreshDiagram = vi.fn(), mapLocks: Record<string, ProcessMapLock> = {}) {
  render(<SidebarLeft diagrams={diagrams} activeDiagramId="map-1" onSelectDiagram={vi.fn()} onDoubleClickDiagram={vi.fn()} onReorderDiagrams={onReorderDiagrams} onContextMenu={vi.fn()} onUpdateDiagram={vi.fn()} onAddProcessMap={onAddProcessMap} staleDiagramIds={staleDiagramIds} onRefreshDiagram={onRefreshDiagram} mapLocks={mapLocks}/>);
  return { onReorderDiagrams, onAddProcessMap, onRefreshDiagram };
}

describe('SidebarLeft Process Map cards', () => {
  it('shows automatic Page numbers and full-description tooltips', () => {
    renderSidebar();

    expect(screen.getByTestId('process-overview-header')).toHaveTextContent('Process Overview(2)');
    expect(screen.getByText('01')).toBeInTheDocument();
    expect(screen.getByText('02')).toBeInTheDocument();
    expect(screen.getByTestId('page-number-map-1')).toHaveClass('absolute', 'top-1', 'left-1');
    expect(screen.getByText('첫 번째 Process Map 전체 설명')).toHaveAttribute('title', '첫 번째 Process Map 전체 설명');
  });

  it('halves the card, minimap, title, and control spacing', () => {
    renderSidebar();

    expect(screen.getByTestId('process-map-card-map-1')).toHaveClass('p-1.5');
    expect(screen.getByTestId('minimap-preview-map-1')).toHaveClass('mb-1');
  });

  it('aligns the header with the canvas rulers and opens the New Map flow', () => {
    const { onAddProcessMap } = renderSidebar();

    expect(screen.getByTestId('process-overview-header')).toHaveClass('h-10');
    fireEvent.click(screen.getByRole('button', { name: 'Add Process Map' }));
    expect(onAddProcessMap).toHaveBeenCalledTimes(1);
  });

  it('reports the source and destination Page when a card is dragged', () => {
    const { onReorderDiagrams } = renderSidebar();
    const firstCard = screen.getByRole('group', { name: 'Page 1: 첫 번째 맵. Alt와 위아래 화살표로 순서 변경' });
    const secondCard = screen.getByRole('group', { name: 'Page 2: 두 번째 맵. Alt와 위아래 화살표로 순서 변경' });

    fireEvent.dragStart(firstCard, { dataTransfer: { effectAllowed: 'move', setData: vi.fn() } });
    fireEvent.dragEnter(secondCard);
    fireEvent.dragEnd(firstCard);

    expect(onReorderDiagrams).toHaveBeenCalledWith(0, 1);
  });

  it('supports keyboard reordering with Alt and arrow keys', () => {
    const { onReorderDiagrams } = renderSidebar();
    const firstCard = screen.getByRole('group', { name: 'Page 1: 첫 번째 맵. Alt와 위아래 화살표로 순서 변경' });

    fireEvent.keyDown(firstCard, { key: 'ArrowDown', altKey: true });

    expect(onReorderDiagrams).toHaveBeenCalledWith(0, 1);
  });

  it('shows a refresh action beside the drag icon only for a changed page', () => {
    const onRefreshDiagram = vi.fn();
    renderSidebar(vi.fn(), vi.fn(), new Set(['map-2']), onRefreshDiagram);

    expect(screen.queryByRole('button', { name: '첫 번째 맵 변경사항 다시 불러오기' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '두 번째 맵 변경사항 다시 불러오기' }));

    expect(onRefreshDiagram).toHaveBeenCalledWith('map-2');
  });

  it('shows the Lock holder icon before only the locked Process Map name', () => {
    renderSidebar(vi.fn(), vi.fn(), new Set(), vi.fn(), {
      'map-2': {
        projectId: 'project-1', mapId: 'map-2', lockToken: '', clientInstanceId: 'other-client',
        holder: { id: 'user-2', name: 'Editor User', email: 'editor@example.com' },
        acquiredAt: '2026-07-22T01:00:00Z', expiresAt: '2026-07-22T01:01:00Z',
      },
    });

    expect(screen.queryByTestId('process-map-lock-map-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('process-map-lock-map-2')).toHaveAttribute('title', 'Locked by Editor User');
    expect(screen.getByLabelText('두 번째 맵 locked by Editor User')).toBeInTheDocument();
  });

  it('shows a green lock and key for a Process Map locked by this browser', () => {
    renderSidebar(vi.fn(), vi.fn(), new Set(), vi.fn(), {
      'map-1': {
        projectId: 'project-1', mapId: 'map-1', lockToken: 'owned-token', clientInstanceId: 'this-client',
        holder: { id: 'user-1', name: 'Owner User', email: 'owner@example.com' },
        acquiredAt: '2026-07-22T01:00:00Z', expiresAt: '2026-07-22T01:01:00Z',
      },
    });

    expect(screen.getByTestId('process-map-lock-map-1')).toHaveClass('text-emerald-600');
    expect(screen.getByTestId('process-map-lock-map-1')).toHaveClass('relative', 'h-[15px]', 'w-[15px]');
    expect(screen.getByTestId('process-map-lock-key-map-1')).toHaveAttribute('width', '7');
  });

  it('renders a solid object as a continuous one-pixel minimap border', () => {
    const solidDiagram: DiagramData = {
      ...diagrams[0],
      NODES: [{
        ID: 'solid-node', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null,
        X: 100, Y: 100, WIDTH: 140, HEIGHT: 50, LABEL: 'Solid object',
        BORDER_STYLE: LineStyle.SOLID, BORDER_WIDTH: 4, BORDER_COLOR: '#123456',
      }],
    };

    render(<SidebarLeft diagrams={[solidDiagram]} activeDiagramId="map-1" onSelectDiagram={vi.fn()} onDoubleClickDiagram={vi.fn()} onReorderDiagrams={vi.fn()} onContextMenu={vi.fn()} onUpdateDiagram={vi.fn()} onAddProcessMap={vi.fn()}/>);

    expect(screen.getByTestId('minimap-node-solid-node')).toHaveStyle({ border: '1px solid #123456' });
  });
});
