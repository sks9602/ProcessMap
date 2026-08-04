package com.processmap.project.dto;

import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Groups immutable project, membership, and share-code API contracts. */
public final class ProjectModels {
    /** Prevents construction of the contract namespace. */
    private ProjectModels() {
        // 1. Keep this type as a namespace only.
    }

    /** Defines the supported project membership roles. */
    public enum MemberRole { OWNER, ADMIN, VIEWER }

    /** Carries project metadata creation and replacement fields. */
    public record ProjectRequest(@NotBlank @Size(max = 100) String name,
                                 @NotNull LocalDate startDate, @NotNull LocalDate endDate,
                                 @Size(max = 200) String customer) {
    }

    /** Returns frontend project metadata plus authorization and revision state. */
    public record ProjectResponse(String id, String name, LocalDate startDate, LocalDate endDate,
                                  String customer, long version, MemberRole role, String shareCode,
                                  long participantCount, String ownerName, String ownerEmail) {
    }

    /** Returns a project participant and public account identity. */
    public record MemberResponse(long memberId, long userId, String email, String name, MemberRole role) {
    }

    /** Returns a pending or rejected project membership application. */
    public record MembershipApplicationResponse(long applicationId, long userId, String email, String name,
                                                MemberRole requestedRole, String status,
                                                LocalDateTime requestedAt) {
    }

    /** Returns the application created from a submitted project share code. */
    public record JoinProjectResponse(long applicationId, String projectId, String projectName,
                                      MemberRole requestedRole, String status,
                                      LocalDateTime requestedAt) {
    }

    /** Carries an account email and role for owner-managed direct membership. */
    public record AddMemberRequest(@NotBlank @jakarta.validation.constraints.Email @Size(max = 30) String email,
                                   @NotNull MemberRole role) {
    }

    /** Carries a permitted participant role change. */
    public record ChangeMemberRoleRequest(@NotNull MemberRole role) {
    }

    /** Defines optional invitation limits; null values mean unlimited. */
    public record CreateShareCodeRequest(@NotNull MemberRole role, @Future LocalDateTime expiresAt,
                                         @Min(1) @Max(100000) Integer maxUseCount) {
    }

    /** Returns share-code metadata and the one-time plaintext code on creation. */
    public record ShareCodeResponse(long shareCodeId, String code, MemberRole role,
                                    LocalDateTime expiresAt, Integer maxUseCount, int useCount, boolean active) {
    }

    /** Carries a high-entropy invitation code used to join a project. */
    public record JoinProjectRequest(@NotBlank @Size(max = 200) String code) {
    }

    /** Returns a project list using a stable collection wrapper when needed. */
    public record ProjectListResponse(List<ProjectResponse> projects) {
    }
}
