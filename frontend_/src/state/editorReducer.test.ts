import { describe, expect, it } from 'vitest';
import { SAMPLE_PROCESS_MAP } from '../data/sampleMap';
import type { ProcessNode } from '../types/processMap';
import { createInitialEditorState, editorReducer } from './editorReducer';

/**
 * Verifies immutable state transitions for core editor interactions.
 */
describe('editorReducer', function editorReducerSuite() {
  /**
   * Confirms that adding a node selects it without mutating the original map.
   */
  it('adds and selects a node', function addsAndSelectsNode() {
    const state = createInitialEditorState(SAMPLE_PROCESS_MAP);
    const node: ProcessNode = {
      id: 'NEW-NODE',
      type: 'UNIT_PROCESS',
      label: 'New',
      description: '',
      x: 10,
      y: 20,
      width: 120,
      height: 60,
      fill: '#fff',
      stroke: '#000',
      textColor: '#000',
    };

    const next = editorReducer(state, { type: 'ADD_NODE', node });

    expect(next.map.nodes).toHaveLength(state.map.nodes.length + 1);
    expect(next.selection.nodeIds).toEqual([node.id]);
    expect(state.map.nodes).toHaveLength(SAMPLE_PROCESS_MAP.nodes.length);
  });

  /**
   * Confirms that deleting a node also removes its connected edges.
   */
  it('deletes a selected node and connected edges', function deletesNodeAndEdges() {
    const state = createInitialEditorState(SAMPLE_PROCESS_MAP);
    const selected = editorReducer(state, { type: 'SELECT_NODE', nodeId: 'NODE-03' });
    const next = editorReducer(selected, { type: 'DELETE_SELECTION' });
    let containsDeletedNode = false;
    let containsConnectedEdge = false;

    for (const node of next.map.nodes) {
      containsDeletedNode ||= node.id === 'NODE-03';
    }
    for (const edge of next.map.edges) {
      containsConnectedEdge ||= edge.sourceId === 'NODE-03' || edge.targetId === 'NODE-03';
    }

    expect(containsDeletedNode).toBe(false);
    expect(containsConnectedEdge).toBe(false);
  });

  /**
   * Confirms that zoom transitions remain within the supported range.
   */
  it('clamps zoom values', function clampsZoomValues() {
    const state = createInitialEditorState(SAMPLE_PROCESS_MAP);
    expect(editorReducer(state, { type: 'SET_ZOOM', zoom: 9 }).zoom).toBe(1.8);
    expect(editorReducer(state, { type: 'SET_ZOOM', zoom: 0.1 }).zoom).toBe(0.55);
  });
});
