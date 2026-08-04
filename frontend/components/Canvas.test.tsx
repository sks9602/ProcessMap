import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Canvas } from './Canvas';
import { ArrowShape, LineStyle, LinkType, NodeType, type LinkData, type MapNameStyle, type NodeData, type Phase } from '../types';

const circularNodes: NodeData[] = [
  { ID: 'start', TYPE: NodeType.START, PARENT_ID: null, LABEL: 'Start', X: 100, Y: 100, WIDTH: 30, HEIGHT: 30 },
  { ID: 'end', TYPE: NodeType.END, PARENT_ID: null, LABEL: 'End', X: 180, Y: 100, WIDTH: 30, HEIGHT: 30 },
  { ID: 'help', TYPE: NodeType.HELP, PARENT_ID: null, LABEL: 'Help', X: 260, Y: 100, WIDTH: 30, HEIGHT: 30 },
];

/** Renders a minimal Process Map canvas for visual-object behavior tests. */
function renderCanvas(nodes: NodeData[] = circularNodes, phases: Phase[] = [], links: LinkData[] = [], selectedLinkIds = new Set<string>(), hideProcessIds = false, needsRefresh = false, onRefresh = vi.fn(), mapNameStyle?: MapNameStyle, onMapNameStyleChange = vi.fn(), canDragMapName = false, onNodeResize = vi.fn(), selectedNodeIds = new Set<string>(), onCopyNodesForDrag = vi.fn()) {
  return render(
    <Canvas
      mapName="Test Map"
      mapNameStyle={mapNameStyle}
      nodes={nodes}
      links={links}
      roles={[{ ID: 'role-1', NAME: 'Role', HEIGHT: 200, ORDER: 0 }]}
      phases={phases}
      phaseHeight={40}
      paperSize="A4"
      hideProcessIds={hideProcessIds}
      viewStack={[]}
      currentViewId={null}
      toolMode="SELECT"
      selectedNodeIds={selectedNodeIds}
      selectedLinkIds={selectedLinkIds}
      onNodesMove={vi.fn()}
      onCopyNodesForDrag={onCopyNodesForDrag}
      onNodeResize={onNodeResize}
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
      needsRefresh={needsRefresh}
      onRefresh={onRefresh}
      onMapNameStyleChange={onMapNameStyleChange}
      canDragMapName={canDragMapName}
    />,
  );
}

/** Provides the minimal SVG coordinate conversion contract missing from jsdom. */
function mockCanvasCoordinates() {
  const canvas = document.querySelector('#process-map-svg') as SVGSVGElement;
  Object.defineProperty(canvas, 'createSVGPoint', {
    value: () => ({
      x: 0,
      y: 0,
      matrixTransform() { return { x: this.x, y: this.y }; },
    }),
  });
  Object.defineProperty(canvas, 'getScreenCTM', {
    value: () => ({ inverse: () => ({}) }),
  });
}

describe('Canvas circular objects and role resizer', () => {
  it('renders the Process Map name above the Phase area with the shared style', () => {
    renderCanvas([], [{ ID: 'phase-1', NAME: 'Phase', WIDTH: 200, HEIGHT: 40, ORDER: 0 }]);

    expect(screen.getByTestId('map-name-text')).toHaveTextContent('Test Map');
    expect(screen.getByTestId('map-name-background')).toHaveAttribute('x', '40');
    expect(screen.getByTestId('map-name-background')).toHaveAttribute('y', '4');
    expect(screen.getByTestId('map-name-background')).toHaveAttribute('width', '240');
    expect(screen.getByTestId('map-name-background')).toHaveAttribute('height', '28');
    expect(screen.getByTestId('phase-width-resizer-phase-1').getAttribute('transform')).toContain(', 56)');
  });

  it('moves the Process Map name horizontally and snaps it to the paper center', () => {
    const onMapNameStyleChange = vi.fn();
    renderCanvas([], [], [], new Set(), false, false, vi.fn(), undefined, onMapNameStyleChange, true);

    const mapNameLayer = screen.getByTestId('map-name-layer');
    mockCanvasCoordinates();

    fireEvent.mouseDown(mapNameLayer, { button: 0, clientX: 40, clientY: 10 });
    fireEvent.mouseMove(screen.getByTestId('canvas-scroll-area'), { clientX: 445, clientY: 80 });

    expect(onMapNameStyleChange).toHaveBeenLastCalledWith({ X: 441.5 });
    expect(onMapNameStyleChange.mock.calls.at(-1)?.[0]).not.toHaveProperty('Y');
  });

  it('shows a Process Unit-style selection and center guides only while the Map Name is dragged', () => {
    renderCanvas([], [], [], new Set(), false, false, vi.fn(), undefined, vi.fn(), true);
    const mapNameLayer = screen.getByTestId('map-name-layer');
    mockCanvasCoordinates();

    fireEvent.mouseDown(mapNameLayer, { button: 0, clientX: 40, clientY: 10 });

    expect(screen.getByTestId('map-name-selection').querySelectorAll('rect')).toHaveLength(9);
    expect(screen.getByTestId('drag-center-guide-vertical')).toHaveAttribute('stroke-width', '1');
    expect(screen.getByTestId('drag-center-guide-horizontal')).toHaveAttribute('stroke-dasharray', '5 5');

    fireEvent.mouseUp(screen.getByTestId('canvas-scroll-area'), { clientX: 40, clientY: 10 });

    expect(screen.queryByTestId('drag-center-guides')).not.toBeInTheDocument();
    expect(screen.getByTestId('map-name-selection')).toBeInTheDocument();
  });

  it('shows and removes the same center guides while an Object is dragged', () => {
    renderCanvas([{
      ID: 'unit', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Unit',
      X: 100, Y: 100, WIDTH: 120, HEIGHT: 50,
    }]);
    mockCanvasCoordinates();

    fireEvent.mouseDown(screen.getByTestId('process-node-unit'), { button: 0, clientX: 120, clientY: 120 });
    expect(screen.getByTestId('drag-center-guides')).toBeInTheDocument();

    fireEvent.mouseUp(screen.getByTestId('canvas-scroll-area'), { clientX: 120, clientY: 120 });
    expect(screen.queryByTestId('drag-center-guides')).not.toBeInTheDocument();
  });

  it('resizes the Process Map Name from its handles and keeps its center fixed with Ctrl', () => {
    const onMapNameStyleChange = vi.fn();
    renderCanvas([], [], [], new Set(), false, false, vi.fn(), undefined, onMapNameStyleChange, true);
    mockCanvasCoordinates();

    fireEvent.mouseDown(screen.getByTestId('map-name-layer'), { button: 0, clientX: 40, clientY: 10 });
    fireEvent.mouseUp(screen.getByTestId('canvas-scroll-area'), { clientX: 40, clientY: 10 });
    fireEvent.mouseDown(screen.getByTestId('map-name-resize-e'), { button: 0, clientX: 280, clientY: 18 });
    fireEvent.mouseMove(screen.getByTestId('canvas-scroll-area'), { clientX: 300, clientY: 18, ctrlKey: true });

    expect(onMapNameStyleChange).toHaveBeenLastCalledWith({
      X: 20,
      Y: 4,
      WIDTH: 280,
      HEIGHT: 28,
    });
  });

  it('keeps an Object center fixed when a resize handle is dragged with Ctrl', () => {
    const onNodeResize = vi.fn();
    const unit: NodeData = {
      ID: 'unit-resize', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Unit',
      X: 100, Y: 80, WIDTH: 120, HEIGHT: 60,
    };
    renderCanvas([unit], [], [], new Set(), false, false, vi.fn(), undefined, vi.fn(), false, onNodeResize, new Set([unit.ID]));
    mockCanvasCoordinates();

    fireEvent.mouseDown(screen.getByTestId('node-resize-unit-resize-se'), { button: 0, clientX: 220, clientY: 140 });
    fireEvent.mouseMove(screen.getByTestId('canvas-scroll-area'), { clientX: 230, clientY: 145, ctrlKey: true });

    expect(onNodeResize).toHaveBeenLastCalledWith('unit-resize', 90, 75, 140, 70);
  });

  it('copies an already selected Object only after its body is dragged with Ctrl', () => {
    const unit: NodeData = {
      ID: 'unit-copy-source', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Unit',
      X: 100, Y: 80, WIDTH: 120, HEIGHT: 60,
    };
    const onCopyNodesForDrag = vi.fn().mockReturnValue([
      { id: 'unit-copy-result', x: 105, y: 80 },
    ]);
    renderCanvas(
      [unit], [], [], new Set(), false, false, vi.fn(), undefined, vi.fn(), false,
      vi.fn(), new Set([unit.ID]), onCopyNodesForDrag,
    );
    mockCanvasCoordinates();

    fireEvent.mouseDown(screen.getByTestId('process-node-unit-copy-source'), {
      button: 0, clientX: 150, clientY: 100, ctrlKey: true,
    });
    expect(onCopyNodesForDrag).not.toHaveBeenCalled();

    fireEvent.mouseMove(screen.getByTestId('canvas-scroll-area'), {
      clientX: 152, clientY: 100,
    });
    expect(onCopyNodesForDrag).not.toHaveBeenCalled();

    fireEvent.mouseMove(screen.getByTestId('canvas-scroll-area'), {
      clientX: 155, clientY: 100,
    });
    expect(onCopyNodesForDrag).toHaveBeenCalledWith(['unit-copy-source'], 5, 0);
  });

  it('moves an already selected Object without copying when Ctrl is not pressed', () => {
    const unit: NodeData = {
      ID: 'unit-move-source', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Unit',
      X: 100, Y: 80, WIDTH: 120, HEIGHT: 60,
    };
    const onCopyNodesForDrag = vi.fn();
    renderCanvas(
      [unit], [], [], new Set(), false, false, vi.fn(), undefined, vi.fn(), false,
      vi.fn(), new Set([unit.ID]), onCopyNodesForDrag,
    );
    mockCanvasCoordinates();

    fireEvent.mouseDown(screen.getByTestId('process-node-unit-move-source'), {
      button: 0, clientX: 150, clientY: 100,
    });
    fireEvent.mouseMove(screen.getByTestId('canvas-scroll-area'), {
      clientX: 155, clientY: 100,
    });

    expect(onCopyNodesForDrag).not.toHaveBeenCalled();
  });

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

  it('renders the Help name as its title and preserves safe description formatting', () => {
    renderCanvas([{
      ID: 'help-visible', TYPE: NodeType.HELP, PARENT_ID: null, LABEL: 'Policy Guide',
      DESCRIPTION: '<p><strong>Required step</strong><script>alert(1)</script></p>', HELP_VISIBLE: true,
      X: 100, Y: 100, WIDTH: 180, HEIGHT: 120,
    }]);

    expect(screen.getByText('Policy Guide')).toBeInTheDocument();
    expect(screen.getByText('Required step').tagName).toBe('STRONG');
    expect(document.querySelector('.help-rich-text script')).not.toBeInTheDocument();
    expect(screen.getByTestId('help-expanded-rect-help-visible')).toBeInTheDocument();
    const helpIcon = screen.getByTestId('help-expanded-icon-help-visible');
    const helpIconCircle = helpIcon.querySelector('circle');
    expect(helpIconCircle).toBeInTheDocument();
    expect(helpIconCircle).toHaveAttribute('cx', '0');
    expect(helpIconCircle).toHaveAttribute('cy', '0');
    expect(helpIcon.querySelector('text')).toHaveTextContent('?');
  });

  it('renders links only for HTTP(S) node URLs and blocks executable schemes', () => {
    const { container } = renderCanvas([
      { ID: 'safe', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Safe', URL: 'https://example.com/path', X: 100, Y: 100, WIDTH: 120, HEIGHT: 50 },
      { ID: 'javascript', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Bad JS', URL: 'javascript:alert(1)', X: 250, Y: 100, WIDTH: 120, HEIGHT: 50 },
      { ID: 'data', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Bad Data', URL: 'data:text/html,bad', X: 400, Y: 100, WIDTH: 120, HEIGHT: 50 },
    ], [], [], new Set(), true);

    const anchors = Array.from(container.querySelectorAll('a'));
    expect(anchors).toHaveLength(1);
    expect(anchors[0]).toHaveAttribute('href', 'https://example.com/path');
  });

  it('renders a Unit Process rich-text name with formatting and line breaks', () => {
    renderCanvas([{
      ID: 'rich-name', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, PROCESS_ID: 'P-01',
      LABEL: '<div><strong>Review</strong></div><div>Next line</div><script>run()</script>',
      X: 100, Y: 100, WIDTH: 160, HEIGHT: 70,
    }]);

    const richName = screen.getByTestId('unit-process-name-rich-name');
    expect(screen.getByText('Review').tagName).toBe('STRONG');
    expect(screen.getByText('Next line')).toBeInTheDocument();
    expect(richName).toHaveStyle({ whiteSpace: 'pre-wrap' });
    expect(richName.querySelector('script')).not.toBeInTheDocument();
  });

  it('renders independent Process ID and Name fill and text colors', () => {
    renderCanvas([{
      ID: 'colored-unit', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, PROCESS_ID: 'P-Color',
      LABEL: 'Colored Process', X: 100, Y: 100, WIDTH: 160, HEIGHT: 70,
      BORDER_COLOR: '#111827', PROCESS_ID_FILL_COLOR: '#DBEAFE', PROCESS_ID_TEXT_COLOR: '#1D4ED8',
      NAME_FILL_COLOR: '#FEF3C7', NAME_TEXT_COLOR: '#92400E',
    }]);

    expect(screen.getByTestId('unit-process-id-fill-colored-unit')).toHaveAttribute('fill', '#DBEAFE');
    expect(screen.getByTestId('unit-process-name-fill-colored-unit')).toHaveAttribute('fill', '#FEF3C7');
    expect(screen.getByTestId('unit-process-id-text-colored-unit')).toHaveStyle({ color: '#1D4ED8' });
    expect(screen.getByTestId('unit-process-name-colored-unit')).toHaveStyle({ color: '#92400E' });
  });

  it('reserves compact header space and bottom room for the final role resizer', () => {
    renderCanvas([]);

    expect(screen.getByTestId('canvas-breadcrumb')).toHaveClass('h-6');
    expect(screen.getByTestId('horizontal-ruler')).toHaveClass('h-[16px]');
    expect(screen.getByTestId('canvas-scroll-area')).toHaveClass('pb-2', 'pr-2');
    expect(document.getElementById('process-map-svg')).toHaveClass('overflow-visible');
  });

  it('zooms in five-percent steps and clamps the canvas between 50 and 200 percent', () => {
    renderCanvas();
    const svg = document.getElementById('process-map-svg');
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' });
    const zoomOut = screen.getByRole('button', { name: 'Zoom out' });

    fireEvent.click(zoomIn);
    expect(svg).toHaveAttribute('data-zoom-percent', '105');

    for (let index = 0; index < 30; index += 1) fireEvent.click(zoomIn);
    expect(svg).toHaveAttribute('data-zoom-percent', '200');
    expect(zoomIn).toBeDisabled();

    for (let index = 0; index < 40; index += 1) fireEvent.click(zoomOut);
    expect(svg).toHaveAttribute('data-zoom-percent', '50');
    expect(zoomOut).toBeDisabled();
  });

  it('keeps phase width and phase-height resizers hidden until their resize areas are hovered', () => {
    renderCanvas([], [{ ID: 'phase-1', NAME: 'Phase', WIDTH: 200, HEIGHT: 40, ORDER: 0 }]);

    expect(screen.getByTestId('phase-width-resizer-phase-1')).toHaveClass('opacity-0', 'group-hover:opacity-100');
    expect(screen.getByTestId('phase-height-resizer')).toHaveClass('opacity-0', 'group-hover:opacity-100');
    expect(screen.getByTestId('phase-width-resizer-phase-1')).toHaveAttribute('data-export-exclude', 'true');
    expect(screen.getByTestId('phase-height-resizer')).toHaveAttribute('data-export-exclude', 'true');
    expect(screen.getByTestId('role-resizer-role-1')).toHaveAttribute('data-export-exclude', 'true');
  });

  it('renders shared Phase-boundary resizers above both adjacent Phase headers', () => {
    renderCanvas([], [
      { ID: 'phase-1', NAME: 'Phase 1', WIDTH: 200, HEIGHT: 40, ORDER: 0 },
      { ID: 'phase-2', NAME: 'Phase 2', WIDTH: 200, HEIGHT: 40, ORDER: 1 },
    ]);

    const resizerLayer = screen.getByTestId('phase-width-resizers-layer');
    expect(resizerLayer.parentElement?.lastElementChild).toBe(resizerLayer);
    expect(screen.getByTestId('phase-width-resizer-phase-1').querySelector('rect')).toHaveAttribute('width', '10');
    expect(screen.getByTestId('phase-width-resizer-phase-2').querySelector('rect')).toHaveAttribute('width', '10');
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

  it('shows the changed-page refresh action immediately before the map name', () => {
    const onRefresh = vi.fn();
    renderCanvas([], [], [], new Set(), false, true, onRefresh);

    fireEvent.click(screen.getByRole('button', { name: 'Test Map 변경사항 다시 불러오기' }));

    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it('renders one straight-link bridge while preserving its hit area and arrow marker', () => {
    const nodes: NodeData[] = [
      { ID: 'left', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Left', X: 0, Y: 40, WIDTH: 20, HEIGHT: 20 },
      { ID: 'right', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Right', X: 100, Y: 40, WIDTH: 20, HEIGHT: 20 },
      { ID: 'top', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Top', X: 50, Y: 0, WIDTH: 20, HEIGHT: 20 },
      { ID: 'bottom', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Bottom', X: 50, Y: 100, WIDTH: 20, HEIGHT: 20 },
    ];
    const links: LinkData[] = [
      { ID: 'horizontal', SOURCE_ID: 'left', TARGET_ID: 'right', PARENT_ID: null, TYPE: LinkType.STRAIGHT, STYLE: LineStyle.SOLID, COLOR: '#374151', START_MARKER: ArrowShape.NONE, END_MARKER: ArrowShape.ARROW },
      { ID: 'vertical', SOURCE_ID: 'top', TARGET_ID: 'bottom', PARENT_ID: null, TYPE: LinkType.STRAIGHT, STYLE: LineStyle.SOLID, COLOR: '#374151', START_MARKER: ArrowShape.NONE, END_MARKER: ArrowShape.ARROW },
    ];

    renderCanvas(nodes, [], links);
    const firstStroke = screen.getByTestId('link-stroke-horizontal');
    const bridgedStroke = screen.getByTestId('link-stroke-vertical');
    const hitArea = bridgedStroke.parentElement?.querySelector('path[stroke="transparent"]');

    expect(firstStroke.getAttribute('d')).not.toContain(' A 6 6 ');
    expect(bridgedStroke.getAttribute('d')).toContain(' A 6 6 ');
    expect(hitArea).toHaveAttribute('d', bridgedStroke.getAttribute('d'));
    expect(bridgedStroke.getAttribute('marker-end')).toContain('marker-ARROW');
    const bridgePathBeforeHover = bridgedStroke.getAttribute('d');
    fireEvent.mouseEnter(bridgedStroke.parentElement!);
    expect(screen.getByTestId('link-stroke-vertical')).toHaveAttribute('d', bridgePathBeforeHover);
  });

  it('highlights both endpoint objects while a connector is hovered', () => {
    const link: LinkData = {
      ID: 'hover-link', SOURCE_ID: 'start', TARGET_ID: 'end', PARENT_ID: null, TYPE: LinkType.STRAIGHT,
      STYLE: LineStyle.SOLID, COLOR: '#374151', START_MARKER: ArrowShape.NONE, END_MARKER: ArrowShape.ARROW,
    };
    renderCanvas(circularNodes, [], [link]);

    const linkGroup = screen.getByTestId('link-stroke-hover-link').parentElement;
    fireEvent.mouseEnter(linkGroup!);

    expect(screen.getByTestId('process-node-start').querySelector('circle')).toHaveAttribute('stroke', '#2563eb');
    expect(screen.getByTestId('process-node-end').querySelector('circle')).toHaveAttribute('stroke', '#2563eb');
  });

  it('shows cardinal and Process ID area center guides while an endpoint is dragged', () => {
    const nodes: NodeData[] = [
      { ID: 'start-guide', TYPE: NodeType.START, PARENT_ID: null, LABEL: 'Start', X: 100, Y: 100, WIDTH: 40, HEIGHT: 40 },
      { ID: 'unit-guide', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Review', PROCESS_ID: 'P-01', X: 260, Y: 100, WIDTH: 120, HEIGHT: 60 },
    ];
    const link: LinkData = {
      ID: 'guide-link', SOURCE_ID: 'start-guide', TARGET_ID: 'unit-guide', PARENT_ID: null, TYPE: LinkType.STRAIGHT,
      STYLE: LineStyle.SOLID, COLOR: '#374151', START_MARKER: ArrowShape.NONE, END_MARKER: ArrowShape.ARROW,
    };
    renderCanvas(nodes, [], [link], new Set(['guide-link']));

    fireEvent.mouseDown(screen.getByTestId('link-source-anchor-guide-link'));

    expect(document.querySelectorAll('[data-testid^="connection-anchor-start-guide-"]')).toHaveLength(4);
    expect(document.querySelectorAll('[data-testid^="connection-anchor-unit-guide-"]')).toHaveLength(6);
    expect(screen.getByTestId('connection-anchor-unit-guide-4').querySelector('circle')).toHaveAttribute('cy', '110');
    expect(screen.getByTestId('connection-anchor-unit-guide-5').querySelector('circle')).toHaveAttribute('cy', '110');
  });
});
