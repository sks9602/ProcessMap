import React, { useState } from 'react';
import { Check, KeyRound, Lock, LockKeyhole, RefreshCw, Shield, UserMinus, UserPlus, Users, Wifi, WifiOff, X, XCircle } from 'lucide-react';
import type { ProcessMapLock, ProjectMember, ProjectMembershipApplication, ProjectRole } from '../types';
import type { RealtimeStatus } from '../realtime';

interface CollaborationControlsProps {
  enabled: boolean;
  open: boolean;
  role: ProjectRole;
  members: ProjectMember[];
  applications: ProjectMembershipApplication[];
  mapLock: ProcessMapLock | null;
  realtimeStatus: RealtimeStatus;
  readOnly: boolean;
  ownsLock: boolean;
  busy: boolean;
  error: string | null;
  onRefresh: () => void;
  onClose: () => void;
  onAcquireLock: () => void;
  onReleaseLock: () => void;
  onForceReleaseLock: (reason: string) => void;
  onUpdateMember: (userId: string, role: 'ADMIN' | 'VIEWER') => void;
  onRemoveMember: (userId: string) => void;
  onAddMember: (email: string, role: 'ADMIN' | 'VIEWER') => void;
  onApproveApplication: (applicationId: string) => void;
  onRejectApplication: (applicationId: string) => void;
  onJoinProject: (code: string) => void;
}

/** Formats the transient STOMP connection state for a compact status badge. */
function getRealtimeLabel(status: RealtimeStatus): string {
  if (status === 'CONNECTED') return 'Live';
  if (status === 'CONNECTING') return 'Connecting';
  if (status === 'RECONNECTING') return 'Reconnecting';
  return 'Offline';
}

/** Formats the backend UTC lock timestamp in the browser's local time. */
export function formatLockStartedAt(value: string): string {
  if (!value) return '';
  const hasTimeZone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value);
  const date = new Date(hasTimeZone ? value : `${value}Z`);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** Renders project access management, share-code joining, and active-map lock controls. */
export function CollaborationControls({
  enabled,
  open,
  role,
  members,
  applications,
  mapLock,
  realtimeStatus,
  readOnly,
  ownsLock,
  busy,
  error,
  onRefresh,
  onClose,
  onAcquireLock,
  onReleaseLock,
  onForceReleaseLock,
  onUpdateMember,
  onRemoveMember,
  onAddMember,
  onApproveApplication,
  onRejectApplication,
  onJoinProject,
}: CollaborationControlsProps) {
  const [joinCode, setJoinCode] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<'ADMIN' | 'VIEWER'>('VIEWER');
  const [forceReason, setForceReason] = useState('');
  const isOwner = role === 'OWNER';
  const canAcquire = role !== 'VIEWER' && !mapLock;
  const holderName = mapLock?.holder.name || mapLock?.holder.email;
  const lockStartedAt = formatLockStartedAt(mapLock?.acquiredAt ?? '');
  const lockStartedSuffix = lockStartedAt ? ` (from : ${lockStartedAt})` : '';

  return (
    <>
      <div className="flex h-6 shrink-0 items-center border-b border-slate-200 bg-slate-50 px-3 text-xs" data-testid="collaboration-status">
        <div className="flex min-w-0 items-center gap-2">
          {enabled && <span className="inline-flex h-5 items-center gap-1 rounded bg-slate-200 px-2 font-bold text-slate-700"><Shield size={12} /> {role}</span>}
          {enabled && (ownsLock ? (
            <button type="button" onClick={onReleaseLock} disabled={busy} className="inline-flex h-5 items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 font-semibold text-emerald-700 disabled:opacity-50">
              <span data-testid="owned-lock-button-icon" className="relative inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center text-emerald-600" aria-hidden="true">
                <LockKeyhole size={12} />
                <KeyRound data-testid="owned-lock-button-key" size={7} strokeWidth={2.6} className="absolute -bottom-0.5 -right-0.5 rounded-full bg-emerald-50" />
              </span>
              Unlock
            </button>
          ) : canAcquire ? (
            <button type="button" onClick={onAcquireLock} disabled={busy || realtimeStatus !== 'CONNECTED'} className="inline-flex h-5 items-center gap-1 rounded bg-blue-600 px-2 font-semibold text-white disabled:bg-slate-300"><Lock size={12} /> Lock & Edit</button>
          ) : null)}
          {enabled && <span className={`inline-flex items-center gap-1 ${realtimeStatus === 'CONNECTED' ? 'text-emerald-700' : 'text-amber-700'}`}>
            {realtimeStatus === 'CONNECTED' ? <Wifi size={13} /> : <WifiOff size={13} />}
            {getRealtimeLabel(realtimeStatus)}
          </span>}
          <span className="truncate text-slate-600">
            {!enabled ? 'Join a shared project with an invitation code' : ownsLock ? `You hold the active map lock${lockStartedSuffix}` : mapLock ? `Locked by ${holderName}${lockStartedSuffix}` : readOnly ? 'Read-only until locked' : 'Unlocked'}
          </span>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-[10020] flex items-center justify-center bg-black/50 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="collaboration-title" className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <div>
                <h2 id="collaboration-title" className="text-lg font-bold text-slate-900">Project Collaboration</h2>
                <p className="text-xs text-slate-500">Manage participants, participation requests, and the active Process Map lock.</p>
              </div>
              <button type="button" onClick={onClose} aria-label="Close participant management" className="rounded p-1 text-slate-500 hover:bg-slate-100"><X size={20} /></button>
            </div>

            <div className="space-y-5 overflow-y-auto p-5">
              {error && <div role="alert" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

              <section aria-labelledby="join-project-title" className="rounded-lg border p-4">
                <h3 id="join-project-title" className="mb-1 flex items-center gap-2 font-bold text-slate-800"><KeyRound size={16} /> Join another project</h3>
                <p className="mb-3 text-xs text-slate-500">Enter another project's permanent share code. Access is granted only after its owner approves the request.</p>
                <div className="flex gap-2">
                  <input value={joinCode} onChange={event => setJoinCode(event.target.value)} placeholder="Enter share code" className="min-w-0 flex-1 rounded border px-3 py-2 text-sm" />
                  <button type="button" disabled={busy || !joinCode.trim()} onClick={() => onJoinProject(joinCode.trim())} className="rounded bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:bg-slate-300">Join Project</button>
                </div>
              </section>

              {enabled && <section aria-labelledby="participants-title" className="rounded-lg border p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 id="participants-title" className="flex items-center gap-2 font-bold text-slate-800"><Users size={16} /> Participants</h3>
                  <button type="button" onClick={onRefresh} disabled={busy} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Refresh collaboration data"><RefreshCw size={15} /></button>
                </div>
                {members.length === 0 ? <p className="text-sm text-slate-500">No participant information is available.</p> : (
                  <ul className="divide-y">
                    {members.map(member => (
                      <li key={member.user.id || member.user.email} className="flex items-center gap-3 py-2">
                        <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{member.user.name}</div><div className="truncate text-xs text-slate-500">{member.user.email}</div></div>
                        {isOwner && member.role !== 'OWNER' ? (
                          <>
                            <select value={member.role} onChange={event => onUpdateMember(member.user.id || member.user.email, event.target.value as 'ADMIN' | 'VIEWER')} className="rounded border px-2 py-1 text-xs">
                              <option value="ADMIN">ADMIN</option><option value="VIEWER">VIEWER</option>
                            </select>
                            <button type="button" onClick={() => onRemoveMember(member.user.id || member.user.email)} className="rounded p-1 text-red-600 hover:bg-red-50" aria-label={`Remove ${member.user.name}`}><UserMinus size={15} /></button>
                          </>
                        ) : <span className="rounded bg-slate-100 px-2 py-1 text-xs font-bold">{member.role}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>}

              {enabled && isOwner && (
                <section aria-labelledby="pending-applications-title" className="rounded-lg border p-4">
                  <h3 id="pending-applications-title" className="mb-3 flex items-center gap-2 font-bold text-slate-800"><Users size={16} /> Pending applications</h3>
                  {applications.length === 0 ? <p className="text-sm text-slate-500">No pending membership applications.</p> : (
                    <ul className="divide-y">
                      {applications.map(application => (
                        <li key={application.id} className="flex items-center gap-3 py-2">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold">{application.applicant.name || application.applicant.email}</div>
                            <div className="truncate text-xs text-slate-500">{application.applicant.email}</div>
                          </div>
                          <span className="rounded bg-amber-50 px-2 py-1 text-xs font-bold text-amber-800">{application.requestedRole}</span>
                          <button type="button" onClick={() => onApproveApplication(application.id)} disabled={busy} className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-xs font-bold text-white disabled:bg-slate-300" aria-label={`Approve ${application.applicant.email}`}><Check size={13} /> Approve</button>
                          <button type="button" onClick={() => onRejectApplication(application.id)} disabled={busy} className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-xs font-bold text-red-700 disabled:opacity-50" aria-label={`Reject ${application.applicant.email}`}><XCircle size={13} /> Reject</button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {enabled && isOwner && (
                <section aria-labelledby="add-participant-title" className="rounded-lg border p-4">
                  <h3 id="add-participant-title" className="mb-3 flex items-center gap-2 font-bold text-slate-800"><UserPlus size={16} /> Add participant</h3>
                  <div className="grid gap-2 sm:grid-cols-[1fr_110px_auto]">
                    <input type="email" maxLength={30} value={memberEmail} onChange={event => setMemberEmail(event.target.value)} placeholder="Registered user email" className="min-w-0 rounded border px-3 py-2 text-sm" aria-label="Participant email" />
                    <select value={memberRole} onChange={event => setMemberRole(event.target.value as 'ADMIN' | 'VIEWER')} className="rounded border px-2 py-2 text-sm" aria-label="Participant role"><option value="ADMIN">ADMIN</option><option value="VIEWER">VIEWER</option></select>
                    <button type="button" disabled={busy || !memberEmail.trim()} onClick={() => onAddMember(memberEmail.trim().toLowerCase(), memberRole)} className="rounded bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:bg-slate-300">Add</button>
                  </div>
                </section>
              )}

              {enabled && isOwner && mapLock && !ownsLock && (
                <section aria-labelledby="force-unlock-title" className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                  <h3 id="force-unlock-title" className="font-bold text-amber-900">Force unlock active map</h3>
                  <p className="my-2 text-xs text-amber-800">The reason is required and will be recorded for auditing.</p>
                  <div className="flex gap-2"><input value={forceReason} onChange={event => setForceReason(event.target.value)} className="min-w-0 flex-1 rounded border px-3 py-2 text-sm" placeholder="Reason for force unlock" /><button type="button" disabled={busy || !forceReason.trim()} onClick={() => onForceReleaseLock(forceReason.trim())} className="rounded bg-amber-700 px-3 py-2 text-sm font-bold text-white disabled:bg-slate-300">Force unlock</button></div>
                </section>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
