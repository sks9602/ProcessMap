import { describe, expect, it } from 'vitest';
import { NodeType, type DiagramData, type NodeData } from '../types';
import {
  buildObjectLibraryItems,
  diagramContainsObject,
  getObjectLibraryKey,
  isObjectUsedInDiagram,
} from './objectLibrary';

/** Creates a minimal Process Object for Object Library aggregation tests. */
function node(id: string, processId: string, label: string, createdAt: string, updatedAt: string): NodeData {
  return {
    ID: id, TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, X: 0, Y: 0, WIDTH: 120, HEIGHT: 50,
    LABEL: label, PROCESS_ID: processId, CREATED_AT: createdAt, UPDATED_AT: updatedAt,
  };
}

/** Creates a minimal Process Map containing the supplied Object instances. */
function diagram(id: string, name: string, nodes: NodeData[]): DiagramData {
  return { ID: id, NAME: name, DESCRIPTION: '', NODES: nodes, LINKS: [], ROLES: [], PHASES: [] };
}

describe('Object Library aggregation', () => {
  it('deduplicates by Process ID and records every using Process Map', () => {
    const items = buildObjectLibraryItems([
      diagram('map-1', 'Main Process Map', [node('a', 'P-100', 'Approve', '2026-07-20', '2026-07-21')]),
      diagram('map-2', 'Review Map', [node('b', 'P-100', 'Renamed Approve', '2026-07-19', '2026-07-22')]),
    ]);

    expect(items).toHaveLength(1);
    expect(items[0].usages).toEqual([
      { diagramId: 'map-1', diagramName: 'Main Process Map' },
      { diagramId: 'map-2', diagramName: 'Review Map' },
    ]);
    expect(items[0].node.CREATED_AT).toBe('2026-07-19');
    expect(items[0].node.UPDATED_AT).toBe('2026-07-22');
    expect(isObjectUsedInDiagram(items[0], 'map-2')).toBe(true);
  });

  it('uses type and normalized name when a Process ID is absent', () => {
    const value = node('a', '', ' Shared Group ', '2026-07-20', '2026-07-21');
    value.TYPE = NodeType.GROUP_PROCESS;

    expect(getObjectLibraryKey(value)).toBe('GROUP_PROCESS:shared group');
  });

  it('prevents a logical process object from being added twice to one Process Map', () => {
    const current = diagram('map-1', 'Main Process Map', [
      node('a', 'P-100', 'Approve', '2026-07-20', '2026-07-21'),
    ]);
    const duplicate = node('b', 'p-100', 'Renamed Approve', '2026-07-20', '2026-07-22');
    const different = node('c', 'P-200', 'Review', '2026-07-20', '2026-07-22');

    expect(diagramContainsObject(current, duplicate)).toBe(true);
    expect(diagramContainsObject(current, different)).toBe(false);
  });

  it('uses the visible rich-text name instead of stored markup for a no-ID object key', () => {
    const plain = node('plain', '', 'Review\nNext line', '', '');
    const formatted = node('formatted', '', '<div><strong>Review</strong></div><div>Next line</div>', '', '');

    expect(getObjectLibraryKey(formatted)).toBe(getObjectLibraryKey(plain));
  });
});
