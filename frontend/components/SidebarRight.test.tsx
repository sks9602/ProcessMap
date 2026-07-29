import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NodeType, type DiagramData, type NodeData, type ObjectLibraryItem } from '../types';
import { SidebarRight } from './SidebarRight';

const helpNode: NodeData = {
  ID: 'help', TYPE: NodeType.HELP, PARENT_ID: null, LABEL: 'Guide', DESCRIPTION: '',
  X: 100, Y: 100, WIDTH: 180, HEIGHT: 120, HELP_VISIBLE: true,
  CREATED_AT: '2026-07-20T01:02:03', UPDATED_AT: '2026-07-21T04:05:06',
};

const diagram: DiagramData = {
  ID: 'map', NAME: 'Map', DESCRIPTION: '', NODES: [helpNode], LINKS: [], ROLES: [], PHASES: [],
  CREATED_AT: '2026-07-18T01:02:03', UPDATED_AT: '2026-07-19T04:05:06',
};

const libraryItem: ObjectLibraryItem = {
  key: 'HELP:guide',
  node: helpNode,
  usages: [
    { diagramId: 'map', diagramName: 'Main Process Map' },
    { diagramId: 'map-2', diagramName: 'Review Process Map' },
  ],
};

const reviewOnlyItem: ObjectLibraryItem = {
  key: 'UNIT_PROCESS:review',
  node: {
    ID: 'review', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Review', PROCESS_ID: 'P-200',
    X: 0, Y: 0, WIDTH: 120, HEIGHT: 50,
  },
  usages: [{ diagramId: 'map-2', diagramName: 'Review Process Map' }],
};

const processMapOptions = [
  { diagramId: 'map', diagramName: 'Main Process Map' },
  { diagramId: 'map-2', diagramName: 'Review Process Map' },
  { diagramId: 'map-3', diagramName: 'Empty Process Map' },
];

/** Renders the Help detail form with a replaceable node-update handler. */
function renderHelpDetails(onUpdateNode = vi.fn()) {
  render(
    <SidebarRight
      selectedNode={helpNode}
      selectedLink={null}
      selectedPhase={null}
      selectedRole={null}
      activeDiagram={diagram}
      isOpen
      onClose={vi.fn()}
      onUpdateNode={onUpdateNode}
      onUpdateLink={vi.fn()}
      onUpdatePhase={vi.fn()}
      onUpdateRole={vi.fn()}
      onUpdateDiagram={vi.fn()}
      onDelete={vi.fn()}
    />,
  );
  return onUpdateNode;
}

/** Renders the Help details as a locked, scrollable inspector. */
function renderReadOnlyHelpDetails() {
  render(
    <SidebarRight
      selectedNode={helpNode} selectedLink={null} selectedPhase={null} selectedRole={null}
      activeDiagram={diagram} isOpen readOnly onClose={vi.fn()} onUpdateNode={vi.fn()}
      onUpdateLink={vi.fn()} onUpdatePhase={vi.fn()} onUpdateRole={vi.fn()}
      onUpdateDiagram={vi.fn()} onDelete={vi.fn()}
    />,
  );
}

/** Renders a Unit Process inspector for rich-text name editing tests. */
function renderUnitProcessDetails(onUpdateNode = vi.fn()) {
  const unitNode: NodeData = {
    ID: 'unit', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'New Process', PROCESS_ID: 'P-New',
    X: 100, Y: 100, WIDTH: 140, HEIGHT: 50,
  };
  render(
    <SidebarRight selectedNode={unitNode} selectedLink={null} selectedPhase={null} selectedRole={null}
      activeDiagram={{ ...diagram, NODES: [unitNode] }} isOpen onClose={vi.fn()} onUpdateNode={onUpdateNode}
      onUpdateLink={vi.fn()} onUpdatePhase={vi.fn()} onUpdateRole={vi.fn()}
      onUpdateDiagram={vi.fn()} onDelete={vi.fn()} />,
  );
  return onUpdateNode;
}

describe('SidebarRight Help visibility', () => {
  it('lets an OWNER edit the Map Name and shared geometry', () => {
    const onUpdateDiagram = vi.fn();
    const onUpdateMapNameStyle = vi.fn();
    render(
      <SidebarRight selectedNode={null} selectedLink={null} selectedPhase={null} selectedRole={null}
        activeDiagram={diagram} isOpen canEditMapName onClose={vi.fn()} onUpdateNode={vi.fn()}
        onUpdateLink={vi.fn()} onUpdatePhase={vi.fn()} onUpdateRole={vi.fn()}
        onUpdateDiagram={onUpdateDiagram} onUpdateMapNameStyle={onUpdateMapNameStyle} onDelete={vi.fn()} />,
    );

    fireEvent.change(screen.getByLabelText('Map Name'), { target: { value: 'Owner Map' } });
    fireEvent.change(screen.getByLabelText('Map Name W'), { target: { value: '320' } });

    expect(onUpdateDiagram).toHaveBeenCalledWith({ NAME: 'Owner Map' });
    expect(onUpdateMapNameStyle).toHaveBeenCalledWith({ WIDTH: 320 });
    expect(screen.getByText('Map Name Style · All Pages')).toBeInTheDocument();
  });

  it('keeps Map Name and style read-only for a non-OWNER while leaving Description editable', () => {
    render(
      <SidebarRight selectedNode={null} selectedLink={null} selectedPhase={null} selectedRole={null}
        activeDiagram={diagram} isOpen canEditMapName={false} onClose={vi.fn()} onUpdateNode={vi.fn()}
        onUpdateLink={vi.fn()} onUpdatePhase={vi.fn()} onUpdateRole={vi.fn()}
        onUpdateDiagram={vi.fn()} onUpdateMapNameStyle={vi.fn()} onDelete={vi.fn()} />,
    );

    expect(screen.getByLabelText('Map Name')).toBeDisabled();
    expect(screen.getByLabelText('Map Name W')).toBeDisabled();
    expect(screen.getByLabelText('Map Description')).not.toBeDisabled();
    expect(screen.getByText(/only by an OWNER holding the Map lock/i)).toBeInTheDocument();
  });

  it('edits a Unit Process name with sanitized rich text and line breaks', () => {
    const onUpdateNode = renderUnitProcessDetails();
    const editor = screen.getByRole('textbox', { name: 'Name rich text' });

    editor.innerHTML = '<div><strong>Review</strong></div><div>Next line</div><script>run()</script>';
    fireEvent.input(editor);

    expect(onUpdateNode).toHaveBeenLastCalledWith('unit', {
      LABEL: '<div><strong>Review</strong></div><div>Next line</div>',
    });
    expect(screen.getByRole('toolbar', { name: 'Name formatting' })).toBeInTheDocument();
  });

  it('edits separate Process ID and Name colors in a compact inspector', () => {
    const onUpdateNode = renderUnitProcessDetails();

    fireEvent.change(screen.getByRole('textbox', { name: 'Process ID Fill hex' }), { target: { value: '#DBEAFE' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Process ID Text hex' }), { target: { value: '#1D4ED8' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Name Fill hex' }), { target: { value: '#FEF3C7' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Name Text hex' }), { target: { value: '#92400E' } });

    expect(onUpdateNode).toHaveBeenCalledWith('unit', { PROCESS_ID_FILL_COLOR: '#DBEAFE' });
    expect(onUpdateNode).toHaveBeenCalledWith('unit', { PROCESS_ID_TEXT_COLOR: '#1D4ED8' });
    expect(onUpdateNode).toHaveBeenCalledWith('unit', { NAME_FILL_COLOR: '#FEF3C7', BACKGROUND_COLOR: '#FEF3C7' });
    expect(onUpdateNode).toHaveBeenCalledWith('unit', { NAME_TEXT_COLOR: '#92400E', TEXT_COLOR: '#92400E' });
    expect(screen.getByText('Geometry').parentElement).toHaveClass('flex', 'items-center');
    expect(screen.getByTestId('right-sidebar-scroll')).toHaveClass('px-3', 'py-2');
  });

  it('stores the expanded size and returns the Help object to icon dimensions', () => {
    const onUpdateNode = renderHelpDetails();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Show Help Text on Map' }));

    expect(onUpdateNode).toHaveBeenCalledWith('help', {
      HELP_VISIBLE: false,
      HELP_EXPANDED_WIDTH: 180,
      HELP_EXPANDED_HEIGHT: 120,
      WIDTH: 30,
      HEIGHT: 30,
    });
  });

  it('shows object audit dates in details and the List panel', () => {
    const { rerender } = render(
      <SidebarRight selectedNode={helpNode} selectedLink={null} selectedPhase={null} selectedRole={null}
        activeDiagram={diagram} isOpen onClose={vi.fn()} onUpdateNode={vi.fn()} onUpdateLink={vi.fn()}
        onUpdatePhase={vi.fn()} onUpdateRole={vi.fn()} onUpdateDiagram={vi.fn()} onDelete={vi.fn()} />,
    );
    expect(screen.getByText('Upsert Dates')).toBeInTheDocument();
    expect(screen.getAllByText(/2026/)).toHaveLength(2);

    rerender(
      <SidebarRight selectedNode={null} selectedLink={null} selectedPhase={null} selectedRole={null}
        activeDiagram={diagram} isOpen onClose={vi.fn()} onUpdateNode={vi.fn()} onUpdateLink={vi.fn()}
        onUpdatePhase={vi.fn()} onUpdateRole={vi.fn()} onUpdateDiagram={vi.fn()} onDelete={vi.fn()}
        isObjectListMode objectLibraryItems={[libraryItem]} />,
    );
    expect(screen.getAllByText(/2026/)).toHaveLength(2);
  });

  it('keeps the inspector scrollable while disabling only editing controls', () => {
    renderReadOnlyHelpDetails();

    expect(screen.getByTestId('right-sidebar-scroll')).toHaveClass('overflow-y-auto');
    expect(screen.getByTestId('right-sidebar-scroll')).not.toHaveClass('pointer-events-none');
    expect(screen.getByRole('button', { name: 'Delete Object' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Description rich text' })).toHaveAttribute('contenteditable', 'false');
    expect(screen.getByRole('button', { name: 'Bold' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Close Process Info' })).not.toBeDisabled();
  });

  it('keeps Object Library search and navigation enabled while a locked Map disables drag', () => {
    const onNavigateToDiagram = vi.fn();
    render(
      <SidebarRight selectedNode={null} selectedLink={null} selectedPhase={null} selectedRole={null}
        activeDiagram={diagram} isOpen readOnly onClose={vi.fn()} onUpdateNode={vi.fn()}
        onUpdateLink={vi.fn()} onUpdatePhase={vi.fn()} onUpdateRole={vi.fn()}
        onUpdateDiagram={vi.fn()} onDelete={vi.fn()} isObjectListMode objectLibraryItems={[libraryItem]}
        processMapOptions={processMapOptions} onNavigateToDiagram={onNavigateToDiagram} />,
    );

    expect(screen.getByTestId('right-sidebar-scroll')).toHaveClass('overflow-y-auto');
    expect(screen.getByRole('textbox', { name: 'Search name or ID' })).not.toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Filter Process Map' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Sort Order' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Guide Drag to Map' })).toBeDisabled();
    const usageSelect = screen.getByRole('combobox', { name: 'Guide used Process Map' });
    expect(usageSelect).not.toBeDisabled();
    expect(within(usageSelect).getByRole('option', { name: 'Main Process Map' })).toBeInTheDocument();
    expect(within(usageSelect).getByRole('option', { name: 'Review Process Map' })).toBeInTheDocument();
    expect(screen.queryByText('Used Process Map')).not.toBeInTheDocument();
    const gotoButton = screen.getByRole('button', { name: 'Goto Guide Process Map' });
    expect(gotoButton).toBeDisabled();
    fireEvent.change(usageSelect, { target: { value: 'map-2' } });
    expect(onNavigateToDiagram).not.toHaveBeenCalled();
    expect(gotoButton).not.toBeDisabled();
    fireEvent.click(gotoButton);
    expect(onNavigateToDiagram).toHaveBeenCalledWith('map-2');
    expect(screen.getByTitle(/Created 2026/)).toHaveTextContent('Created 2026-07-20 / Updated 2026-07-21');
    expect(screen.getByRole('button', { name: 'Close Process Info' })).not.toBeDisabled();
  });

  it('enables only the drag icon when an editable Map does not already use the object', () => {
    const reusableItem = { ...libraryItem, usages: [{ diagramId: 'map-2', diagramName: 'Review Process Map' }] };
    render(
      <SidebarRight selectedNode={null} selectedLink={null} selectedPhase={null} selectedRole={null}
        activeDiagram={diagram} isOpen onClose={vi.fn()} onUpdateNode={vi.fn()} onUpdateLink={vi.fn()}
        onUpdatePhase={vi.fn()} onUpdateRole={vi.fn()} onUpdateDiagram={vi.fn()} onDelete={vi.fn()}
        isObjectListMode objectLibraryItems={[reusableItem]} />,
    );

    expect(screen.getByRole('button', { name: 'Guide Drag to Map' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Guide Drag to Map' })).toHaveAttribute('draggable', 'true');
  });

  it('disables drag in edit mode when the active Process Map already uses the object', () => {
    render(
      <SidebarRight selectedNode={null} selectedLink={null} selectedPhase={null} selectedRole={null}
        activeDiagram={diagram} isOpen onClose={vi.fn()} onUpdateNode={vi.fn()} onUpdateLink={vi.fn()}
        onUpdatePhase={vi.fn()} onUpdateRole={vi.fn()} onUpdateDiagram={vi.fn()} onDelete={vi.fn()}
        isObjectListMode objectLibraryItems={[libraryItem]} processMapOptions={processMapOptions} />,
    );

    expect(screen.getByRole('button', { name: 'Guide Drag to Map' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Guide Drag to Map' })).toHaveAttribute('draggable', 'false');
  });

  it('shows all project objects by default and filters them by Process Overview page', () => {
    render(
      <SidebarRight selectedNode={null} selectedLink={null} selectedPhase={null} selectedRole={null}
        activeDiagram={diagram} isOpen onClose={vi.fn()} onUpdateNode={vi.fn()} onUpdateLink={vi.fn()}
        onUpdatePhase={vi.fn()} onUpdateRole={vi.fn()} onUpdateDiagram={vi.fn()} onDelete={vi.fn()}
        isObjectListMode objectLibraryItems={[libraryItem, reviewOnlyItem]} processMapOptions={processMapOptions} />,
    );

    expect(screen.getByText('Guide')).toBeInTheDocument();
    expect(screen.getByText('Review')).toBeInTheDocument();
    const mapFilter = screen.getByRole('combobox', { name: 'Filter Process Map' });
    expect(within(mapFilter).getByRole('option', { name: 'Empty Process Map' })).toBeInTheDocument();
    fireEvent.change(mapFilter, { target: { value: 'map' } });
    expect(screen.getByText('Guide')).toBeInTheDocument();
    expect(screen.queryByText('Review')).not.toBeInTheDocument();
  });
});
