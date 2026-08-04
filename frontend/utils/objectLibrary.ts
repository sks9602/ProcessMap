import { NodeType, type DiagramData, type NodeData, type ObjectLibraryItem } from '../types';
import { getRichTextPlainText } from './richText';

const LIBRARY_NODE_TYPES = new Set([NodeType.UNIT_PROCESS, NodeType.GROUP_PROCESS, NodeType.GROUP_DIVISION]);

/** Returns a stable logical identity used to prevent duplicate processes within one map. */
export function getObjectLibraryKey(node: NodeData): string {
  const businessKey = node.PROCESS_ID?.trim() || getRichTextPlainText(node.LABEL) || node.ID;
  return `${node.TYPE}:${businessKey.toLowerCase()}`;
}

/** Reports whether the same logical process object already exists in a Process Map. */
export function diagramContainsObject(diagram: DiagramData, candidate: NodeData): boolean {
  const candidateKey = getObjectLibraryKey(candidate);
  return diagram.NODES.some(node => getObjectLibraryKey(node) === candidateKey);
}

/** Builds one library row per logical object and records every Process Map that uses it. */
export function buildObjectLibraryItems(diagrams: DiagramData[]): ObjectLibraryItem[] {
  const items = new Map<string, ObjectLibraryItem>();

  diagrams.forEach(diagram => {
    diagram.NODES.filter(node => LIBRARY_NODE_TYPES.has(node.TYPE)).forEach(node => {
      const key = getObjectLibraryKey(node);
      const existing = items.get(key);
      if (!existing) {
        items.set(key, {
          key,
          node: { ...node },
          usages: [{ diagramId: diagram.ID, diagramName: diagram.NAME }],
        });
        return;
      }

      if (!existing.usages.some(usage => usage.diagramId === diagram.ID)) {
        existing.usages.push({ diagramId: diagram.ID, diagramName: diagram.NAME });
      }
      if (node.CREATED_AT && (!existing.node.CREATED_AT || node.CREATED_AT < existing.node.CREATED_AT)) {
        existing.node.CREATED_AT = node.CREATED_AT;
      }
      if (node.UPDATED_AT && (!existing.node.UPDATED_AT || node.UPDATED_AT > existing.node.UPDATED_AT)) {
        existing.node.UPDATED_AT = node.UPDATED_AT;
      }
    });
  });

  return Array.from(items.values());
}

/** Reports whether one logical library object already exists in the requested Process Map. */
export function isObjectUsedInDiagram(item: ObjectLibraryItem, diagramId: string): boolean {
  return item.usages.some(usage => usage.diagramId === diagramId);
}
