import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LineStyle, NodeType, type DiagramData } from '../types';
import { SidebarLeft } from './SidebarLeft';

const diagrams: DiagramData[] = [
  { ID: 'map-1', NAME: '첫 번째 맵', DESCRIPTION: '첫 번째 Process Map 전체 설명', NODES: [], LINKS: [], ROLES: [], PHASES: [] },
  { ID: 'map-2', NAME: '두 번째 맵', DESCRIPTION: '두 번째 Process Map 전체 설명', NODES: [], LINKS: [], ROLES: [], PHASES: [] },
];

/** Renders the sidebar with replaceable interaction spies. */
function renderSidebar(onReorderDiagrams = vi.fn()) {
  render(<SidebarLeft diagrams={diagrams} activeDiagramId="map-1" onSelectDiagram={vi.fn()} onDoubleClickDiagram={vi.fn()} onReorderDiagrams={onReorderDiagrams} onContextMenu={vi.fn()} onUpdateDiagram={vi.fn()}/>);
  return { onReorderDiagrams };
}

describe('SidebarLeft Process Map cards', () => {
  it('shows automatic Page numbers and full-description tooltips', () => {
    renderSidebar();

    expect(screen.getByText('Process Overview')).toHaveTextContent('(2)');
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

  it('renders a solid object as a continuous one-pixel minimap border', () => {
    const solidDiagram: DiagramData = {
      ...diagrams[0],
      NODES: [{
        ID: 'solid-node', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null,
        X: 100, Y: 100, WIDTH: 140, HEIGHT: 50, LABEL: 'Solid object',
        BORDER_STYLE: LineStyle.SOLID, BORDER_WIDTH: 4, BORDER_COLOR: '#123456',
      }],
    };

    render(<SidebarLeft diagrams={[solidDiagram]} activeDiagramId="map-1" onSelectDiagram={vi.fn()} onDoubleClickDiagram={vi.fn()} onReorderDiagrams={vi.fn()} onContextMenu={vi.fn()} onUpdateDiagram={vi.fn()}/>);

    expect(screen.getByTestId('minimap-node-solid-node')).toHaveStyle({ border: '1px solid #123456' });
  });
});
