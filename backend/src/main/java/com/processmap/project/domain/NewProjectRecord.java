package com.processmap.project.domain;

import java.time.LocalDate;

/** Carries project creation values with an application-generated public identifier. */
public class NewProjectRecord {
    private final String projectId;
    private final long ownerUserId;
    private final String ownerUsrUid;
    private final String projectName;
    private final LocalDate startDate;
    private final LocalDate endDate;
    private final String customerName;
    private final String projectShareCode;

    /** Creates a project insertion record. */
    public NewProjectRecord(String projectId, long ownerUserId, String ownerUsrUid, String projectName,
                            LocalDate startDate, LocalDate endDate, String customerName, String projectShareCode) {
        // 1. Retain validated project creation fields.
        this.projectId = projectId;
        this.ownerUserId = ownerUserId;
        this.ownerUsrUid = ownerUsrUid;
        this.projectName = projectName;
        this.startDate = startDate;
        this.endDate = endDate;
        this.customerName = customerName;
        this.projectShareCode = projectShareCode;
    }

    /** Keeps legacy tests source-compatible while external USR ownership is introduced. */
    public NewProjectRecord(String projectId, long ownerUserId, String projectName, LocalDate startDate,
                            LocalDate endDate, String customerName, String projectShareCode) {
        this(projectId, ownerUserId, Long.toString(ownerUserId), projectName, startDate, endDate,
                customerName, projectShareCode);
    }

    /** @return application-generated project identifier */
    public String getProjectId() { return projectId; }
    /** @return owner user identifier */
    public long getOwnerUserId() { return ownerUserId; }
    /** @return external USR owner identifier */
    public String getOwnerUsrUid() { return ownerUsrUid; }
    /** @return project name */
    public String getProjectName() { return projectName; }
    /** @return project start date */
    public LocalDate getStartDate() { return startDate; }
    /** @return project end date */
    public LocalDate getEndDate() { return endDate; }
    /** @return optional customer name */
    public String getCustomerName() { return customerName; }
    /** @return stable participation-request code */
    public String getProjectShareCode() { return projectShareCode; }
}
