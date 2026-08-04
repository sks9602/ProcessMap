package com.processmap.project;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.processmap.event.ProjectEventService;
import com.processmap.project.domain.ProjectRecords.MemberRecord;
import com.processmap.project.domain.ProjectRecords.MembershipApplicationRecord;
import com.processmap.project.domain.ProjectRecords.ProjectRecord;
import com.processmap.project.domain.NewProjectRecord;
import com.processmap.project.dto.ProjectModels.JoinProjectRequest;
import com.processmap.project.dto.ProjectModels.JoinProjectResponse;
import com.processmap.project.dto.ProjectModels.MemberResponse;
import com.processmap.project.dto.ProjectModels.AddMemberRequest;
import com.processmap.project.dto.ProjectModels.MemberRole;
import com.processmap.project.dto.ProjectModels.ProjectResponse;
import com.processmap.exception.ApiException;
import com.processmap.project.mapper.ProjectMapper;
import com.processmap.project.service.impl.ProjectServiceImpl;
import com.processmap.security.AuthenticatedUser;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/** Verifies pending project membership application and owner decision workflows. */
class ProjectMembershipServiceTest {
    private static final String PROJECT_ID = "P123456789012345678901234567890123456789";
    private final ProjectMapper mapper = mock(ProjectMapper.class);
    private final ProjectEventService eventService = mock(ProjectEventService.class);
    private final ProjectServiceImpl service = new ProjectServiceImpl(mapper, eventService);
    private final AuthenticatedUser applicant = new AuthenticatedUser(20, 200, "applicant@example.com", "Applicant");
    private final AuthenticatedUser owner = new AuthenticatedUser(10, 100, "owner@example.com", "Owner");

    /** Returns active participant totals and the original project owner in list metadata. */
    @Test
    void listsParticipantCountAndOriginalOwner() {
        // 1. Arrange one visible project with its aggregate membership and creation-owner identity.
        when(mapper.selectProjectsByUser(owner.userId())).thenReturn(List.of(
                new ProjectRecord(PROJECT_ID, "Shared Project", LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31),
                        "Customer", 2, 3, "OWNER", "FREY-DVQB-WECS-MNG9", 4,
                        "Original Owner", "original-owner@example.com")));
        // 2. Load the visible project list through the service boundary.
        List<ProjectResponse> projects = service.list(owner);
        // 3. Verify aggregate and original-owner metadata reach the public response unchanged.
        assertThat(projects).singleElement().satisfies(project -> {
            assertThat(project.participantCount()).isEqualTo(4);
            assertThat(project.ownerName()).isEqualTo("Original Owner");
            assertThat(project.ownerEmail()).isEqualTo("original-owner@example.com");
        });
        verify(mapper).selectProjectsByUser(owner.userId());
    }

    /** Creates a VIEWER request from another project's permanent code without granting access. */
    @Test
    void joinCreatesPendingApplicationWithoutConsumingShareCode() {
        // 1. Arrange a target project and a user with no prior membership.
        when(mapper.selectProjectByShareCodeForUpdate("FREY-DVQB-WECS-MNG9")).thenReturn(
                new ProjectRecord(PROJECT_ID, "Shared Project", null, null, "Customer", 0, 0,
                        "VIEWER", "FREY-DVQB-WECS-MNG9", 1, "Owner", "owner@example.com"));
        when(mapper.selectMemberAnyStatus(PROJECT_ID, 20)).thenReturn(null,
                new MemberRecord(30, PROJECT_ID, 20, applicant.email(), applicant.name(), "VIEWER", "PENDING"));
        when(mapper.insertMembershipApplication(PROJECT_ID, 20, "VIEWER", null)).thenReturn(1);
        MembershipApplicationRecord pending = new MembershipApplicationRecord(30, PROJECT_ID, 20, applicant.email(),
                applicant.name(), "VIEWER", "PENDING", null, LocalDateTime.of(2026, 7, 21, 1, 0));
        when(mapper.selectMembershipApplication(PROJECT_ID, 30)).thenReturn(pending);
        // 2. Submit the stable project share code.
        JoinProjectResponse response = service.join(applicant, new JoinProjectRequest("frey-dvqb-wecs-mng9"));
        // 3. Verify a pending VIEWER request is returned without any active membership grant.
        assertThat(response.status()).isEqualTo("PENDING");
        assertThat(response.requestedRole()).isEqualTo(MemberRole.VIEWER);
        assertThat(response.projectName()).isEqualTo("Shared Project");
        verify(mapper).insertMembershipApplication(PROJECT_ID, 20, "VIEWER", null);
        verify(mapper, never()).consumeShareCode(anyLong(), any());
    }

    /** Consumes the share code and activates membership in the owner approval use case. */
    @Test
    void approvalConsumesShareCodeAndActivatesApplication() {
        // 1. Arrange owner authorization and one locked pending application.
        when(mapper.selectMember(PROJECT_ID, 10)).thenReturn(
                new MemberRecord(1, PROJECT_ID, 10, owner.email(), owner.name(), "OWNER", "ACTIVE"));
        when(mapper.selectProjectIdForUpdate(PROJECT_ID)).thenReturn(PROJECT_ID);
        MembershipApplicationRecord pending = new MembershipApplicationRecord(30, PROJECT_ID, 20, applicant.email(),
                applicant.name(), "VIEWER", "PENDING", 8L, LocalDateTime.of(2026, 7, 21, 1, 0));
        when(mapper.selectMembershipApplicationForUpdate(PROJECT_ID, 30)).thenReturn(pending);
        when(mapper.consumeShareCode(eq(8L), any())).thenReturn(1);
        when(mapper.approveMembershipApplication(PROJECT_ID, 30, 10)).thenReturn(1);
        when(mapper.selectMember(PROJECT_ID, 20)).thenReturn(
                new MemberRecord(30, PROJECT_ID, 20, applicant.email(), applicant.name(), "VIEWER", "ACTIVE"));
        // 2. Approve the pending application.
        MemberResponse response = service.approveApplication(owner, PROJECT_ID, 30);
        // 3. Verify the persisted role and both atomic mutations.
        assertThat(response.role().name()).isEqualTo("VIEWER");
        verify(mapper).consumeShareCode(eq(8L), any());
        verify(mapper).approveMembershipApplication(PROJECT_ID, 30, 10);
    }

    /** Rejects non-ASCII direct-add identifiers before querying account data. */
    @Test
    void directAddRejectsUnicodeEmail() {
        // 1. Arrange owner authorization for participant administration.
        when(mapper.selectMember(PROJECT_ID, 10)).thenReturn(
                new MemberRecord(1, PROJECT_ID, 10, owner.email(), owner.name(), "OWNER", "ACTIVE"));
        // 2. Attempt to add a Unicode email that cannot be stored by the account schema.
        assertThatThrownBy(() -> service.addMember(owner, PROJECT_ID,
                new AddMemberRequest("사용자@example.com", MemberRole.VIEWER)))
                .isInstanceOfSatisfying(ApiException.class,
                        exception -> assertThat(exception.code()).isEqualTo("INVALID_EMAIL"));
        // 3. Verify malformed identity text never reaches the account query.
        verify(mapper, never()).selectUserIdentityByEmail(anyString());
    }

    /** Creates exactly one personal project, owner membership, starter map, and restore target. */
    @Test
    void createsPersonalStarterWorkspace() {
        // 1. Arrange successful project and dependent inserts.
        when(mapper.insertProject(any(NewProjectRecord.class))).thenReturn(1);
        when(mapper.insertMember(anyString(), eq(7L), eq("OWNER"), eq(7L))).thenReturn(1);
        when(mapper.insertDefaultProcessMap(anyString(), eq(7L))).thenReturn(1);
        when(mapper.updateLastViewedProject(eq(7L), anyString())).thenReturn(1);
        when(mapper.updateUsrDefaultProject(eq(7L), anyString())).thenReturn(1);
        // 2. Create the new account's starter workspace.
        service.ensureDefaultWorkspace(7, "USR-NEW", "New User", null);
        // 3. Verify the readable random share code and all required persisted starter resources.
        ArgumentCaptor<NewProjectRecord> projectCaptor = ArgumentCaptor.forClass(NewProjectRecord.class);
        verify(mapper).insertProject(projectCaptor.capture());
        assertThat(projectCaptor.getValue().getProjectShareCode())
                .matches("^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$");
        verify(mapper).insertMember(anyString(), eq(7L), eq("OWNER"), eq(7L));
        verify(mapper).insertDefaultProcessMap(anyString(), eq(7L));
        verify(mapper).updateLastViewedProject(eq(7L), anyString());
        verify(mapper).updateUsrDefaultProject(eq(7L), anyString());
    }

    /** Reactivates a legacy default-project membership whose ProcessMap status is null. */
    @Test
    void reactivatesNullStatusDefaultMembership() {
        // 1. Arrange an active default project with one legacy membership lacking ProcessMap status.
        when(mapper.selectProjectIdForUpdate(PROJECT_ID)).thenReturn(PROJECT_ID);
        when(mapper.selectMemberAnyStatus(PROJECT_ID, 7L)).thenReturn(
                new MemberRecord(70, PROJECT_ID, 7L, "user@example.com", "User", null, null));
        when(mapper.selectDefaultProjectRole(PROJECT_ID, "USR-LEGACY")).thenReturn("ADMIN");
        when(mapper.reactivateMember(PROJECT_ID, 7L, "ADMIN", 7L)).thenReturn(1);
        when(mapper.updateLastViewedProject(7L, PROJECT_ID)).thenReturn(1);
        when(mapper.updateUsrDefaultProject(7L, PROJECT_ID)).thenReturn(1);
        // 2. Repair the verified user's legacy default workspace.
        service.ensureDefaultWorkspace(7L, "USR-LEGACY", "User", PROJECT_ID);
        // 3. Verify the existing membership is reactivated and the project receives a starter map if needed.
        verify(mapper).reactivateMember(PROJECT_ID, 7L, "ADMIN", 7L);
        verify(mapper).insertDefaultProcessMapIfMissing(PROJECT_ID, 7L);
    }
}
