package com.processmap.project.controller;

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
import com.processmap.project.service.ProjectService;
import com.processmap.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Exposes authorized project, participant, and invitation endpoints. */
@RestController
@RequestMapping("/api")
public class ProjectController {
    private final ProjectService service;

    /** Creates the project controller. */
    public ProjectController(ProjectService service) {
        // 1. Retain only the project use-case interface.
        this.service = service;
    }

    /** Returns visible projects in the frontend's direct array contract. */
    @GetMapping("/projects")
    public List<ProjectResponse> list(@AuthenticationPrincipal AuthenticatedUser user) {
        // 1. Delegate visibility filtering to the service.
        return service.list(user);
    }

    /** Returns one authorized project. */
    @GetMapping("/projects/{projectId}")
    public ProjectResponse get(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId) {
        // 1. Delegate project authorization and lookup.
        return service.get(user, projectId);
    }

    /** Creates a project owned by the authenticated user. */
    @PostMapping("/projects")
    public ResponseEntity<ProjectResponse> create(@AuthenticationPrincipal AuthenticatedUser user,
                                                  @Valid @RequestBody ProjectRequest request) {
        // 1. Create project metadata and its owner membership atomically.
        return ResponseEntity.status(201).body(service.create(user, request));
    }

    /** Replaces project metadata with optimistic revision matching. */
    @PutMapping("/projects/{projectId}")
    public ProjectResponse update(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId,
                                  @RequestHeader("If-Match") long version,
                                  @Valid @RequestBody ProjectRequest request) {
        // 1. Delegate authorized revision-controlled replacement.
        return service.update(user, projectId, version, request);
    }

    /** Soft-deletes an owned project. */
    @DeleteMapping("/projects/{projectId}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId) {
        // 1. Archive the project through the owner-only use case.
        service.delete(user, projectId);
        // 2. Return an empty successful response.
        return ResponseEntity.noContent().build();
    }

    /** Returns project participants. */
    @GetMapping("/projects/{projectId}/members")
    public List<MemberResponse> members(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId) {
        // 1. Delegate participant visibility and conversion.
        return service.members(user, projectId);
    }

    /** Returns pending membership applications to the project owner. */
    @GetMapping("/projects/{projectId}/membership-applications")
    public List<MembershipApplicationResponse> membershipApplications(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId) {
        // 1. Delegate owner authorization and pending-state filtering.
        return service.membershipApplications(user, projectId);
    }

    /** Approves one pending project membership application. */
    @PostMapping("/projects/{projectId}/membership-applications/{applicationId}/approve")
    public MemberResponse approveApplication(@AuthenticationPrincipal AuthenticatedUser user,
                                              @PathVariable String projectId, @PathVariable long applicationId) {
        // 1. Delegate the atomic invitation consumption and participant activation.
        return service.approveApplication(user, projectId, applicationId);
    }

    /** Rejects one pending project membership application. */
    @PostMapping("/projects/{projectId}/membership-applications/{applicationId}/reject")
    public MembershipApplicationResponse rejectApplication(@AuthenticationPrincipal AuthenticatedUser user,
                                                            @PathVariable String projectId,
                                                            @PathVariable long applicationId) {
        // 1. Delegate the owner-authorized rejection transition.
        return service.rejectApplication(user, projectId, applicationId);
    }

    /** Directly adds an existing account as an approved participant. */
    @PostMapping("/projects/{projectId}/members")
    public ResponseEntity<MemberResponse> addMember(@AuthenticationPrincipal AuthenticatedUser user,
                                                    @PathVariable String projectId,
                                                    @Valid @RequestBody AddMemberRequest request) {
        // 1. Delegate account resolution, authorization, and approved membership persistence.
        return ResponseEntity.status(201).body(service.addMember(user, projectId, request));
    }

    /** Changes an ADMIN or VIEWER participant role. */
    @PatchMapping("/projects/{projectId}/members/{memberUserId}")
    public MemberResponse changeRole(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId,
                                     @PathVariable long memberUserId,
                                     @Valid @RequestBody ChangeMemberRoleRequest request) {
        // 1. Delegate owner-authorized role mutation.
        return service.changeRole(user, projectId, memberUserId, request);
    }

    /** Removes a participant or lets the current participant leave. */
    @DeleteMapping("/projects/{projectId}/members/{memberUserId}")
    public ResponseEntity<Void> removeMember(@AuthenticationPrincipal AuthenticatedUser user,
                                             @PathVariable String projectId, @PathVariable long memberUserId) {
        // 1. Delegate role-aware member removal.
        service.removeMember(user, projectId, memberUserId);
        // 2. Return an empty successful response.
        return ResponseEntity.noContent().build();
    }

    /** Creates a role-specific share code. */
    @PostMapping("/projects/{projectId}/share-codes")
    public ResponseEntity<ShareCodeResponse> createShareCode(@AuthenticationPrincipal AuthenticatedUser user,
                                                             @PathVariable String projectId,
                                                             @Valid @RequestBody CreateShareCodeRequest request) {
        // 1. Create an owner-authorized invitation and return plaintext once.
        return ResponseEntity.status(201).body(service.createShareCode(user, projectId, request));
    }

    /** Returns active share-code metadata without plaintext values. */
    @GetMapping("/projects/{projectId}/share-codes")
    public List<ShareCodeResponse> shareCodes(@AuthenticationPrincipal AuthenticatedUser user,
                                              @PathVariable String projectId) {
        // 1. Delegate owner-authorized invitation lookup.
        return service.shareCodes(user, projectId);
    }

    /** Revokes one share code within the path project. */
    @DeleteMapping("/projects/{projectId}/share-codes/{shareCodeId}")
    public ResponseEntity<Void> revokeShareCode(@AuthenticationPrincipal AuthenticatedUser user,
                                                @PathVariable String projectId, @PathVariable long shareCodeId) {
        // 1. Delegate owner-authorized invitation revocation.
        service.revokeShareCode(user, projectId, shareCodeId);
        // 2. Return an empty successful response.
        return ResponseEntity.noContent().build();
    }

    /** Joins the project associated with a valid share code. */
    @PostMapping("/project-memberships/join")
    public JoinProjectResponse join(@AuthenticationPrincipal AuthenticatedUser user,
                                    @Valid @RequestBody JoinProjectRequest request) {
        // 1. Validate the invitation and create a pending application atomically.
        return service.join(user, request);
    }

    /** Returns the caller's last viewed approved project when it is still accessible. */
    @GetMapping("/projects/last-viewed")
    public ResponseEntity<ProjectResponse> lastViewed(@AuthenticationPrincipal AuthenticatedUser user) {
        // 1. Resolve the persisted restore target through current authorization state.
        ProjectResponse project = service.lastViewed(user);
        return project == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(project);
    }

    /** Stores an approved project as the caller's latest view. */
    @PutMapping("/projects/{projectId}/last-viewed")
    public ProjectResponse markLastViewed(@AuthenticationPrincipal AuthenticatedUser user,
                                          @PathVariable String projectId) {
        // 1. Delegate authorization and account preference persistence.
        return service.markLastViewed(user, projectId);
    }
}
