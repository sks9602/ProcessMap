import { describe, expect, it } from 'vitest';
import { adaptAuthResponse, adaptLock, adaptMember, adaptMembershipApplication, adaptProject, adaptShareCode, adaptUser, isProjectDataResponse, isProjectListResponse } from './api';
import { mergeRefreshedMapLock } from './App';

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

describe('backend DTO adapters', () => {
  it('normalizes numeric user IDs returned by session bootstrap and profile update', () => {
    expect(adaptUser({ id: 42, email: 'bootstrap@example.com', name: 'Bootstrap User' })).toEqual({
      id: '42',
      email: 'bootstrap@example.com',
      name: 'Bootstrap User',
    });
  });

  it('normalizes flat auth, project, member, and share-code responses', () => {
    expect(adaptAuthResponse({ id: 7, email: 'user@example.com', name: 'User', token: 'access' })).toEqual({
      accessToken: 'access',
      user: { id: '7', email: 'user@example.com', name: 'User' },
    });
    expect(adaptProject({ id: 9, name: 'Project', customer: 'Customer', startDate: '2026-01-01', endDate: '2026-12-31', version: 3, role: 'ADMIN', participantCount: 4, ownerName: 'Owner', ownerEmail: 'owner@example.com' })).toMatchObject({ id: '9', myRole: 'ADMIN', version: 3, participantCount: 4, ownerName: 'Owner', ownerEmail: 'owner@example.com' });
    expect(adaptMember({ memberId: 4, userId: 7, email: 'user@example.com', name: 'User', role: 'VIEWER' }, '9')).toMatchObject({ projectId: '9', user: { id: '7' }, role: 'VIEWER' });
    expect(adaptShareCode({ shareCodeId: 5, code: 'invite', role: 'ADMIN', active: false })).toMatchObject({ id: '5', revoked: true });
    expect(adaptMembershipApplication({ applicationId: 6, userId: 8, email: 'pending@example.com', name: 'Pending', requestedRole: 'VIEWER', status: 'PENDING' }, '9')).toMatchObject({ id: '6', projectId: '9', applicant: { id: '8' }, requestedRole: 'VIEWER' });
  });

  it('preserves a one-time lock token only for the same holder and client instance', () => {
    const acquired = adaptLock({ processMapId: 3, holderUserId: 7, holderName: 'User', holderEmail: 'user@example.com', clientInstanceId: 'client-1', leaseExpiresAt: '2026-07-16T00:01:00Z', version: 1, lockToken: 'secret' }, '9', 'map-1');
    const refreshed = adaptLock({ processMapId: 3, holderUserId: 7, holderName: 'User', holderEmail: 'user@example.com', clientInstanceId: 'client-1', leaseExpiresAt: '2026-07-16T00:02:00Z', version: 1, lockToken: null }, '9', 'map-1');
    expect(mergeRefreshedMapLock(acquired, refreshed)?.lockToken).toBe('secret');
    expect(mergeRefreshedMapLock(acquired, { ...refreshed, clientInstanceId: 'client-2' })?.lockToken).toBe('');
  });
});
