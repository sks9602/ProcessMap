package com.processmap.workspace.service.impl;

import com.processmap.event.ProjectEventService;
import com.processmap.exception.ApiException;
import com.processmap.project.service.ProjectService;
import com.processmap.security.AuthenticatedUser;
import com.processmap.workspace.domain.DiagramRecords.ControlPointRecord;
import com.processmap.workspace.domain.DiagramRecords.LinkRecord;
import com.processmap.workspace.domain.DiagramRecords.MapRecord;
import com.processmap.workspace.domain.DiagramRecords.NodeRecord;
import com.processmap.workspace.domain.DiagramRecords.PhaseRecord;
import com.processmap.workspace.domain.DiagramRecords.RoleRecord;
import com.processmap.workspace.dto.DiagramModels.DiagramPayload;
import com.processmap.workspace.dto.DiagramModels.DiagramResponse;
import com.processmap.workspace.dto.DiagramModels.CreateDiagramRequest;
import com.processmap.workspace.dto.DiagramModels.ReorderDiagramsRequest;
import com.processmap.workspace.dto.DiagramModels.LinkPayload;
import com.processmap.workspace.dto.DiagramModels.MapNameStylePayload;
import com.processmap.workspace.dto.DiagramModels.NodePayload;
import com.processmap.workspace.dto.DiagramModels.PhasePayload;
import com.processmap.workspace.dto.DiagramModels.Point;
import com.processmap.workspace.dto.DiagramModels.RolePayload;
import com.processmap.workspace.dto.DiagramModels.SaveDiagramRequest;
import com.processmap.workspace.mapper.DiagramMapper;
import com.processmap.workspace.service.DiagramService;
import com.processmap.workspace.service.LockService;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.time.LocalDateTime;
import java.util.function.Function;
import java.net.URI;
import java.net.URISyntaxException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Implements complete Process Map graph validation, normalized persistence, and reconstruction. */
@Service
public class DiagramServiceImpl implements DiagramService {
    private static final Set<String> NODE_TYPES = Set.of("UNIT_PROCESS", "GROUP_PROCESS", "GROUP_DIVISION",
            "DECISION", "HELP", "START", "END", "TEXT_INPUT", "TEXT_OUTPUT");
    private static final Set<String> LINK_TYPES = Set.of("STRAIGHT", "ELBOW");
    private static final Set<String> LINE_STYLES = Set.of("SOLID", "DASHED", "DOTTED");
    private static final Set<String> MARKERS = Set.of("NONE", "ARROW", "TRIANGLE_EMPTY", "TRIANGLE_FILLED", "CIRCLE");
    private static final Set<String> NODE_SHAPES = Set.of("RECT", "ROUNDED", "NONE");
    private static final Set<String> HEADER_SHAPES = Set.of("RECT", "ROUNDED");
    private static final Set<String> PAPER_SIZES = Set.of("A4", "A3", "B4", "B3");
    private static final double MAX_COORDINATE = 1_000_000D;
    private static final double MAX_DIMENSION = 100_000D;
    private final DiagramMapper mapper;
    private final ProjectService projectService;
    private final LockService lockService;
    private final ProjectEventService eventService;

    /** Creates the Process Map aggregate service. */
    public DiagramServiceImpl(DiagramMapper mapper, ProjectService projectService, LockService lockService,
                              ProjectEventService eventService) {
        // 1. Retain persistence, authorization, locking, and event collaborators.
        this.mapper = mapper;
        this.projectService = projectService;
        this.lockService = lockService;
        this.eventService = eventService;
    }

    /** {@inheritDoc} */
    @Override
    @Transactional(readOnly = true)
    public List<DiagramResponse> list(AuthenticatedUser user, String projectId) {
        // 1. Require project visibility before loading any diagram graph.
        projectService.requireRole(user.userId(), projectId, "OWNER", "ADMIN", "VIEWER");
        // 2. Query ordered Process Map metadata.
        List<MapRecord> maps = mapper.selectMaps(projectId);
        // 3. Reconstruct every visible aggregate from normalized child rows.
        return maps.stream().map(map -> load(map)).toList();
    }

    /** {@inheritDoc} */
    @Override
    @Transactional(readOnly = true)
    public DiagramResponse get(AuthenticatedUser user, String projectId, String mapKey) {
        // 1. Require project visibility before path-scoped lookup.
        projectService.requireRole(user.userId(), projectId, "OWNER", "ADMIN", "VIEWER");
        // 2. Query Process Map metadata within the path project.
        MapRecord map = mapper.selectMapByKey(projectId, mapKey);
        if (map == null) throw new ApiException(HttpStatus.NOT_FOUND, "PROCESS_MAP_NOT_FOUND", "Process Map을 찾을 수 없습니다.");
        // 3. Reconstruct and return the complete diagram graph.
        return load(map);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public DiagramResponse create(AuthenticatedUser user, String projectId, CreateDiagramRequest request) {
        DiagramPayload diagram = request.diagram();
        // 1. Require edit membership and validate the complete new graph.
        projectService.requireRole(user.userId(), projectId, "OWNER", "ADMIN");
        validate(diagram);
        // 2. Lock project-wide ordering against concurrent map mutations.
        mapper.selectProjectIdForUpdate(projectId);
        // 3. Validate the requested insertion point against the current ordered map list.
        List<MapRecord> existingMaps = mapper.selectMaps(projectId);
        int displayOrder = request.displayOrder();
        if (displayOrder > existingMaps.size()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_MAP_ORDER",
                    "The Process Map insertion position is outside the project map list.");
        }
        // 4. Move existing orders out of the unique-key range and reopen the requested position.
        mapper.offsetMapOrders(projectId);
        for (int index = 0; index < existingMaps.size(); index++) {
            int reorderedIndex = index >= displayOrder ? index + 1 : index;
            // 5. Reassign each existing map around the newly opened display position.
            int updated = mapper.updateMapOrder(
                    projectId, existingMaps.get(index).processMapKey(), reorderedIndex, user.userId());
            if (updated != 1) {
                throw new ApiException(HttpStatus.CONFLICT, "PROCESS_MAP_ORDER_CONFLICT",
                        "The Process Map display order changed while the new map was being created.");
            }
        }
        // 6. Build the new Process Map metadata for the now-vacant display position.
        MapRecord map = toMap(0, projectId, 0, displayOrder, diagram);
        // 7. Insert the new Process Map after every existing unique order has been reassigned.
        mapper.insertMap(projectId, user.userId(), map);
        // 8. Resolve the generated Process Map identifier by its project-scoped key.
        long processMapId = mapper.selectMapIdByKey(projectId, diagram.id());
        // 9. Insert the normalized child graph in dependency order.
        replaceChildren(processMapId, diagram);
        // 10. Persist and queue the creation event after commit.
        eventService.record(projectId, "PROCESS_MAP_CREATED", Long.toString(processMapId), user,
                Map.of("mapName", diagram.name()));
        // 11. Return the persisted aggregate.
        return get(user, projectId, diagram.id());
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public DiagramResponse save(AuthenticatedUser user, String projectId, String mapKey, long version,
                                String lockToken, SaveDiagramRequest request) {
        // 1. Require edit membership, valid lease ownership, and a valid complete graph.
        if (version < 0) throw invalid("INVALID_PROCESS_MAP_VERSION");
        projectService.requireRole(user.userId(), projectId, "OWNER", "ADMIN");
        // 2. Query the path-scoped Process Map before lock and version validation.
        MapRecord existing = mapper.selectMapByKey(projectId, mapKey);
        if (existing == null) throw new ApiException(HttpStatus.NOT_FOUND, "PROCESS_MAP_NOT_FOUND", "Process Map을 찾을 수 없습니다.");
        long processMapId = existing.processMapId();
        lockService.requireOwnedLock(user, projectId, mapKey, lockToken, request.clientInstanceId());
        validate(request.diagram());
        // 2. Optimistically update Process Map metadata and increment its version.
        MapRecord map = toMap(processMapId, projectId, version, 0, request.diagram());
        // 3. Update metadata only when the supplied map version still matches.
        int affected = mapper.updateMap(projectId, processMapId, user.userId(), version, map);
        if (affected != 1) throw new ApiException(HttpStatus.CONFLICT, "PROCESS_MAP_VERSION_CONFLICT", "Process Map이 다른 사용자에 의해 변경되었습니다.");
        // 3. Replace the normalized child graph inside the same transaction.
        replaceChildren(processMapId, request.diagram());
        // 4. Persist and queue the committed map update event.
        eventService.record(projectId, "PROCESS_MAP_UPDATED", mapKey, user,
                Map.of("version", version + 1, "mapName", request.diagram().name(),
                        "clientInstanceId", request.clientInstanceId()));
        // 5. Return the persisted aggregate and incremented version.
        return get(user, projectId, mapKey);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public void delete(AuthenticatedUser user, String projectId, String mapKey) {
        // 1. Require edit membership and preserve at least one Process Map.
        projectService.requireRole(user.userId(), projectId, "OWNER", "ADMIN");
        // 2. Lock project map membership while enforcing the last-map invariant.
        mapper.selectProjectIdForUpdate(projectId);
        // 3. Count maps while the project row lock protects the last-map invariant.
        if (mapper.countMaps(projectId) <= 1) {
            throw new ApiException(HttpStatus.CONFLICT, "LAST_PROCESS_MAP", "마지막 Process Map은 삭제할 수 없습니다.");
        }
        // 2. Require callers to release any active edit lease before deletion.
        if (lockService.get(user, projectId, mapKey) != null) {
            throw new ApiException(HttpStatus.LOCKED, "PROCESS_MAP_LOCKED", "편집 잠금을 먼저 해제해야 합니다.");
        }
        // 3. Delete only a map belonging to the path project and verify existence.
        if (mapper.deleteMap(projectId, mapKey) != 1) {
            throw new ApiException(HttpStatus.NOT_FOUND, "PROCESS_MAP_NOT_FOUND", "Process Map을 찾을 수 없습니다.");
        }
        // 4. Persist and queue the committed deletion event.
        eventService.record(projectId, "PROCESS_MAP_DELETED", mapKey, user, Map.of());
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public void reorder(AuthenticatedUser user, String projectId, ReorderDiagramsRequest request) {
        // 1. Require edit membership and validate an exact unique key permutation.
        projectService.requireRole(user.userId(), projectId, "OWNER", "ADMIN");
        // 2. Lock project-wide ordering before reading and applying the permutation.
        mapper.selectProjectIdForUpdate(projectId);
        // 3. Query current map keys while project ordering remains locked.
        List<String> existing = mapper.selectMaps(projectId).stream().map(MapRecord::processMapKey).toList();
        if (new HashSet<>(request.mapKeys()).size() != request.mapKeys().size()
                || !new HashSet<>(existing).equals(new HashSet<>(request.mapKeys()))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_MAP_ORDER", "Process Map 순서 목록이 현재 프로젝트와 일치하지 않습니다.");
        }
        // 2. Move all orders out of the unique-key range before assigning the new permutation.
        mapper.offsetMapOrders(projectId);
        for (int index = 0; index < request.mapKeys().size(); index++) {
            mapper.updateMapOrder(projectId, request.mapKeys().get(index), index, user.userId());
        }
        // 3. Persist and queue the committed reorder event.
        eventService.record(projectId, "PROCESS_MAP_REORDERED", null, user, Map.of("mapKeys", request.mapKeys()));
    }

    /** Reconstructs a complete frontend diagram from normalized database rows. */
    private DiagramResponse load(MapRecord map) {
        // 1. Query every normalized child collection in stable order.
        List<RoleRecord> roles = mapper.selectRoles(map.processMapId());
        // 2. Query persisted phases in display order.
        List<PhaseRecord> phases = mapper.selectPhases(map.processMapId());
        // 3. Query persisted nodes in graph order.
        List<NodeRecord> nodes = mapper.selectNodes(map.processMapId());
        // 4. Query persisted links after their endpoint nodes.
        List<LinkRecord> links = mapper.selectLinks(map.processMapId());
        // 5. Query ordered link control points.
        List<ControlPointRecord> points = mapper.selectControlPoints(map.processMapId());
        // 2. Group ordered control points by their persisted link identifier.
        Map<Long, List<Double>> controls = new HashMap<>();
        for (ControlPointRecord point : points) {
            controls.computeIfAbsent(point.processLinkId(), ignored -> new ArrayList<>())
                    .addAll(List.of(point.pointX(), point.pointY()));
        }
        // 3. Convert persistence rows to the exact uppercase frontend JSON contract.
        DiagramPayload payload = new DiagramPayload(map.processMapKey(), map.processMapName(), map.description(),
                nodes.stream().map(this::toNodePayload).toList(),
                links.stream().map(link -> toLinkPayload(link, controls.getOrDefault(link.processLinkId(), List.of()))).toList(),
                roles.stream().map(this::toRolePayload).toList(), phases.stream().map(this::toPhasePayload).toList(),
                map.phaseHeight(), yes(map.hideProcessIdsYn()), yes(map.showPhaseSeparatorsYn()), map.paperSizeCode(),
                new MapNameStylePayload(map.mapNameX(), map.mapNameY(), map.mapNameWidth(), map.mapNameHeight(),
                        map.mapNameFontFamily(), map.mapNameFontSize(), map.mapNameFontWeight(), map.mapNameFontStyle(),
                        map.mapNameTextColor(), map.mapNameBackgroundColor(), map.mapNameBorderColor(),
                        map.mapNameBorderWidth(), map.mapNameBorderStyleCode(), map.mapNameBorderRadius()),
                map.createdAt(), map.updatedAt());
        // 4. Return server identifier and optimistic version beside the frontend aggregate.
        return new DiagramResponse(map.processMapId(), map.versionNo(), payload);
    }

    /** Deletes and reinserts all child graph rows in foreign-key-safe order. */
    private void replaceChildren(long processMapId, DiagramPayload diagram) {
        // 1. Preserve each existing object's original creation timestamp across normalized replacement saves.
        Map<String, LocalDateTime> nodeCreatedAt = java.util.Optional.ofNullable(mapper.selectNodes(processMapId)).orElseGet(List::of).stream()
                .collect(java.util.stream.Collectors.toMap(NodeRecord::nodeKey, NodeRecord::createdAt));
        // 1. Delete links first so no source or target node remains referenced.
        mapper.deleteLinks(processMapId);
        // 2. Clear self references before deleting hierarchical nodes, roles, and phases.
        mapper.clearNodeParents(processMapId);
        // 3. Delete nodes after clearing their self references.
        mapper.deleteNodes(processMapId);
        // 4. Clear hierarchical role references before deletion.
        mapper.clearRoleParents(processMapId);
        // 5. Delete roles after clearing their self references.
        mapper.deleteRoles(processMapId);
        // 6. Clear hierarchical phase references before deletion.
        mapper.clearPhaseParents(processMapId);
        // 7. Delete phases after clearing their self references.
        mapper.deletePhases(processMapId);
        // 3. Insert parents before children for every hierarchy.
        for (RolePayload role : parentFirst(diagram.roles(), RolePayload::id, RolePayload::parentId)) {
            // 8. Insert one parent-first role row.
            mapper.insertRole(processMapId, toRole(role));
        }
        for (PhasePayload phase : parentFirst(diagram.phases(), PhasePayload::id, PhasePayload::parentId)) {
            // 9. Insert one parent-first phase row.
            mapper.insertPhase(processMapId, toPhase(phase));
        }
        for (NodePayload node : parentFirst(diagram.nodes(), NodePayload::id, NodePayload::parentId)) {
            // 10. Insert one parent-first node row.
            mapper.insertNode(processMapId, toNode(node, nodeCreatedAt.get(node.id())));
        }
        // 4. Insert links after all endpoint nodes and then their ordered control points.
        for (LinkPayload link : diagram.links()) {
            // 11. Insert one link after all endpoint nodes exist.
            mapper.insertLink(processMapId, toLink(link));
            // 12. Resolve the generated link identifier for its control points.
            long linkId = mapper.selectLinkIdByKey(processMapId, link.id());
            List<Double> values = link.controlPoints() == null ? List.of() : link.controlPoints();
            for (int index = 0; index + 1 < values.size(); index += 2) {
                // 13. Insert one ordered control-point coordinate pair.
                mapper.insertControlPoint(new ControlPointRecord(linkId, index / 2, values.get(index), values.get(index + 1)));
            }
        }
    }

    /** Validates graph identity, references, enum values, and numeric safety bounds. */
    private void validate(DiagramPayload diagram) {
        // 1. Apply strict allowlist, numeric, anchor, and URL validation.
        validateStrict(diagram);
        // 2. Reject duplicate identities inside each aggregate collection.
        requireUnique(diagram.roles().stream().map(RolePayload::id).toList(), "ROLE_ID_DUPLICATED");
        requireUnique(diagram.phases().stream().map(PhasePayload::id).toList(), "PHASE_ID_DUPLICATED");
        requireUnique(diagram.nodes().stream().map(NodePayload::id).toList(), "NODE_ID_DUPLICATED");
        requireUnique(diagram.links().stream().map(LinkPayload::id).toList(), "LINK_ID_DUPLICATED");
        Set<String> nodes = new HashSet<>(diagram.nodes().stream().map(NodePayload::id).toList());
        // 2. Validate all link endpoints and coordinate bounds.
        for (NodePayload node : diagram.nodes()) {
            if (!Double.isFinite(node.x()) || !Double.isFinite(node.y()) || node.width() <= 0 || node.height() <= 0
                    || node.width() > 100000 || node.height() > 100000) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_NODE_GEOMETRY", "Object 좌표 또는 크기가 올바르지 않습니다.");
            }
        }
        for (LinkPayload link : diagram.links()) {
            if (!nodes.contains(link.sourceId()) || !nodes.contains(link.targetId())) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_LINK_ENDPOINT", "연결선의 시작 또는 종료 Object가 없습니다.");
            }
            if (link.controlPoints() != null && link.controlPoints().size() % 2 != 0) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_CONTROL_POINTS", "연결선 제어점 좌표가 올바르지 않습니다.");
            }
        }
        // 3. Topological sorting validates missing and cyclic parent references.
        parentFirst(diagram.roles(), RolePayload::id, RolePayload::parentId);
        parentFirst(diagram.phases(), PhasePayload::id, PhasePayload::parentId);
        parentFirst(diagram.nodes(), NodePayload::id, NodePayload::parentId);
    }

    /** Applies strict validation to every non-relational diagram value. */
    private void validateStrict(DiagramPayload diagram) {
        // 1. Validate paper and aggregate-level dimensions.
        if (diagram.paperSize() != null && !PAPER_SIZES.contains(diagram.paperSize())) throw invalid("INVALID_PAPER_SIZE");
        if (diagram.phaseHeight() != null && !validDimension(diagram.phaseHeight())) throw invalid("INVALID_PHASE_HEIGHT");
        MapNameStylePayload mapNameStyle = normalizeMapNameStyle(diagram.mapNameStyle());
        if (!validCoordinate(mapNameStyle.x()) || !validCoordinate(mapNameStyle.y())
                || !validDimension(mapNameStyle.width()) || !validDimension(mapNameStyle.height())
                || !validDimension(mapNameStyle.fontSize())
                || mapNameStyle.borderWidth() < 0 || mapNameStyle.borderWidth() > 1000
                || mapNameStyle.borderRadius() < 0 || mapNameStyle.borderRadius() > 1000
                || !LINE_STYLES.contains(mapNameStyle.borderStyle())
                || !Set.of("normal", "bold").contains(mapNameStyle.fontWeight())
                || !Set.of("normal", "italic").contains(mapNameStyle.fontStyle())) {
            throw invalid("INVALID_MAP_NAME_STYLE");
        }
        for (RolePayload role : diagram.roles()) {
            if (!validDimension(role.height()) || role.order() < 0) throw invalid("INVALID_ROLE_GEOMETRY");
        }
        for (PhasePayload phase : diagram.phases()) {
            if (!validDimension(phase.width()) || phase.order() < 0
                    || (phase.height() != null && !validDimension(phase.height()))) throw invalid("INVALID_PHASE_GEOMETRY");
        }
        // 2. Validate node allowlists, numeric style ranges, and safe navigation URLs.
        for (NodePayload node : diagram.nodes()) {
            if (!NODE_TYPES.contains(node.type())) throw invalid("INVALID_NODE_TYPE");
            if (!validCoordinate(node.x()) || !validCoordinate(node.y()) || !validDimension(node.width())
                    || !validDimension(node.height())) throw invalid("INVALID_NODE_GEOMETRY");
            if (node.fillOpacity() != null && (!Double.isFinite(node.fillOpacity())
                    || node.fillOpacity() < 0 || node.fillOpacity() > 1)) throw invalid("INVALID_FILL_OPACITY");
            if (node.borderWidth() != null && (!Double.isFinite(node.borderWidth())
                    || node.borderWidth() < 0 || node.borderWidth() > 1000)) throw invalid("INVALID_BORDER_WIDTH");
            if (node.borderStyle() != null && !LINE_STYLES.contains(node.borderStyle())) throw invalid("INVALID_BORDER_STYLE");
            if (node.nodeShape() != null && !NODE_SHAPES.contains(node.nodeShape())) throw invalid("INVALID_NODE_SHAPE");
            if (node.headerShape() != null && !HEADER_SHAPES.contains(node.headerShape())) throw invalid("INVALID_HEADER_SHAPE");
            if (node.helpExpandedWidth() != null && !validDimension(node.helpExpandedWidth())) {
                throw invalid("INVALID_HELP_SIZE");
            }
            if (node.helpExpandedHeight() != null && !validDimension(node.helpExpandedHeight())) {
                throw invalid("INVALID_HELP_SIZE");
            }
            validateUrl(node.url());
        }
        // 3. Validate link allowlists, self-reference, anchors, and every numeric coordinate.
        for (LinkPayload link : diagram.links()) {
            if (link.sourceId().equals(link.targetId())) throw invalid("SELF_LINK_NOT_ALLOWED");
            if (!LINK_TYPES.contains(link.type())) throw invalid("INVALID_LINK_TYPE");
            if (!LINE_STYLES.contains(link.style())) throw invalid("INVALID_LINE_STYLE");
            if (!MARKERS.contains(link.startMarker()) || !MARKERS.contains(link.endMarker())) throw invalid("INVALID_MARKER");
            if (link.lineWidth() != null && (!Double.isFinite(link.lineWidth())
                    || link.lineWidth() <= 0 || link.lineWidth() > 1000)) throw invalid("INVALID_LINE_WIDTH");
            validateAnchor(link.sourceAnchor());
            validateAnchor(link.targetAnchor());
            if (link.controlPoints() != null && link.controlPoints().stream().anyMatch(value -> value == null
                    || !validCoordinate(value))) throw invalid("INVALID_CONTROL_POINTS");
        }
    }

    /** Validates an optional relative anchor coordinate. */
    private void validateAnchor(Point point) {
        // 1. Require both relative values to remain finite and inside the node rectangle.
        if (point != null && (!Double.isFinite(point.x()) || !Double.isFinite(point.y())
                || point.x() < 0 || point.x() > 1 || point.y() < 0 || point.y() > 1)) throw invalid("INVALID_LINK_ANCHOR");
    }

    /** Validates an optional HTTP or HTTPS node URL. */
    private void validateUrl(String value) {
        // 1. Permit absent URLs and reject executable, local, or malformed schemes.
        if (value == null || value.isBlank()) return;
        try {
            URI uri = new URI(value);
            if (!("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme()))
                    || uri.getHost() == null || value.length() > 2000) throw invalid("INVALID_NODE_URL");
        } catch (URISyntaxException exception) {
            // 2. Convert syntax failures into a stable client validation error.
            throw invalid("INVALID_NODE_URL");
        }
    }

    /** Returns whether a coordinate is finite and within persistence safety bounds. */
    private boolean validCoordinate(double value) {
        // 1. Bound absolute canvas coordinates against abusive numeric magnitudes.
        return Double.isFinite(value) && Math.abs(value) <= MAX_COORDINATE;
    }

    /** Returns whether a dimension is finite, positive, and within persistence safety bounds. */
    private boolean validDimension(double value) {
        // 1. Require positive bounded geometry for canvas and lane dimensions.
        return Double.isFinite(value) && value > 0 && value <= MAX_DIMENSION;
    }

    /** Creates a stable bad-request error for invalid diagram content. */
    private ApiException invalid(String code) {
        // 1. Avoid echoing untrusted diagram content in validation responses.
        return new ApiException(HttpStatus.BAD_REQUEST, code, "The Process Map diagram contains an invalid value.");
    }

    /** Returns hierarchical values in parent-first order and rejects cycles or missing parents. */
    private <T> List<T> parentFirst(List<T> values, Function<T, String> id, Function<T, String> parent) {
        // 1. Resolve values by stable key and iteratively emit roots or resolved children.
        Map<String, T> remaining = new HashMap<>();
        values.forEach(value -> remaining.put(id.apply(value), value));
        List<T> result = new ArrayList<>();
        Set<String> emitted = new HashSet<>();
        while (!remaining.isEmpty()) {
            int before = remaining.size();
            List<T> ready = remaining.values().stream().filter(value -> parent.apply(value) == null
                    || emitted.contains(parent.apply(value))).sorted(Comparator.comparing(id)).toList();
            for (T value : ready) { remaining.remove(id.apply(value)); emitted.add(id.apply(value)); result.add(value); }
            if (remaining.size() == before) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PARENT_GRAPH", "부모 관계가 없거나 순환합니다.");
            }
        }
        // 2. Return deterministic parent-first persistence order.
        return result;
    }

    /** Rejects duplicate aggregate keys. */
    private void requireUnique(List<String> ids, String code) {
        // 1. Compare list and set cardinality to identify duplicate keys.
        if (new HashSet<>(ids).size() != ids.size()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, code, "중복된 식별자가 있습니다.");
        }
    }

    /** Converts frontend map metadata to a persistence record. */
    private MapRecord toMap(long id, String projectId, long version, int order, DiagramPayload value) {
        // 1. Convert optional booleans to schema Y/N codes.
        MapNameStylePayload style = normalizeMapNameStyle(value.mapNameStyle());
        return new MapRecord(id, projectId, value.id(), value.name(), value.description(), value.phaseHeight(),
                yn(value.hideProcessIds()), yn(value.showPhaseSeparators()), value.paperSize() == null ? "A4" : value.paperSize(),
                style.x(), style.y(), style.width(), style.height(), style.fontFamily(), style.fontSize(),
                style.fontWeight(), style.fontStyle(), style.textColor(), style.backgroundColor(), style.borderColor(),
                style.borderWidth(), style.borderStyle(), style.borderRadius(), order, version,
                null, null);
    }

    /** Supplies stable defaults for diagrams created before Map Name styling was persisted. */
    private MapNameStylePayload normalizeMapNameStyle(MapNameStylePayload value) {
        return new MapNameStylePayload(
                value == null || value.x() == null ? 40D : value.x(),
                value == null || value.y() == null ? 4D : value.y(),
                value == null || value.width() == null ? 240D : value.width(),
                value == null || value.height() == null ? 28D : value.height(),
                value == null || value.fontFamily() == null ? "ui-sans-serif, system-ui, sans-serif" : value.fontFamily(),
                value == null || value.fontSize() == null ? 16D : value.fontSize(),
                value == null || value.fontWeight() == null ? "bold" : value.fontWeight(),
                value == null || value.fontStyle() == null ? "normal" : value.fontStyle(),
                value == null || value.textColor() == null ? "#1f2937" : value.textColor(),
                value == null || value.backgroundColor() == null ? "#ffffff" : value.backgroundColor(),
                value == null || value.borderColor() == null ? "#d1d5db" : value.borderColor(),
                value == null || value.borderWidth() == null ? 1D : value.borderWidth(),
                value == null || value.borderStyle() == null ? "SOLID" : value.borderStyle(),
                value == null || value.borderRadius() == null ? 6D : value.borderRadius());
    }

    /** Converts a frontend role to persistence. */
    private RoleRecord toRole(RolePayload value) {
        // 1. Map API names and flags to normalized role columns.
        return new RoleRecord(value.id(), value.name(), value.height(), yn(value.sizeAdjusted()), value.order(), value.color(), value.textColor(), value.parentId());
    }

    /** Converts a frontend phase to persistence. */
    private PhaseRecord toPhase(PhasePayload value) {
        // 1. Map API names and flags to normalized phase columns.
        return new PhaseRecord(value.id(), value.name(), value.width(), value.height(), yn(value.sizeAdjusted()), value.order(), value.description(), value.color(), value.parentId());
    }

    /** Converts a frontend node to persistence. */
    private NodeRecord toNode(NodePayload value, LocalDateTime createdAt) {
        // 1. Map geometry, help state, and header style to normalized columns.
        return new NodeRecord(value.id(), value.type(), value.parentId(), value.x(), value.y(), value.width(), value.height(), value.label(), value.processId(),
                value.description(), value.url(), value.borderColor(), value.backgroundColor(), value.fillOpacity(), value.textColor(), value.borderStyle(), value.borderWidth(),
                yn(value.helpVisible()), value.helpExpandedWidth(), value.helpExpandedHeight(), value.nodeShape(), value.headerShape(), value.headerX(), value.headerY(),
                value.headerWidth(), value.headerHeight(), value.headerColor(), value.headerBorderColor(), value.headerTextColor(), createdAt, null);
    }

    /** Converts a frontend link to persistence. */
    private LinkRecord toLink(LinkPayload value) {
        // 1. Flatten optional anchors while retaining parent grouping and style.
        return new LinkRecord(0, value.id(), value.sourceId(), value.targetId(), value.parentId(), value.type(), value.style(), value.lineWidth(), value.color(),
                value.startMarker(), value.endMarker(), value.label(), value.description(), value.sourceAnchor() == null ? null : value.sourceAnchor().x(),
                value.sourceAnchor() == null ? null : value.sourceAnchor().y(), value.targetAnchor() == null ? null : value.targetAnchor().x(),
                value.targetAnchor() == null ? null : value.targetAnchor().y(), null);
    }

    /** Converts a role persistence record to the frontend contract. */
    private RolePayload toRolePayload(RoleRecord value) {
        // 1. Restore Y/N flags to nullable booleans.
        return new RolePayload(value.roleKey(), value.roleName(), value.roleHeight(), yes(value.sizeAdjustedYn()), value.displayOrder(), value.color(), value.textColor(), value.parentRoleKey());
    }

    /** Converts a phase persistence record to the frontend contract. */
    private PhasePayload toPhasePayload(PhaseRecord value) {
        // 1. Restore phase dimensions, style, and hierarchy.
        return new PhasePayload(value.phaseKey(), value.phaseName(), value.phaseWidth(), yes(value.sizeAdjustedYn()), value.phaseHeight(), value.displayOrder(), value.description(), value.color(), value.parentPhaseKey());
    }

    /** Converts a node persistence record to the frontend contract. */
    private NodePayload toNodePayload(NodeRecord value) {
        // 1. Restore geometry, help state, and header style.
        return new NodePayload(value.nodeKey(), value.nodeTypeCode(), value.parentNodeKey(), value.x(), value.y(), value.width(), value.height(), value.label(), value.processId(),
                value.description(), value.url(), value.borderColor(), value.backgroundColor(), value.fillOpacity(), value.textColor(), value.borderStyleCode(), value.borderWidth(),
                yes(value.helpVisibleYn()), value.helpExpandedWidth(), value.helpExpandedHeight(), value.nodeShapeCode(), value.headerShapeCode(), value.headerX(), value.headerY(),
                value.headerWidth(), value.headerHeight(), value.headerColor(), value.headerBorderColor(), value.headerTextColor(),
                value.createdAt(), value.updatedAt());
    }

    /** Converts a link persistence record and ordered points to the frontend contract. */
    private LinkPayload toLinkPayload(LinkRecord value, List<Double> controls) {
        // 1. Restore nullable relative anchors and ordered elbow coordinates.
        Point source = value.sourceAnchorX() == null ? null : new Point(value.sourceAnchorX(), value.sourceAnchorY());
        Point target = value.targetAnchorX() == null ? null : new Point(value.targetAnchorX(), value.targetAnchorY());
        return new LinkPayload(value.linkKey(), value.sourceNodeKey(), value.targetNodeKey(), value.parentNodeKey(), value.linkTypeCode(), value.lineStyleCode(),
                value.lineWidth(), value.color(), value.startMarkerCode(), value.endMarkerCode(), value.label(), value.description(), source, target, controls, value.pathData());
    }

    /** Converts a nullable boolean to a schema Y/N code. */
    private String yn(Boolean value) {
        // 1. Treat only explicit true as Y.
        return Boolean.TRUE.equals(value) ? "Y" : "N";
    }

    /** Converts a nullable schema Y/N code to a boolean. */
    private boolean yes(String value) {
        // 1. Treat only Y as true.
        return "Y".equals(value);
    }
}
