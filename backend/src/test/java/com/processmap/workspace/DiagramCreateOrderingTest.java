package com.processmap.workspace;

import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.processmap.event.ProjectEventService;
import com.processmap.project.service.ProjectService;
import com.processmap.security.AuthenticatedUser;
import com.processmap.workspace.domain.DiagramRecords.MapRecord;
import com.processmap.workspace.dto.DiagramModels.CreateDiagramRequest;
import com.processmap.workspace.dto.DiagramModels.DiagramPayload;
import com.processmap.workspace.mapper.DiagramMapper;
import com.processmap.workspace.service.LockService;
import com.processmap.workspace.service.impl.DiagramServiceImpl;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

/** Verifies that Process Map insertion preserves project-scoped display-order uniqueness. */
class DiagramCreateOrderingTest {
    private static final String PROJECT_ID = "P123456789012345678901234567890123456789";

    /** Opens the requested display position before inserting a duplicated Process Map. */
    @Test
    void shiftsFollowingMapsBeforeInsert() {
        // 1. Arrange two existing maps and one duplicated diagram inserted between them.
        DiagramMapper mapper = mock(DiagramMapper.class);
        ProjectService projectService = mock(ProjectService.class);
        LockService lockService = mock(LockService.class);
        ProjectEventService eventService = mock(ProjectEventService.class);
        AuthenticatedUser user = new AuthenticatedUser(10, 100, "owner@example.com", "Owner");
        MapRecord first = mapRecord(1, "map-a", 0);
        MapRecord second = mapRecord(2, "map-b", 1);
        MapRecord created = mapRecord(3, "map-copy", 1);
        when(mapper.selectMaps(PROJECT_ID)).thenReturn(List.of(first, second));
        when(mapper.updateMapOrder(PROJECT_ID, "map-a", 0, user.userId())).thenReturn(1);
        when(mapper.updateMapOrder(PROJECT_ID, "map-b", 2, user.userId())).thenReturn(1);
        when(mapper.selectMapIdByKey(PROJECT_ID, "map-copy")).thenReturn(3L);
        when(mapper.selectMapByKey(PROJECT_ID, "map-copy")).thenReturn(created);
        when(mapper.selectRoles(3L)).thenReturn(List.of());
        when(mapper.selectPhases(3L)).thenReturn(List.of());
        when(mapper.selectNodes(3L)).thenReturn(List.of());
        when(mapper.selectLinks(3L)).thenReturn(List.of());
        when(mapper.selectControlPoints(3L)).thenReturn(List.of());
        DiagramPayload duplicate = new DiagramPayload(
                "map-copy", "Map Copy", null, List.of(), List.of(), List.of(), List.of(),
                40D, false, false, "A4", null, null, null);
        DiagramServiceImpl service = new DiagramServiceImpl(mapper, projectService, lockService, eventService);

        // 2. Create at index one and verify the old unique orders are vacated before reassignment.
        service.create(user, PROJECT_ID, new CreateDiagramRequest(duplicate, 1));

        // 3. Confirm the existing second map moves to index two before the new index-one row is inserted.
        InOrder ordered = inOrder(mapper);
        ordered.verify(mapper).selectProjectIdForUpdate(PROJECT_ID);
        ordered.verify(mapper).selectMaps(PROJECT_ID);
        ordered.verify(mapper).offsetMapOrders(PROJECT_ID);
        ordered.verify(mapper).updateMapOrder(PROJECT_ID, "map-a", 0, user.userId());
        ordered.verify(mapper).updateMapOrder(PROJECT_ID, "map-b", 2, user.userId());
        ordered.verify(mapper).insertMap(eq(PROJECT_ID), eq(user.userId()),
                argThat(map -> map.processMapKey().equals("map-copy") && map.displayOrder() == 1));
    }

    /** Creates minimal Process Map metadata for ordering tests. */
    private static MapRecord mapRecord(long id, String key, int order) {
        return new MapRecord(
                id, PROJECT_ID, key, key, null, 40D, "N", "N", "A4",
                40D, 4D, 240D, 28D, "system-ui", 16D, "bold", "normal",
                "#1f2937", "#ffffff", "#d1d5db", 1D, "SOLID", 6D,
                order, 0, null, null);
    }
}
