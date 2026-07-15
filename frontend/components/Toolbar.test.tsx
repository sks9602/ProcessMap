import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ArrowShape, LineStyle } from '../types';
import { Toolbar } from './Toolbar';

/** Renders the toolbar with stable no-op callbacks and a replaceable width handler. */
function renderToolbar(onLineWidthChange = vi.fn()) {
  render(
    <Toolbar
      user={null}
      projectInfo={null}
      currentTool="SELECT"
      onSetTool={vi.fn()}
      onAddProcessMap={vi.fn()}
      onManageActors={vi.fn()}
      onManagePhases={vi.fn()}
      onAlign={vi.fn()}
      onOpenColorPicker={vi.fn()}
      onLineStyleChange={vi.fn()}
      onLineWidthChange={onLineWidthChange}
      onArrowShapeChange={vi.fn()}
      activeLineStyle={LineStyle.SOLID}
      activeLineWidth={2}
      activeArrowShape={ArrowShape.ARROW}
      activeFillColor="#fef3c7"
      activeStrokeColor="#2563eb"
      activeTextColor="#111827"
      onExport={vi.fn()}
      onImport={vi.fn()}
      onDownloadImage={vi.fn()}
      onSaveData={vi.fn()}
      onNewProject={vi.fn()}
      onEditProject={vi.fn()}
      onLoadProject={vi.fn()}
      onLoginClick={vi.fn()}
      onSignupClick={vi.fn()}
      onLogout={vi.fn()}
      onEditUser={vi.fn()}
      onToggleObjectList={vi.fn()}
    />,
  );

  return { onLineWidthChange };
}

describe('Toolbar line controls', () => {
  it('shows the active line width and reports a new width selection', () => {
    const { onLineWidthChange } = renderToolbar();
    const widthSelector = screen.getByRole('combobox', { name: 'Line width' });

    expect(widthSelector).toHaveValue('2');
    fireEvent.change(widthSelector, { target: { value: '4' } });

    expect(onLineWidthChange).toHaveBeenCalledWith(4);
  });

  it('uses the compact toolbar height and matches the Process Overview width', () => {
    renderToolbar();

    expect(screen.getByTestId('main-toolbar')).toHaveClass('h-[50px]');
    expect(screen.getByTestId('project-info')).toHaveClass('w-64', 'min-w-[256px]');
    expect(screen.getByText('Object')).toBeInTheDocument();
    expect(screen.getByText('Line')).toBeInTheDocument();
    expect(screen.getByText('Align')).toBeInTheDocument();
    expect(screen.getByText('Data')).toBeInTheDocument();
  });

  it('shows the retained fill, stroke, and text colors in the toolbar swatches', () => {
    renderToolbar();

    expect(screen.getByTestId('active-fill-color')).toHaveStyle({ backgroundColor: '#fef3c7' });
    expect(screen.getByTestId('active-stroke-color')).toHaveStyle({ backgroundColor: '#2563eb' });
    expect(screen.getByTestId('active-text-color')).toHaveStyle({ backgroundColor: '#111827' });
  });
});
