package com.processmap.project.domain;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** Groups database records returned by project MyBatis statements. */
public final class ProjectRecords {
    /** Prevents construction of the persistence namespace. */
    private ProjectRecords() {
        // 1. Keep this type as a namespace only.
    }

    /** Represents project metadata joined to the current member role. */
    public record ProjectRecord(String projectId, String projectName, LocalDate startDate, LocalDate endDate,
                                String customerName, long projectRevisionNo, long projectMetadataVersionNo,
                                String memberRoleCode, String projectShareCode, long participantCount,
                                String ownerName, String ownerEmail) {
    }

    /** Represents a project participant and public account identity. */
    public record MemberRecord(long projectMemberId, String projectId, long userId, String email,
                               String userName, String memberRoleCode, String memberStatusCode) {
    }

    /** Represents one membership application with its public applicant identity. */
    public record MembershipApplicationRecord(long projectMemberId, String projectId, long userId, String email,
                                               String userName, String memberRoleCode,
                                               String memberStatusCode, Long requestedShareCodeId,
                                               LocalDateTime requestedAt) {
    }

    /** Represents the minimal active account identity used by participant administration. */
    public record UserIdentityRecord(long userId, String email, String userName) {
    }

    /** Represents a persisted invitation code without its plaintext value. */
    public record ShareCodeRecord(long projectShareCodeId, String projectId, String codeHash,
                                  int codeVersionNo, String grantRoleCode, String activeYn,
                                  LocalDateTime expiresAt, Integer maxUseCount, int useCount) {
    }
}
