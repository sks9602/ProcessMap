package com.processmap.project.service;

import com.processmap.project.dto.ProjectModels.ChangeMemberRoleRequest;
import com.processmap.project.dto.ProjectModels.AddMemberRequest;
import com.processmap.project.dto.ProjectModels.CreateShareCodeRequest;
import com.processmap.project.dto.ProjectModels.JoinProjectRequest;
import com.processmap.project.dto.ProjectModels.JoinProjectResponse;
import com.processmap.project.dto.ProjectModels.MembershipApplicationResponse;
import com.processmap.project.dto.ProjectModels.MemberResponse;
import com.processmap.project.dto.ProjectModels.ProjectRequest;
import com.processmap.project.dto.ProjectModels.ProjectResponse;
import com.processmap.project.dto.ProjectModels.ShareCodeResponse;
import com.processmap.security.AuthenticatedUser;
import java.util.List;

/** Declares project metadata, membership, and invitation use cases. */
public interface ProjectService {
    /** @return visible projects */ List<ProjectResponse> list(AuthenticatedUser user);
    /** @return authorized project */ ProjectResponse get(AuthenticatedUser user, String projectId);
    /** @return created project */ ProjectResponse create(AuthenticatedUser user, ProjectRequest request);
    /** @return updated project */ ProjectResponse update(AuthenticatedUser user, String projectId, long version, ProjectRequest request);
    /** Archives an owned project. */ void delete(AuthenticatedUser user, String projectId);
    /** @return project participants */ List<MemberResponse> members(AuthenticatedUser user, String projectId);
    /** @return updated participant */ MemberResponse changeRole(AuthenticatedUser user, String projectId, long memberUserId, ChangeMemberRoleRequest request);
    /** Removes a participant. */ void removeMember(AuthenticatedUser user, String projectId, long memberUserId);
    /** @return newly created one-time share code */ ShareCodeResponse createShareCode(AuthenticatedUser user, String projectId, CreateShareCodeRequest request);
    /** @return active share-code metadata */ List<ShareCodeResponse> shareCodes(AuthenticatedUser user, String projectId);
    /** Revokes an invitation. */ void revokeShareCode(AuthenticatedUser user, String projectId, long shareCodeId);
    /** @return pending membership application */ JoinProjectResponse join(AuthenticatedUser user, JoinProjectRequest request);
    /** @return current member after authorization */ MemberResponse requireRole(long userId, String projectId, String... roles);
    /** @return pending membership applications visible to the owner */
    List<MembershipApplicationResponse> membershipApplications(AuthenticatedUser user, String projectId);
    /** @return approved participant */
    MemberResponse approveApplication(AuthenticatedUser user, String projectId, long applicationId);
    /** @return rejected application */
    MembershipApplicationResponse rejectApplication(AuthenticatedUser user, String projectId, long applicationId);
    /** @return directly added participant */
    MemberResponse addMember(AuthenticatedUser user, String projectId, AddMemberRequest request);
    /** @return last project explicitly viewed by the user, or null */
    ProjectResponse lastViewed(AuthenticatedUser user);
    /** @return the project persisted as the user's latest view */
    ProjectResponse markLastViewed(AuthenticatedUser user, String projectId);
    /** Restores the USR default project or creates a private starter workspace, membership, and Main Process Map. */
    void ensureDefaultWorkspace(long userId, String usrUid, String userName, String defaultProjectId);
}
