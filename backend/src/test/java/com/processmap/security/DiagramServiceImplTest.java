package com.processmap.workspace.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;

import com.processmap.event.ProjectEventService;
import com.processmap.exception.ApiException;
import com.processmap.project.service.ProjectService;
import com.processmap.security.AuthenticatedUser;
import com.processmap.workspace.dto.DiagramModels.CreateDiagramRequest;
import com.processmap.workspace.dto.DiagramModels.DiagramPayload;
import com.processmap.workspace.dto.DiagramModels.LinkPayload;
import com.processmap.workspace.dto.DiagramModels.NodePayload;
import com.processmap.workspace.dto.DiagramModels.Point;
import com.processmap.workspace.dto.DiagramModels.SaveDiagramRequest;
import com.processmap.workspace.domain.DiagramRecords.MapRecord;
import com.processmap.workspace.mapper.DiagramMapper;
import com.processmap.workspace.service.LockService;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Verifies strict server-side validation of untrusted diagram payloads. */
class DiagramServiceImplTest {
    private static final String PROJECT_ID = "P123456789012345678901234567890123456789";
    private DiagramServiceImpl service;
    private final AuthenticatedUser user = new AuthenticatedUser(1, 2, "user@example.com", "User");

    /** Creates an isolated service with mocked persistence collaborators. */
    @BeforeEach
    void setUp() {
        // 1. Construct the service so validation executes before persistence calls.
        service = new DiagramServiceImpl(mock(DiagramMapper.class), mock(ProjectService.class),
                mock(LockService.class), mock(ProjectEventService.class));
    }

    /** Rejects executable URL schemes on nodes. */
    @Test
    void rejectsUnsafeNodeUrl() {
        // 1. Verify an executable URL scheme is rejected before database mutation.
        assertCode(payload(List.of(node("a", "javascript:alert(1)")), List.of()), "INVALID_NODE_URL");
    }

    /** Rejects self-referential links even when the endpoint exists. */
    @Test
    void rejectsSelfLink() {
        // 1. Create a link whose source and target are the same node.
        NodePayload node = node("a", null);
        LinkPayload link = link("a", "a", null);
        // 2. Verify self-links are rejected with a stable code.
        assertCode(payload(List.of(node), List.of(link)), "SELF_LINK_NOT_ALLOWED");
    }

    /** Rejects relative anchors outside the node rectangle. */
    @Test
    void rejectsOutOfRangeAnchor() {
        // 1. Create an otherwise valid link with an out-of-range relative anchor.
        LinkPayload link = link("a", "b", new Point(1.1, 0.5));
        // 2. Verify the invalid anchor is rejected before persistence.
        assertCode(payload(List.of(node("a", null), node("b", null)), List.of(link)), "INVALID_LINK_ANCHOR");
    }

    /** Rejects non-positive expanded help dimensions without database CHECK support. */
    @Test
    void rejectsInvalidExpandedHelpSize() {
        // 1. Create a help node with a non-positive expanded width.
        NodePayload node = new NodePayload("help", "HELP", null, 10, 10, 40, 40, "Help", null,
                null, null, "#000000", "#ffffff", 1D, "#000000", "SOLID", 1D,
                true, 0D, 100D, "RECT", null, null, null, null, null, null, null, null, null, null);
        // 2. Verify the service rejects the CHECK-equivalent violation.
        assertCode(payload(List.of(node), List.of()), "INVALID_HELP_SIZE");
    }

    /** Publishes the saved page name and originating browser session to every project subscriber. */
    @Test
    void publishesSavedPageIdentityAndOriginSession() {
        // 1. Arrange a valid persisted Process Map and successful optimistic update.
        DiagramMapper mapper = mock(DiagramMapper.class);
        ProjectService projectService = mock(ProjectService.class);
        LockService lockService = mock(LockService.class);
        ProjectEventService eventService = mock(ProjectEventService.class);
        DiagramServiceImpl savingService = new DiagramServiceImpl(mapper, projectService, lockService, eventService);
        MapRecord map = new MapRecord(20, PROJECT_ID, "map", "Changed Page", null, null, "N", "Y", "A4",
                40D, 4D, 240D, 28D, "ui-sans-serif, system-ui, sans-serif", 16D, "bold", "normal",
                "#1f2937", "#ffffff", "#d1d5db", 1D, "SOLID", 6D, 0, 4, null, null);
        when(mapper.selectMapByKey(PROJECT_ID, "map")).thenReturn(map);
        when(mapper.updateMap(eq(PROJECT_ID), eq(20L), eq(1L), eq(4L), org.mockito.ArgumentMatchers.any())).thenReturn(1);

        // 2. Save the page from one concrete browser client instance.
        savingService.save(user, PROJECT_ID, "map", 4, "token",
                new SaveDiagramRequest("client-session-2", payload(List.of(), List.of())));

        // 3. Verify the project-room event identifies both the changed page and the origin session.
        verify(eventService).record(eq(PROJECT_ID), eq("PROCESS_MAP_UPDATED"), eq("map"), eq(user), argThat(payload ->
                "Map".equals(payload.get("mapName"))
                        && "client-session-2".equals(payload.get("clientInstanceId"))
                        && Long.valueOf(5).equals(payload.get("version"))));
    }

    /** Invokes creation and asserts one stable diagram validation code. */
    private void assertCode(DiagramPayload payload, String code) {
        // 1. Capture the service-layer validation exception.
        assertThatThrownBy(() -> service.create(user, PROJECT_ID, new CreateDiagramRequest(payload, 0)))
                .isInstanceOfSatisfying(ApiException.class, exception -> assertThat(exception.code()).isEqualTo(code));
    }

    /** Creates a minimal diagram payload around supplied graph values. */
    private DiagramPayload payload(List<NodePayload> nodes, List<LinkPayload> links) {
        // 1. Supply valid empty lane collections and paper metadata.
        return new DiagramPayload("map", "Map", null, nodes, links, List.of(), List.of(),
                null, false, true, "A4", null, null, null);
    }

    /** Creates a minimal valid unit-process node with an optional URL. */
    private NodePayload node(String id, String url) {
        // 1. Supply finite geometry and allowlisted type/style values.
        return new NodePayload(id, "UNIT_PROCESS", null, 10, 10, 120, 50, "Node", null,
                null, url, "#000000", "#ffffff", 1D, "#000000", "SOLID", 1D,
                false, null, null, "RECT", null, null, null, null, null, null, null, null, null, null);
    }

    /** Creates a minimal valid straight link with an optional source anchor. */
    private LinkPayload link(String sourceId, String targetId, Point sourceAnchor) {
        // 1. Supply allowlisted line and marker values.
        return new LinkPayload("l", sourceId, targetId, null, "STRAIGHT", "SOLID", 1D,
                "#000000", "NONE", "ARROW", null, null, sourceAnchor, null, List.of(), null);
    }
}
