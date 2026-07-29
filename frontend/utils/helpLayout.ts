import { DEFAULT_NODE_SIZE } from '../constants';
import { NodeType, type NodeData } from '../types';

export const DEFAULT_HELP_EXPANDED_SIZE = { WIDTH: 220, HEIGHT: 140 } as const;

/** Returns the persisted size transition for switching a Help object between icon and text modes. */
export function getHelpVisibilityUpdates(node: NodeData, helpVisible: boolean): Partial<NodeData> {
  if (helpVisible) {
    return {
      HELP_VISIBLE: true,
      WIDTH: node.HELP_EXPANDED_WIDTH ?? DEFAULT_HELP_EXPANDED_SIZE.WIDTH,
      HEIGHT: node.HELP_EXPANDED_HEIGHT ?? DEFAULT_HELP_EXPANDED_SIZE.HEIGHT,
    };
  }

  return {
    HELP_VISIBLE: false,
    HELP_EXPANDED_WIDTH: node.HELP_VISIBLE ? node.WIDTH : node.HELP_EXPANDED_WIDTH,
    HELP_EXPANDED_HEIGHT: node.HELP_VISIBLE ? node.HEIGHT : node.HELP_EXPANDED_HEIGHT,
    WIDTH: DEFAULT_NODE_SIZE[NodeType.HELP].WIDTH,
    HEIGHT: DEFAULT_NODE_SIZE[NodeType.HELP].HEIGHT,
  };
}
