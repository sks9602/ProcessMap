import { describe, expect, it } from 'vitest';
import { getMockProjectData, getMockProjects } from './mockProjects';

describe('mock project data', () => {
  it('returns registered projects with unique identifiers', () => {
    const projects = getMockProjects();

    expect(projects.length).toBeGreaterThan(1);
    expect(new Set(projects.map(({ id }) => id)).size).toBe(projects.length);
  });

  it('returns project-specific Process Maps without sharing mutable arrays', () => {
    const project = getMockProjects()[0];
    const firstLoad = getMockProjectData(project.id!);
    const secondLoad = getMockProjectData(project.id!);

    expect(firstLoad?.project.name).toBe(project.name);
    expect(firstLoad?.diagrams.length).toBeGreaterThan(0);
    expect(firstLoad?.diagrams).not.toBe(secondLoad?.diagrams);
  });
});
