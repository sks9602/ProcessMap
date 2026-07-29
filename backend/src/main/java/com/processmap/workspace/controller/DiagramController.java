package com.processmap.workspace.controller;

import com.processmap.security.AuthenticatedUser;
import com.processmap.workspace.dto.DiagramModels.DiagramPayload;
import com.processmap.workspace.dto.DiagramModels.DiagramResponse;
import com.processmap.workspace.dto.DiagramModels.CreateDiagramRequest;
import com.processmap.workspace.dto.DiagramModels.ReorderDiagramsRequest;
import com.processmap.workspace.dto.DiagramModels.SaveDiagramRequest;
import com.processmap.workspace.service.DiagramService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Exposes project Process Map aggregate load, create, and locked save endpoints. */
@RestController
@RequestMapping("/api/projects/{projectId}/process-maps")
public class DiagramController {
    private final DiagramService service;

    /** Creates the Process Map controller. */
    public DiagramController(DiagramService service) {
        // 1. Retain only the aggregate use-case interface.
        this.service = service;
    }

    /** Returns all Process Maps visible within a project. */
    @GetMapping
    public List<DiagramResponse> list(@AuthenticationPrincipal AuthenticatedUser user,
                                      @PathVariable String projectId) {
        // 1. Delegate project authorization and aggregate reconstruction.
        return service.list(user, projectId);
    }

    /** Returns one complete Process Map aggregate. */
    @GetMapping("/{processMapId}")
    public DiagramResponse get(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId,
                               @PathVariable("processMapId") String mapKey) {
        // 1. Delegate path-scoped authorization and aggregate reconstruction.
        return service.get(user, projectId, mapKey);
    }

    /** Creates a new Process Map before its first editing lease exists. */
    @PostMapping
    public ResponseEntity<DiagramResponse> create(@AuthenticationPrincipal AuthenticatedUser user,
                                                  @PathVariable String projectId,
                                                  @Valid @RequestBody CreateDiagramRequest request) {
        // 1. Create and normalize the new complete aggregate.
        return ResponseEntity.status(201).body(service.create(user, projectId, request));
    }

    /** Deletes an unlocked Process Map while preserving at least one project map. */
    @DeleteMapping("/{processMapId}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId,
                                       @PathVariable("processMapId") String mapKey) {
        // 1. Delegate membership, last-map, and active-lock validation.
        service.delete(user, projectId, mapKey);
        // 2. Return an empty successful response.
        return ResponseEntity.noContent().build();
    }

    /** Reorders every Process Map using an exact key permutation. */
    @PutMapping("/order")
    public ResponseEntity<Void> reorder(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId,
                                        @Valid @RequestBody ReorderDiagramsRequest request) {
        // 1. Apply the validated project-wide order transactionally.
        service.reorder(user, projectId, request);
        // 2. Return an empty successful response.
        return ResponseEntity.noContent().build();
    }

    /** Replaces an active Process Map under lease and optimistic version control. */
    @PutMapping("/{processMapId}")
    public DiagramResponse save(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId,
                                @PathVariable("processMapId") String mapKey, @RequestHeader("If-Match") long version,
                                @RequestHeader("X-Lock-Token") String lockToken,
                                @Valid @RequestBody SaveDiagramRequest request) {
        // 1. Delegate lease validation, graph validation, and transactional replacement.
        return service.save(user, projectId, mapKey, version, lockToken, request);
    }
}
