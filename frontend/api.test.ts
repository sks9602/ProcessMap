import { describe, expect, it } from 'vitest';
import { isProjectDataResponse, isProjectListResponse } from './api';

describe('project API response validation', () => {
  it('rejects the Vite HTML fallback as a project list', () => {
    expect(isProjectListResponse('<!doctype html>')).toBe(false);
    expect(isProjectListResponse([{ id: 'project-1', name: '프로젝트' }])).toBe(true);
  });

  it('requires a Process Map array in project detail responses', () => {
    expect(isProjectDataResponse('<!doctype html>')).toBe(false);
    expect(isProjectDataResponse({ diagrams: [] })).toBe(true);
  });
});
