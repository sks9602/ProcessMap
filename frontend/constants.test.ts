import { describe, expect, it } from 'vitest';
import { DEFAULT_NODE_SIZE } from './constants';
import { NodeType } from './types';

describe('default circular object sizes', () => {
  it('creates help, start, and end objects at the same size', () => {
    expect(DEFAULT_NODE_SIZE[NodeType.HELP]).toEqual(DEFAULT_NODE_SIZE[NodeType.START]);
    expect(DEFAULT_NODE_SIZE[NodeType.HELP]).toEqual(DEFAULT_NODE_SIZE[NodeType.END]);
  });
});
