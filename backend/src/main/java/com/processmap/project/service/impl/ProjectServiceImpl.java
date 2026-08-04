package com.processmap.project.service.impl;

import com.processmap.exception.ApiException;
import com.processmap.event.ProjectEventService;
import com.processmap.project.domain.ProjectRecords.MemberRecord;
import com.processmap.project.domain.ProjectRecords.MembershipApplicationRecord;
import com.processmap.project.domain.NewProjectRecord;
import com.processmap.project.domain.ProjectRecords.ProjectRecord;
import com.processmap.project.domain.ProjectRecords.ShareCodeRecord;
import com.processmap.project.domain.ProjectRecords.UserIdentityRecord;
import com.processmap.project.dto.ProjectModels.AddMemberRequest;
import com.processmap.project.dto.ProjectModels.ChangeMemberRoleRequest;
import com.processmap.project.dto.ProjectModels.CreateShareCodeRequest;
import com.processmap.project.dto.ProjectModels.JoinProjectRequest;
import com.processmap.project.dto.ProjectModels.JoinProjectResponse;
import com.processmap.project.dto.ProjectModels.MembershipApplicationResponse;
import com.processmap.project.dto.ProjectModels.MemberResponse;
import com.processmap.project.dto.ProjectModels.MemberRole;
import com.processmap.project.dto.ProjectModels.ProjectRequest;
import com.processmap.project.dto.ProjectModels.ProjectResponse;
import com.processmap.project.dto.ProjectModels.ShareCodeResponse;
import com.processmap.project.mapper.ProjectMapper;
import com.processmap.project.service.ProjectService;
import com.processmap.security.AuthenticatedUser;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Implements project ownership, role-based membership, and share-code workflows. */
@Service
public class ProjectServiceImpl implements ProjectService {
    private static final Pattern ASCII_EMAIL = Pattern.compile("^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$");
    private static final char[] PROJECT_SHARE_CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".toCharArray();
    private static final SecureRandom PROJECT_SHARE_CODE_RANDOM = new SecureRandom();
    private final ProjectMapper mapper;
    private final ProjectEventService eventService;

    /** Creates the project use-case service. */
    public ProjectServiceImpl(ProjectMapper mapper, ProjectEventService eventService) {
        // 1. Retain the persistence boundary through constructor injection.
        this.mapper = mapper;
        this.eventService = eventService;
    }

    /** {@inheritDoc} */
    @Override
    @Transactional(readOnly = true)
    public List<ProjectResponse> list(AuthenticatedUser user) {
        // 1. Query only active projects visible through active membership.
        List<ProjectRecord> records = mapper.selectProjectsByUser(user.userId());
        // 2. Convert persistence records to frontend metadata.
        return records.stream().map(this::toProject).toList();
    }

    /** {@inheritDoc} */
    @Override
    @Transactional(readOnly = true)
    public ProjectResponse get(AuthenticatedUser user, String projectId) {
        // 1. Query the project together with the caller's active role.
        ProjectRecord record = mapper.selectProjectForUser(projectId, user.userId());
        if (record == null) throw new ApiException(HttpStatus.NOT_FOUND, "PROJECT_NOT_FOUND", "프로젝트를 찾을 수 없습니다.");
        // 2. Return the authorized project metadata without mutating account preferences in GET.
        return toProject(record);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public ProjectResponse create(AuthenticatedUser user, ProjectRequest request) {
        // 1. Validate the project period beyond field-level constraints.
        validateDates(request);
        // 2. Insert project metadata and receive its generated identifier immediately.
        String ownerUsrUid = mapper.selectUsrUidByUserId(user.userId());
        if (ownerUsrUid == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "USR 연결 사용자를 찾을 수 없습니다.");
        }
        NewProjectRecord project = new NewProjectRecord(generateProjectId(), user.userId(), ownerUsrUid,
                request.name().trim(), request.startDate(), request.endDate(), request.customer(),
                generateProjectShareCode());
        // 3. Insert exactly one project row using the application-generated public identifier.
        if (mapper.insertProject(project) != 1) {
            throw new IllegalStateException("Project creation did not persist exactly one row");
        }
        String projectId = project.getProjectId();
        // 4. Insert the single active OWNER membership required by the schema.
        mapper.insertMember(projectId, user.userId(), MemberRole.OWNER.name(), user.userId());
        // 5. Persist and queue project creation after owner membership exists.
        eventService.record(projectId, "PROJECT_CREATED", null, user, Map.of("projectName", request.name().trim()));
        // 6. Return the fully authorized persisted project; the frontend creates its first map separately.
        return get(user, projectId);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public ProjectResponse update(AuthenticatedUser user, String projectId, long version, ProjectRequest request) {
        // 1. Require edit permission and validate the replacement period.
        if (version < 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PROJECT_VERSION", "Project version must not be negative.");
        }
        requireRole(user.userId(), projectId, "OWNER", "ADMIN");
        validateDates(request);
        // 2. Apply optimistic project revision matching.
        int affected = mapper.updateProject(projectId, user.userId(), request.name().trim(), request.startDate(),
                request.endDate(), request.customer(), version);
        if (affected != 1) throw new ApiException(HttpStatus.CONFLICT, "PROJECT_VERSION_CONFLICT", "프로젝트가 다른 사용자에 의해 변경되었습니다.");
        // 3. Persist and queue project metadata update.
        eventService.record(projectId, "PROJECT_UPDATED", null, user, Map.of("metadataVersion", version + 1));
        // 4. Return the incremented metadata version.
        return get(user, projectId);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public void delete(AuthenticatedUser user, String projectId) {
        // 1. Restrict project deletion to its active owner.
        requireRole(user.userId(), projectId, "OWNER");
        // 2. Soft-delete project metadata and verify existence.
        if (mapper.archiveProject(projectId, user.userId()) != 1) {
            throw new ApiException(HttpStatus.NOT_FOUND, "PROJECT_NOT_FOUND", "프로젝트를 찾을 수 없습니다.");
        }
        // 3. Persist and queue project deletion for connected members.
        eventService.record(projectId, "PROJECT_DELETED", null, user, Map.of());
    }

    /** {@inheritDoc} */
    @Override
    @Transactional(readOnly = true)
    public List<MemberResponse> members(AuthenticatedUser user, String projectId) {
        // 1. Require any active membership before exposing the participant list.
        requireRole(user.userId(), projectId, "OWNER", "ADMIN", "VIEWER");
        // 2. Query and convert active participants.
        List<MemberRecord> records = mapper.selectMembers(projectId);
        return records.stream().map(this::toMember).toList();
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public MemberResponse changeRole(AuthenticatedUser user, String projectId, long memberUserId,
                                     ChangeMemberRoleRequest request) {
        // 1. Restrict participant administration to the owner.
        requireRole(user.userId(), projectId, "OWNER");
        // 2. Preserve the single immutable owner unless a future transfer use case is added.
        MemberRecord target = mapper.selectMember(projectId, memberUserId);
        if (target == null) throw new ApiException(HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND", "참여자를 찾을 수 없습니다.");
        if ("OWNER".equals(target.memberRoleCode()) || request.role() == MemberRole.OWNER) {
            throw new ApiException(HttpStatus.CONFLICT, "OWNER_TRANSFER_REQUIRED", "OWNER 권한은 별도 양도 절차가 필요합니다.");
        }
        // 3. Update the permitted ADMIN or VIEWER role.
        mapper.updateMemberRole(projectId, memberUserId, request.role().name(), user.userId());
        // 4. Persist and queue the participant role change.
        eventService.record(projectId, "PARTICIPANT_ROLE_CHANGED", null, user,
                Map.of("userId", memberUserId, "role", request.role().name()));
        // 5. Return the refreshed participant.
        return toMember(mapper.selectMember(projectId, memberUserId));
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public void removeMember(AuthenticatedUser user, String projectId, long memberUserId) {
        // 1. Allow the owner to remove participants and a participant to leave.
        MemberResponse actor = requireRole(user.userId(), projectId, "OWNER", "ADMIN", "VIEWER");
        // 2. Query the target active participant before removal policy checks.
        MemberRecord target = mapper.selectMember(projectId, memberUserId);
        if (target == null) throw new ApiException(HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND", "참여자를 찾을 수 없습니다.");
        if (actor.role() != MemberRole.OWNER && user.userId() != memberUserId) {
            throw new ApiException(HttpStatus.FORBIDDEN, "PROJECT_FORBIDDEN", "참여자를 제거할 권한이 없습니다.");
        }
        if ("OWNER".equals(target.memberRoleCode())) {
            throw new ApiException(HttpStatus.CONFLICT, "OWNER_CANNOT_LEAVE", "OWNER는 프로젝트를 양도하거나 삭제해야 합니다.");
        }
        // 2. Mark the participant as left while preserving audit history.
        mapper.leaveMember(projectId, memberUserId, user.userId());
        // 3. Persist and queue participant removal after status mutation.
        eventService.record(projectId, "PARTICIPANT_REMOVED", null, user, Map.of("userId", memberUserId));
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public ShareCodeResponse createShareCode(AuthenticatedUser user, String projectId, CreateShareCodeRequest request) {
        // 1. Restrict code issuance to the owner and reject owner invitations.
        requireRole(user.userId(), projectId, "OWNER");
        if (request.role() == MemberRole.OWNER) throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_SHARE_ROLE", "OWNER 공유코드는 생성할 수 없습니다.");
        // 2. Lock the project row so concurrent share-code versions cannot collide.
        if (mapper.selectProjectIdForUpdate(projectId) == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "PROJECT_NOT_FOUND", "프로젝트를 찾을 수 없습니다.");
        }
        // 3. Generate a high-entropy one-time plaintext code and next project version.
        String code = UUID.randomUUID() + "." + UUID.randomUUID();
        // 4. Query the next share-code version while the project row remains locked.
        int codeVersion = mapper.selectNextShareCodeVersion(projectId);
        if (codeVersion <= 0) {
            throw new IllegalStateException("Share-code version must be positive");
        }
        // 4. Persist only the invitation digest and optional limits.
        mapper.insertShareCode(projectId, user.userId(), hash(code), codeVersion, request.role().name(),
                request.expiresAt(), request.maxUseCount());
        // 5. Resolve the inserted metadata and return plaintext only once.
        ShareCodeRecord saved = mapper.selectShareCodeByHash(hash(code));
        // 6. Persist metadata-only event without exposing the plaintext invitation.
        eventService.record(projectId, "SHARE_CODE_CREATED", null, user,
                Map.of("shareCodeId", saved.projectShareCodeId(), "role", saved.grantRoleCode()));
        return toShareCode(saved, code);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional(readOnly = true)
    public List<ShareCodeResponse> shareCodes(AuthenticatedUser user, String projectId) {
        // 1. Restrict invitation metadata to the owner.
        requireRole(user.userId(), projectId, "OWNER");
        // 2. Return active metadata without plaintext codes.
        return mapper.selectShareCodes(projectId).stream().map(record -> toShareCode(record, null)).toList();
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public void revokeShareCode(AuthenticatedUser user, String projectId, long shareCodeId) {
        // 1. Restrict code revocation to the owner.
        requireRole(user.userId(), projectId, "OWNER");
        // 2. Revoke only a code belonging to the path project.
        if (mapper.revokeShareCode(projectId, shareCodeId, LocalDateTime.now(ZoneOffset.UTC)) != 1) {
            throw new ApiException(HttpStatus.NOT_FOUND, "SHARE_CODE_NOT_FOUND", "공유코드를 찾을 수 없습니다.");
        }
        // 3. Persist and queue the share-code revocation.
        eventService.record(projectId, "SHARE_CODE_REVOKED", null, user, Map.of("shareCodeId", shareCodeId));
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public JoinProjectResponse join(AuthenticatedUser user, JoinProjectRequest request) {
        // 1. Normalize and lock the target project by its immutable participation-request code.
        String shareCode = request.code().trim().toUpperCase(java.util.Locale.ROOT);
        // Query the active target project while serializing membership applications.
        ProjectRecord targetProject = mapper.selectProjectByShareCodeForUpdate(shareCode);
        if (targetProject == null) {
            throw new ApiException(HttpStatus.GONE, "SHARE_CODE_INVALID", "The project share code is invalid.");
        }
        String projectId = targetProject.projectId();
        // 2. Query all membership states so repeat applications remain deterministic.
        MemberRecord existing = mapper.selectMemberAnyStatus(projectId, user.userId());
        if (existing != null && "ACTIVE".equals(existing.memberStatusCode())) {
            throw new ApiException(HttpStatus.CONFLICT, "ALREADY_PROJECT_MEMBER", "You already participate in this project.");
        }
        if (existing != null && "PENDING".equals(existing.memberStatusCode())) {
            // Query and return the existing pending request without duplicating it.
            MembershipApplicationRecord pending = mapper.selectMembershipApplication(projectId,
                    existing.projectMemberId());
            return toJoinResponse(pending, targetProject.projectName());
        }
        // 3. Insert or reactivate a VIEWER request without granting project access.
        int affected;
        if (existing == null) {
            // Insert the first application without a consumable legacy invitation identifier.
            affected = mapper.insertMembershipApplication(projectId, user.userId(), MemberRole.VIEWER.name(), null);
        } else {
            // Move a rejected or left membership back into the approval queue.
            affected = mapper.reapplyMembership(projectId, user.userId(), MemberRole.VIEWER.name(), null);
        }
        if (affected != 1) {
            throw new ApiException(HttpStatus.CONFLICT, "MEMBERSHIP_APPLICATION_CONFLICT",
                    "The participation request changed concurrently.");
        }
        // 4. Broadcast the application without revealing the target project's share code.
        eventService.record(projectId, "MEMBERSHIP_APPLICATION_SUBMITTED", null, user,
                Map.of("applicantUserId", user.userId(), "requestedRole", MemberRole.VIEWER.name()));
        // 5. Query and return the persisted pending request.
        MemberRecord pendingMember = mapper.selectMemberAnyStatus(projectId, user.userId());
        // Query the application projection required by the public response.
        MembershipApplicationRecord pending = mapper.selectMembershipApplication(projectId,
                pendingMember.projectMemberId());
        return toJoinResponse(pending, targetProject.projectName());
    }

    /** {@inheritDoc} */
    @Override
    @Transactional(readOnly = true)
    public List<MembershipApplicationResponse> membershipApplications(AuthenticatedUser user, String projectId) {
        // 1. Restrict application review to the project owner.
        requireRole(user.userId(), projectId, "OWNER");
        // 2. Query pending applications in stable request order.
        List<MembershipApplicationRecord> records = mapper.selectMembershipApplications(projectId);
        return records.stream().map(this::toApplication).toList();
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public MemberResponse approveApplication(AuthenticatedUser user, String projectId, long applicationId) {
        // 1. Restrict approval to the project owner and serialize project membership changes.
        requireRole(user.userId(), projectId, "OWNER");
        // 2. Lock the project before invitation-use and membership mutations.
        if (mapper.selectProjectIdForUpdate(projectId) == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "PROJECT_NOT_FOUND", "프로젝트를 찾을 수 없습니다.");
        }
        // 3. Lock and validate the path-scoped pending application.
        MembershipApplicationRecord application = mapper.selectMembershipApplicationForUpdate(projectId, applicationId);
        if (application == null || !"PENDING".equals(application.memberStatusCode())) {
            throw new ApiException(HttpStatus.NOT_FOUND, "MEMBERSHIP_APPLICATION_NOT_FOUND", "승인 대기 신청을 찾을 수 없습니다.");
        }
        // 4. Consume a legacy invitation only for applications created before fixed project codes.
        if (application.requestedShareCodeId() != null
                && mapper.consumeShareCode(application.requestedShareCodeId(), LocalDateTime.now(ZoneOffset.UTC)) != 1) {
            throw new ApiException(HttpStatus.GONE, "SHARE_CODE_INVALID", "공유코드가 만료되었거나 사용할 수 없습니다.");
        }
        // 5. Activate the pending membership and persist decision metadata.
        if (mapper.approveMembershipApplication(projectId, applicationId, user.userId()) != 1) {
            throw new ApiException(HttpStatus.CONFLICT, "MEMBERSHIP_APPLICATION_CONFLICT", "참여 신청 상태가 변경되었습니다.");
        }
        // 6. Persist and queue the approved participant event.
        eventService.record(projectId, "PARTICIPANT_APPROVED", null, user,
                Map.of("memberUserId", application.userId(), "role", application.memberRoleCode()));
        // 7. Query and return the activated participant.
        MemberRecord approved = mapper.selectMember(projectId, application.userId());
        return toMember(approved);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public MembershipApplicationResponse rejectApplication(AuthenticatedUser user, String projectId,
                                                            long applicationId) {
        // 1. Restrict rejection to the project owner.
        requireRole(user.userId(), projectId, "OWNER");
        // 2. Lock and validate the path-scoped pending application.
        MembershipApplicationRecord application = mapper.selectMembershipApplicationForUpdate(projectId, applicationId);
        if (application == null || !"PENDING".equals(application.memberStatusCode())) {
            throw new ApiException(HttpStatus.NOT_FOUND, "MEMBERSHIP_APPLICATION_NOT_FOUND", "승인 대기 신청을 찾을 수 없습니다.");
        }
        // 3. Persist the rejected decision without consuming the invitation.
        if (mapper.rejectMembershipApplication(projectId, applicationId, user.userId()) != 1) {
            throw new ApiException(HttpStatus.CONFLICT, "MEMBERSHIP_APPLICATION_CONFLICT", "참여 신청 상태가 변경되었습니다.");
        }
        // 4. Persist and queue the rejected application event.
        eventService.record(projectId, "PARTICIPANT_REJECTED", null, user,
                Map.of("applicantUserId", application.userId()));
        // 5. Query and return the rejected application state.
        MembershipApplicationRecord rejected = mapper.selectMembershipApplication(projectId, applicationId);
        return toApplication(rejected);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public MemberResponse addMember(AuthenticatedUser user, String projectId, AddMemberRequest request) {
        // 1. Restrict direct participant administration to the owner and disallow owner transfer.
        requireRole(user.userId(), projectId, "OWNER");
        if (request.role() == MemberRole.OWNER) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_MEMBER_ROLE", "OWNER 권한은 직접 추가할 수 없습니다.");
        }
        // 2. Resolve the target account through its normalized email identifier.
        String email = request.email().trim().toLowerCase(java.util.Locale.ROOT);
        if (email.length() > 30 || !ASCII_EMAIL.matcher(email).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_EMAIL", "유효한 ASCII 이메일 주소를 입력해 주세요.");
        }
        // 3. Query the active account matching the validated normalized email.
        UserIdentityRecord target = mapper.selectUserIdentityByEmail(email);
        if (target == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "가입된 사용자를 찾을 수 없습니다.");
        }
        // 4. Protect the immutable project owner membership from role replacement.
        MemberRecord existing = mapper.selectMemberAnyStatus(projectId, target.userId());
        if (existing != null && "OWNER".equals(existing.memberRoleCode())) {
            throw new ApiException(HttpStatus.CONFLICT, "OWNER_TRANSFER_REQUIRED", "OWNER 권한은 별도 양도 절차가 필요합니다.");
        }
        // 5. Insert or reactivate the target as an approved participant.
        if (mapper.upsertDirectMember(projectId, target.userId(), request.role().name(), user.userId()) < 1) {
            throw new ApiException(HttpStatus.CONFLICT, "MEMBERSHIP_UPDATE_CONFLICT", "참여자 상태를 변경하지 못했습니다.");
        }
        // 6. Persist and queue direct participant addition.
        eventService.record(projectId, "PARTICIPANT_ADDED", null, user,
                Map.of("memberUserId", target.userId(), "role", request.role().name()));
        // 7. Query and return the active participant.
        MemberRecord member = mapper.selectMember(projectId, target.userId());
        return toMember(member);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional(readOnly = true)
    public ProjectResponse lastViewed(AuthenticatedUser user) {
        // 1. Query only an active project with approved current membership.
        ProjectRecord record = mapper.selectLastViewedProject(user.userId());
        return record == null ? null : toProject(record);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public ProjectResponse markLastViewed(AuthenticatedUser user, String projectId) {
        // 1. Require approved project membership before updating account preference.
        ProjectRecord record = mapper.selectProjectForUser(projectId, user.userId());
        if (record == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "PROJECT_NOT_FOUND", "프로젝트를 찾을 수 없습니다.");
        }
        // 2. Persist the authorized project as the latest user view.
        if (mapper.updateLastViewedProject(user.userId(), projectId) != 1) {
            throw new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "사용자를 찾을 수 없습니다.");
        }
        if (mapper.updateUsrDefaultProject(user.userId(), projectId) != 1) {
            throw new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "USR 사용자를 찾을 수 없습니다.");
        }
        // 3. Repair projects that predate ProcessMap by adding a starter map only when none exists.
        mapper.insertDefaultProcessMapIfMissing(projectId, user.userId());
        return toProject(record);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public void ensureDefaultWorkspace(long userId, String usrUid, String userName, String defaultProjectId) {
        // 1. Lock and reuse the enterprise default project when it is a valid ProcessMap project.
        // Query and lock the enterprise default project before repairing its membership.
        String lockedDefaultProjectId = defaultProjectId == null
                ? null : mapper.selectProjectIdForUpdate(defaultProjectId);
        if (lockedDefaultProjectId != null) {
            // Query an existing membership including legacy null and inactive status values.
            MemberRecord existing = mapper.selectMemberAnyStatus(defaultProjectId, userId);
            if (existing == null) {
                // Derive OWNER or ADMIN from the enterprise project's creator and active ownership.
                String role = mapper.selectDefaultProjectRole(defaultProjectId, usrUid);
                // Insert the missing active default-project membership for the verified user.
                if (role == null || mapper.insertMember(defaultProjectId, userId, role, userId) != 1) {
                    throw new IllegalStateException("Default project membership was not created");
                }
            } else if (!"ACTIVE".equals(existing.memberStatusCode())) {
                // Derive the effective role before restoring a null or inactive legacy membership.
                String role = mapper.selectDefaultProjectRole(defaultProjectId, usrUid);
                // Reactivate the existing membership without creating a duplicate row.
                if (role == null || mapper.reactivateMember(defaultProjectId, userId, role, userId) != 1) {
                    throw new IllegalStateException("Default project membership was not reactivated");
                }
            }
            // 2. Backfill a Main Process Map and synchronize both restore targets.
            // Insert the starter Process Map only when the legacy project has none.
            mapper.insertDefaultProcessMapIfMissing(defaultProjectId, userId);
            persistDefaultProject(userId, defaultProjectId);
            return;
        }
        // 3. Accounts without a usable default project receive one private starter workspace.
        createPersonalWorkspace(userId, usrUid, userName);
    }

    /** Creates one private starter project and Process Map for an activated account. */
    private void createPersonalWorkspace(long userId, String usrUid, String userName) {
        // 1. Derive stable starter metadata for the newly registered account.
        LocalDate startDate = LocalDate.now(ZoneOffset.UTC);
        String projectName = (userName.trim() + "의 개인 Process Map");
        if (projectName.length() > 100) projectName = projectName.substring(0, 100);
        NewProjectRecord project = new NewProjectRecord(generateProjectId(), userId, usrUid, projectName,
                startDate, startDate.plusYears(1), "Personal", generateProjectShareCode());
        // 2. Insert the private project and obtain its generated identifier.
        if (mapper.insertProject(project) != 1 || project.getProjectId() == null) {
            throw new IllegalStateException("Personal project creation did not persist exactly one row");
        }
        String projectId = project.getProjectId();
        // 3. Create the immutable owner membership.
        if (mapper.insertMember(projectId, userId, MemberRole.OWNER.name(), userId) != 1) {
            throw new IllegalStateException("Personal project owner creation did not persist exactly one row");
        }
        // 4. Insert one editable starter Process Map.
        if (mapper.insertDefaultProcessMap(projectId, userId) != 1) {
            throw new IllegalStateException("Personal starter Process Map did not persist exactly one row");
        }
        // 5. Make the starter project the account's initial restore target.
        persistDefaultProject(userId, projectId);
    }

    /** Persists the same project preference in USR and the internal compatibility table. */
    private void persistDefaultProject(long userId, String projectId) {
        // 1. Both writes must succeed in the surrounding transaction to avoid split restore state.
        if (mapper.updateLastViewedProject(userId, projectId) != 1
                || mapper.updateUsrDefaultProject(userId, projectId) != 1) {
            throw new IllegalStateException("Project restore target was not persisted");
        }
    }

    /** {@inheritDoc} */
    @Override
    @Transactional(readOnly = true)
    public MemberResponse requireRole(long userId, String projectId, String... roles) {
        // 1. Query the active project participant.
        MemberRecord member = mapper.selectMember(projectId, userId);
        // 2. Reject missing membership and roles outside the use-case allowlist.
        if (member == null || Arrays.stream(roles).noneMatch(member.memberRoleCode()::equals)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "PROJECT_FORBIDDEN", "프로젝트 접근 권한이 없습니다.");
        }
        // 3. Return the authorized participant identity.
        return toMember(member);
    }

    /** Validates project period ordering. */
    private void validateDates(ProjectRequest request) {
        // 1. Reject an end date earlier than its start date.
        if (request.endDate().isBefore(request.startDate())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PROJECT_PERIOD", "종료일은 시작일보다 빠를 수 없습니다.");
        }
    }

    /** Validates persisted share-code state before service use without database CHECK support. */
    private boolean validShareCode(ShareCodeRecord code) {
        // 1. Require allowlisted state, role, positive version, and non-negative bounded use counts.
        return code != null && code.codeVersionNo() > 0
                && ("ADMIN".equals(code.grantRoleCode()) || "VIEWER".equals(code.grantRoleCode()))
                && ("Y".equals(code.activeYn()) || "N".equals(code.activeYn()))
                && code.useCount() >= 0 && (code.maxUseCount() == null
                || (code.maxUseCount() > 0 && code.useCount() <= code.maxUseCount()));
    }

    /** Converts a project record to the API contract. */
    private ProjectResponse toProject(ProjectRecord record) {
        // 1. Serialize numeric database identifiers as frontend-safe strings.
        return new ProjectResponse(record.projectId(), record.projectName(), record.startDate(),
                record.endDate(), record.customerName(), record.projectMetadataVersionNo(),
                MemberRole.valueOf(record.memberRoleCode()), record.projectShareCode(),
                record.participantCount(), record.ownerName(), record.ownerEmail());
    }

    /** Generates the immutable public code used only to request participation in another project. */
    private String generateProjectShareCode() {
        // 1. Generate four random alphanumeric groups separated by hyphens for readable participation entry.
        StringBuilder code = new StringBuilder(19);
        for (int group = 0; group < 4; group++) {
            if (group > 0) code.append('-');
            for (int index = 0; index < 4; index++) {
                code.append(PROJECT_SHARE_CODE_ALPHABET[
                        PROJECT_SHARE_CODE_RANDOM.nextInt(PROJECT_SHARE_CODE_ALPHABET.length)]);
            }
        }
        return code.toString();
    }

    /** Generates a 40-character project identifier beginning with P. */
    private String generateProjectId() {
        // 1. Concatenate UUID entropy and retain exactly 39 hexadecimal characters after the P prefix.
        String entropy = (UUID.randomUUID().toString().replace("-", "")
                + UUID.randomUUID().toString().replace("-", "")).toUpperCase(java.util.Locale.ROOT);
        return "P" + entropy.substring(0, 39);
    }

    /** Converts a member record to the API contract. */
    private MemberResponse toMember(MemberRecord record) {
        // 1. Expose public account and role fields only.
        return new MemberResponse(record.projectMemberId(), record.userId(), record.email(), record.userName(),
                MemberRole.valueOf(record.memberRoleCode()));
    }

    /** Converts a membership application persistence record to its public API contract. */
    private MembershipApplicationResponse toApplication(MembershipApplicationRecord record) {
        // 1. Expose applicant identity, requested role, lifecycle state, and submission time.
        return new MembershipApplicationResponse(record.projectMemberId(), record.userId(), record.email(),
                record.userName(), MemberRole.valueOf(record.memberRoleCode()), record.memberStatusCode(),
                record.requestedAt());
    }

    /** Converts a submitted application to the project-independent join response. */
    private JoinProjectResponse toJoinResponse(MembershipApplicationRecord record, String projectName) {
        // 1. Return pending state without granting or implying active project authorization.
        return new JoinProjectResponse(record.projectMemberId(), record.projectId(), projectName,
                MemberRole.valueOf(record.memberRoleCode()), record.memberStatusCode(), record.requestedAt());
    }

    /** Converts invitation metadata and optional creation-only plaintext. */
    private ShareCodeResponse toShareCode(ShareCodeRecord record, String plaintext) {
        // 1. Return limits and status without exposing stored hashes.
        return new ShareCodeResponse(record.projectShareCodeId(), plaintext, MemberRole.valueOf(record.grantRoleCode()),
                record.expiresAt(), record.maxUseCount(), record.useCount(), "Y".equals(record.activeYn()));
    }

    /** Returns a stable non-reversible share-code digest. */
    private String hash(String value) {
        // 1. Hash the high-entropy invitation for equality lookup.
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            // 2. Convert an impossible JDK configuration failure into an application failure.
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }
}
