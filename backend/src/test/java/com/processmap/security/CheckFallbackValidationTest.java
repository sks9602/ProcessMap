package com.processmap.validation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.processmap.auth.mapper.AuthMapper;
import com.processmap.auth.service.RefreshFamilyRevocationService;
import com.processmap.auth.service.impl.AuthServiceImpl;
import com.processmap.event.ProjectEventMapper;
import com.processmap.event.ProjectEventService;
import com.processmap.project.dto.ProjectModels.ProjectRequest;
import com.processmap.project.mapper.ProjectMapper;
import com.processmap.project.service.ProjectService;
import com.processmap.project.service.impl.ProjectServiceImpl;
import com.processmap.security.AuthenticatedUser;
import com.processmap.security.JwtService;
import com.processmap.workspace.mapper.LockMapper;
import com.processmap.workspace.service.impl.LockServiceImpl;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.crypto.password.PasswordEncoder;

/** Verifies service invariants that replace MariaDB 10.1-unsupported CHECK constraints. */
class CheckFallbackValidationTest {

    /** Rejects authentication lifetimes that violate the session expiry ordering. */
    @Test
    void rejectsInvalidAuthenticationLifetimeOrder() {
        // 1. Construct a service with access expiry later than final refresh expiry.
        assertThatThrownBy(() -> new AuthServiceImpl(mock(AuthMapper.class), mock(JwtService.class),
                mock(PasswordEncoder.class), mock(RefreshFamilyRevocationService.class),
                mock(ProjectService.class), 120, 60))
                .isInstanceOf(IllegalArgumentException.class);
    }

    /** Rejects lease policies that cannot produce valid lock timestamps. */
    @Test
    void rejectsInvalidLockTimingPolicy() {
        // 1. Construct a lock service whose renewal point is not before lease expiry.
        assertThatThrownBy(() -> new LockServiceImpl(mock(LockMapper.class), null, null, 30, 30))
                .isInstanceOf(IllegalArgumentException.class);
    }

    /** Rejects project periods and optimistic versions outside persisted bounds. */
    @Test
    void rejectsInvalidProjectPeriodAndVersion() {
        // 1. Create a project service with isolated persistence collaborators.
        ProjectServiceImpl service = new ProjectServiceImpl(mock(ProjectMapper.class), mock(ProjectEventService.class));
        AuthenticatedUser user = new AuthenticatedUser(1, 2, "user@example.com", "User");
        ProjectRequest reversed = new ProjectRequest("Project", LocalDate.of(2026, 2, 1),
                LocalDate.of(2026, 1, 1), null);
        // 2. Verify both date ordering and non-negative metadata version are enforced.
        assertThatThrownBy(() -> service.create(user, reversed))
                .isInstanceOfSatisfying(com.processmap.exception.ApiException.class,
                        exception -> assertThat(exception.code()).isEqualTo("INVALID_PROJECT_PERIOD"));
        assertThatThrownBy(() -> service.update(user, "P10", -1,
                new ProjectRequest("Project", LocalDate.of(2026, 1, 1), LocalDate.of(2026, 2, 1), null)))
                .isInstanceOf(com.processmap.exception.ApiException.class);
    }

    /** Rejects non-positive project event revisions before durable insertion. */
    @Test
    void rejectsNonPositiveEventRevision() {
        // 1. Return an invalid revision from the persistence boundary.
        ProjectEventMapper mapper = mock(ProjectEventMapper.class);
        when(mapper.selectProjectRevision("P10")).thenReturn(0L);
        ProjectEventService service = new ProjectEventService(mapper, new ObjectMapper(),
                mock(ApplicationEventPublisher.class));
        // 2. Verify the event is rejected before JSON and outbox persistence.
        assertThatThrownBy(() -> service.record("P10", "PROJECT_UPDATED", null,
                new AuthenticatedUser(1, 2, "user@example.com", "User"), java.util.Map.of()))
                .isInstanceOf(IllegalStateException.class);
    }
}
