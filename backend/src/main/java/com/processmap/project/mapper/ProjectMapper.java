package com.processmap.project.mapper;

import com.processmap.project.domain.ProjectRecords.MemberRecord;
import com.processmap.project.domain.ProjectRecords.MembershipApplicationRecord;
import com.processmap.project.domain.ProjectRecords.ProjectRecord;
import com.processmap.project.domain.ProjectRecords.ShareCodeRecord;
import com.processmap.project.domain.ProjectRecords.UserIdentityRecord;
import com.processmap.project.domain.NewProjectRecord;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.apache.ibatis.annotations.Param;

/** Defines typed persistence operations for project authorization and invitations. */
public interface ProjectMapper {
    /** @return external USR identifier linked to the internal user */
    String selectUsrUidByUserId(long userId);
    /** @return OWNER for the creating USR when available, otherwise ADMIN */
    String selectDefaultProjectRole(@Param("projectId") String projectId, @Param("usrUid") String usrUid);
    /** @return locked project identifier */ String selectProjectIdForUpdate(String projectId);
    /** @return active project name or null */ String selectProjectName(String projectId);
    /** @return active projects visible to a user */
    List<ProjectRecord> selectProjectsByUser(long userId);
    /** @return project with current member role or null */
    ProjectRecord selectProjectForUser(@Param("projectId") String projectId, @Param("userId") long userId);
    /** @return active project selected by its stable participation-request code */
    ProjectRecord selectProjectByShareCodeForUpdate(String shareCode);
    /** @return inserted row count */
    int insertProject(@Param("project") NewProjectRecord project);
    /** @return updated row count */
    int updateProject(@Param("projectId") String projectId, @Param("userId") long userId,
                      @Param("projectName") String projectName, @Param("startDate") LocalDate startDate,
                      @Param("endDate") LocalDate endDate, @Param("customerName") String customerName,
                      @Param("version") long version);
    /** @return archived row count */
    int archiveProject(@Param("projectId") String projectId, @Param("userId") long userId);
    /** @return project members */
    List<MemberRecord> selectMembers(String projectId);
    /** @return pending membership applications */
    List<MembershipApplicationRecord> selectMembershipApplications(String projectId);
    /** @return one project-scoped membership application or null */
    MembershipApplicationRecord selectMembershipApplication(@Param("projectId") String projectId,
                                                             @Param("applicationId") long applicationId);
    /** @return locked project-scoped membership application or null */
    MembershipApplicationRecord selectMembershipApplicationForUpdate(@Param("projectId") String projectId,
                                                                      @Param("applicationId") long applicationId);
    /** @return active member or null */
    MemberRecord selectMember(@Param("projectId") String projectId, @Param("userId") long userId);
    /** @return member in any status or null */
    MemberRecord selectMemberAnyStatus(@Param("projectId") String projectId, @Param("userId") long userId);
    /** @return inserted row count */
    int insertMember(@Param("projectId") String projectId, @Param("userId") long userId,
                     @Param("roleCode") String roleCode, @Param("actorUserId") long actorUserId);
    /** @return inserted pending application row count */
    int insertMembershipApplication(@Param("projectId") String projectId, @Param("userId") long userId,
                                    @Param("roleCode") String roleCode, @Param("shareCodeId") Long shareCodeId);
    /** @return reapplied pending application row count */
    int reapplyMembership(@Param("projectId") String projectId, @Param("userId") long userId,
                          @Param("roleCode") String roleCode, @Param("shareCodeId") Long shareCodeId);
    /** @return approved application row count */
    int approveMembershipApplication(@Param("projectId") String projectId, @Param("applicationId") long applicationId,
                                     @Param("actorUserId") long actorUserId);
    /** @return rejected application row count */
    int rejectMembershipApplication(@Param("projectId") String projectId, @Param("applicationId") long applicationId,
                                    @Param("actorUserId") long actorUserId);
    /** @return account identity matched by normalized email */
    UserIdentityRecord selectUserIdentityByEmail(String email);
    /** @return activated or reactivated direct member row count */
    int upsertDirectMember(@Param("projectId") String projectId, @Param("userId") long userId,
                           @Param("roleCode") String roleCode, @Param("actorUserId") long actorUserId);
    /** @return reactivated row count */
    int reactivateMember(@Param("projectId") String projectId, @Param("userId") long userId,
                         @Param("roleCode") String roleCode, @Param("actorUserId") long actorUserId);
    /** @return updated row count */
    int updateMemberRole(@Param("projectId") String projectId, @Param("memberUserId") long memberUserId,
                         @Param("roleCode") String roleCode, @Param("actorUserId") long actorUserId);
    /** @return removed row count */
    int leaveMember(@Param("projectId") String projectId, @Param("memberUserId") long memberUserId,
                    @Param("actorUserId") long actorUserId);
    /** @return next invitation version */
    int selectNextShareCodeVersion(String projectId);
    /** @return inserted row count */
    int insertShareCode(@Param("projectId") String projectId, @Param("createdByUserId") long createdByUserId,
                        @Param("codeHash") String codeHash, @Param("codeVersionNo") int codeVersionNo,
                        @Param("roleCode") String roleCode, @Param("expiresAt") LocalDateTime expiresAt,
                        @Param("maxUseCount") Integer maxUseCount);
    /** @return invitation by hash or null */
    ShareCodeRecord selectShareCodeByHash(String codeHash);
    /** @return invitation held for update or null */ ShareCodeRecord selectShareCodeByHashForUpdate(String codeHash);
    /** @return active project invitations */
    List<ShareCodeRecord> selectShareCodes(String projectId);
    /** @return incremented row count */
    int consumeShareCode(@Param("shareCodeId") long shareCodeId, @Param("now") LocalDateTime now);
    /** @return revoked row count */
    int revokeShareCode(@Param("projectId") String projectId, @Param("shareCodeId") long shareCodeId,
                        @Param("now") LocalDateTime now);
    /** @return last viewed active project with current member role or null */
    ProjectRecord selectLastViewedProject(long userId);
    /** @return updated user row count */
    int updateLastViewedProject(@Param("userId") long userId, @Param("projectId") String projectId);
    /** @return updated USR default-project row count */
    int updateUsrDefaultProject(@Param("userId") long userId, @Param("projectId") String projectId);
    /** Inserts the starter Process Map for a personal workspace. */
    int insertDefaultProcessMap(@Param("projectId") String projectId, @Param("userId") long userId);
    /** Inserts a starter Process Map only when the project has no map. */
    int insertDefaultProcessMapIfMissing(@Param("projectId") String projectId, @Param("userId") long userId);
}
