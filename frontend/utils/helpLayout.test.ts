import { describe, expect, it } from 'vitest';
import { NodeType, type NodeData } from '../types';
import { DEFAULT_HELP_EXPANDED_SIZE, getHelpVisibilityUpdates } from './helpLayout';

const helpNode: NodeData = {
  ID: 'help', TYPE: NodeType.HELP, PARENT_ID: null, LABEL: 'Help',
  X: 100, Y: 100, WIDTH: 180, HEIGHT: 120, HELP_VISIBLE: true,
};

describe('Help visibility sizing', () => {
  it('stores the expanded size and restores the original Help icon size when hidden', () => {
    expect(getHelpVisibilityUpdates(helpNode, false)).toEqual({
      HELP_VISIBLE: false,
      HELP_EXPANDED_WIDTH: 180,
      HELP_EXPANDED_HEIGHT: 120,
      WIDTH: 30,
      HEIGHT: 30,
    });
  });

  it('restores a prior expanded size and uses a usable default on the first expansion', () => {
    expect(getHelpVisibilityUpdates({
      ...helpNode,
      HELP_VISIBLE: false,
      WIDTH: 30,
      HEIGHT: 30,
      HELP_EXPANDED_WIDTH: 180,
      HELP_EXPANDED_HEIGHT: 120,
    }, true)).toMatchObject({ HELP_VISIBLE: true, WIDTH: 180, HEIGHT: 120 });

    expect(getHelpVisibilityUpdates({ ...helpNode, HELP_VISIBLE: false, WIDTH: 30, HEIGHT: 30 }, true)).toMatchObject({
      HELP_VISIBLE: true,
      WIDTH: DEFAULT_HELP_EXPANDED_SIZE.WIDTH,
      HEIGHT: DEFAULT_HELP_EXPANDED_SIZE.HEIGHT,
    });
  });
});
