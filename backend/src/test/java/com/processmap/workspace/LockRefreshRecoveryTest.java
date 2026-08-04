package com.processmap.workspace;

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

import com.processmap.exception.ApiException;
import com.processmap.event.ProjectEventService;
import com.processmap.project.dto.ProjectModels.MemberResponse;
import com.processmap.project.dto.ProjectModels.MemberRole;
import com.processmap.project.service.ProjectService;
import com.processmap.security.AuthenticatedUser;
import com.processmap.workspace.domain.LockRecord;
import com.processmap.workspace.dto.LockModels.LockRequest;
import com.processmap.workspace.dto.LockModels.LockResponse;
import com.processmap.workspace.mapper.LockMapper;
import com.processmap.workspace.service.impl.LockServiceImpl;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

/** Verifies browser-refresh recovery of a live lock owned by the same authentication session. */
class LockRefreshRecoveryTest {
    private static final String PROJECT_ID = "P123456789012345678901234567890123456789";
    /** Rotates the proof without releasing the existing same-session lock. */
    @Test
    void recoversSameSessionLockWithRotatedProof() {
        // 1. Arrange one live predecessor held by the authenticated user and session.
        LockMapper mapper = mock(LockMapper.class);
        ProjectService projectService = mock(ProjectService.class);
        ProjectEventService eventService = mock(ProjectEventService.class);
        AuthenticatedUser user = new AuthenticatedUser(10, 100, "owner@example.com", "Owner");
        when(projectService.requireRole(10, PROJECT_ID, "OWNER", "ADMIN"))
                .thenReturn(new MemberResponse(5, 10, user.email(), user.name(), MemberRole.OWNER));
        when(mapper.selectProcessMapIdByKey(PROJECT_ID, "map-1")).thenReturn(77L);
        when(mapper.countProcessMap(PROJECT_ID, 77)).thenReturn(1);
        LocalDateTime acquiredAt = LocalDateTime.now(ZoneOffset.UTC).minusSeconds(10);
        LockRecord previous = new LockRecord(77, PROJECT_ID, 10, 5, 100, user.name(), user.email(), "old-hash",
                "browser-tab-1", acquiredAt, LocalDateTime.now(ZoneOffset.UTC).plusMinutes(1), 2);
        LockRecord recovered = new LockRecord(77, PROJECT_ID, 10, 5, 100, user.name(), user.email(), "new-hash",
                "browser-tab-1", acquiredAt, LocalDateTime.now(ZoneOffset.UTC).plusMinutes(2), 3);
        when(mapper.selectLockForUpdate(PROJECT_ID, 77)).thenReturn(previous);
        when(mapper.recoverOwnedLock(eq(77L), eq(10L), eq(100L), anyString(), eq("browser-tab-1"),
                any(LocalDateTime.class), any(LocalDateTime.class))).thenReturn(1);
        when(mapper.selectLock(PROJECT_ID, 77)).thenReturn(recovered);
        LockServiceImpl service = new LockServiceImpl(mapper, projectService, eventService, 90, 30);
        // 2. Re-acquire from the refreshed browser client.
        LockResponse response = service.acquire(user, PROJECT_ID, "map-1", new LockRequest("browser-tab-1"));
        // 3. Verify the token is rotated in place instead of inserting a competing lock.
        assertThat(response.lockToken()).isNotBlank();
        assertThat(response.clientInstanceId()).isEqualTo("browser-tab-1");
        verify(mapper).recoverOwnedLock(eq(77L), eq(10L), eq(100L), anyString(), eq("browser-tab-1"),
                any(LocalDateTime.class), any(LocalDateTime.class));
        verify(mapper, never()).insertLock(anyLong(), anyLong(), anyLong(), anyLong(),
                anyString(), anyString(), any(LocalDateTime.class), any(LocalDateTime.class));
    }

    /** Rejects another browser tab even when it shares the same authenticated account session. */
    @Test
    void rejectsSameSessionLockRecoveryFromDifferentBrowserInstance() {
        // 1. Arrange a live lease owned by another browser tab in the same authentication session.
        LockMapper mapper = mock(LockMapper.class);
        ProjectService projectService = mock(ProjectService.class);
        ProjectEventService eventService = mock(ProjectEventService.class);
        AuthenticatedUser user = new AuthenticatedUser(10, 100, "owner@example.com", "Owner");
        when(projectService.requireRole(10, PROJECT_ID, "OWNER", "ADMIN"))
                .thenReturn(new MemberResponse(5, 10, user.email(), user.name(), MemberRole.OWNER));
        when(mapper.selectProcessMapIdByKey(PROJECT_ID, "map-1")).thenReturn(77L);
        when(mapper.countProcessMap(PROJECT_ID, 77)).thenReturn(1);
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        when(mapper.selectLockForUpdate(PROJECT_ID, 77)).thenReturn(new LockRecord(77, PROJECT_ID, 10, 5, 100,
                user.name(), user.email(), "old-hash", "browser-tab-1", now.minusSeconds(10),
                now.plusMinutes(1), 2));
        LockServiceImpl service = new LockServiceImpl(mapper, projectService, eventService, 90, 30);
        // 2. Attempt recovery using a distinct tab identity and verify ownership is preserved.
        assertThatThrownBy(() -> service.acquire(user, PROJECT_ID, "map-1", new LockRequest("browser-tab-2")))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("Process Map");
        verify(mapper, never()).recoverOwnedLock(anyLong(), anyLong(), anyLong(), anyString(), anyString(),
                any(LocalDateTime.class), any(LocalDateTime.class));
    }
}
