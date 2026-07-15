import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Canvas } from './Canvas';
import { ArrowShape, LineStyle, LinkType, NodeType, type LinkData, type NodeData, type Phase } from '../types';

const circularNodes: NodeData[] = [
  { ID: 'start', TYPE: NodeType.START, PARENT_ID: null, LABEL: 'Start', X: 100, Y: 100, WIDTH: 30, HEIGHT: 30 },
  { ID: 'end', TYPE: NodeType.END, PARENT_ID: null, LABEL: 'End', X: 180, Y: 100, WIDTH: 30, HEIGHT: 30 },
  { ID: 'help', TYPE: NodeType.HELP, PARENT_ID: null, LABEL: 'Help', X: 260, Y: 100, WIDTH: 30, HEIGHT: 30 },
];

/** Renders a minimal Process Map canvas for visual-object behavior tests. */
function renderCanvas(nodes: NodeData[] = circularNodes, phases: Phase[] = [], links: LinkData[] = []) {
  render(
    <Canvas
      mapName="Test Map"
      nodes={nodes}
      links={links}
      roles={[{ ID: 'role-1', NAME: 'Role', HEIGHT: 200, ORDER: 0 }]}
      phases={phases}
      phaseHeight={40}
      paperSize="A4"
      viewStack={[]}
      currentViewId={null}
      toolMode="SELECT"
      selectedNodeIds={new Set()}
      selectedLinkIds={new Set()}
      onNodesMove={vi.fn()}
      onNodeResize={vi.fn()}
      onRoleResize={vi.fn()}
      onRoleReorder={vi.fn()}
      onPhaseResize={vi.fn()}
      onPhaseHeightChange={vi.fn()}
      onPaperSizeChange={vi.fn()}
      onAddLink={vi.fn()}
      onUpdateNode={vi.fn()}
      onUpdateLink={vi.fn()}
      onSelectionChange={vi.fn()}
      onNavigate={vi.fn()}
      onContextMenu={vi.fn()}
      onBackgroundClick={vi.fn()}
      onDoubleClickHandler={vi.fn()}
    />,
  );
}

describe('Canvas circular objects and role resizer', () => {
  it('renders start and end objects with compact symbols', () => {
    renderCanvas();

    expect(screen.getByText('▶')).toBeInTheDocument();
    expect(screen.getByText('■')).toBeInTheDocument();
    expect(screen.queryByText('Start')).not.toBeInTheDocument();
    expect(screen.queryByText('End')).not.toBeInTheDocument();
  });

  it('keeps the role resizer hidden until its resize area is hovered', () => {
    renderCanvas([]);

    expect(screen.getByTestId('role-resizer-role-1')).toHaveClass('opacity-0', 'group-hover:opacity-100');
  });

  it('reserves compact header space and bottom room for the final role resizer', () => {
    renderCanvas([]);

    expect(screen.getByTestId('canvas-breadcrumb')).toHaveClass('h-6');
    expect(screen.getByTestId('horizontal-ruler')).toHaveClass('h-[16px]');
    expect(screen.getByTestId('canvas-scroll-area')).toHaveClass('pb-2', 'pr-2');
    expect(document.getElementById('process-map-svg')).toHaveClass('overflow-visible');
  });

  it('keeps phase width and phase-height resizers hidden until their resize areas are hovered', () => {
    renderCanvas([], [{ ID: 'phase-1', NAME: 'Phase', WIDTH: 200, HEIGHT: 40, ORDER: 0 }]);

    expect(screen.getByTestId('phase-width-resizer-phase-1')).toHaveClass('opacity-0', 'group-hover:opacity-100');
    expect(screen.getByTestId('phase-height-resizer')).toHaveClass('opacity-0', 'group-hover:opacity-100');
  });

  it('renders the same persisted pattern and thickness on object borders and connectors', () => {
    const styledNodes: NodeData[] = [
      { ID: 'source', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Source', X: 100, Y: 100, WIDTH: 120, HEIGHT: 50, BORDER_STYLE: LineStyle.DASHED, BORDER_WIDTH: 4 },
      { ID: 'target', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Target', X: 320, Y: 100, WIDTH: 120, HEIGHT: 50 },
    ];
    const styledLink: LinkData = {
      ID: 'link-1', SOURCE_ID: 'source', TARGET_ID: 'target', PARENT_ID: null, TYPE: LinkType.STRAIGHT,
      STYLE: LineStyle.DASHED, LINE_WIDTH: 4, COLOR: '#374151', START_MARKER: ArrowShape.NONE, END_MARKER: ArrowShape.ARROW,
    };

    renderCanvas(styledNodes, [], [styledLink]);

    const objectBorder = screen.getByTestId('process-node-source').querySelector('rect');
    expect(objectBorder).toHaveAttribute('stroke-width', '4');
    expect(objectBorder).toHaveAttribute('stroke-dasharray', '5,5');
    expect(screen.getByTestId('link-stroke-link-1')).toHaveAttribute('stroke-width', '4');
    expect(screen.getByTestId('link-stroke-link-1')).toHaveAttribute('stroke-dasharray', '5,5');
  });
});
