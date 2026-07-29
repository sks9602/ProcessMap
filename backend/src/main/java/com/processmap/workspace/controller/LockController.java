package com.processmap.workspace.controller;

import com.processmap.security.AuthenticatedUser;
import com.processmap.workspace.dto.LockModels.ForceUnlockRequest;
import com.processmap.workspace.dto.LockModels.LockRequest;
import com.processmap.workspace.dto.LockModels.LockResponse;
import com.processmap.workspace.service.LockService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Exposes Process Map exclusive lease acquisition, renewal, and release endpoints. */
@RestController
@RequestMapping("/api/projects/{projectId}/process-maps/{processMapId}/lock")
public class LockController {
    private final LockService service;

    /** Creates the lock controller. */
    public LockController(LockService service) {
        // 1. Retain only the lease-lock use-case interface.
        this.service = service;
    }

    /** Returns current active holder state or no content when unlocked. */
    @GetMapping
    public ResponseEntity<LockResponse> get(@AuthenticationPrincipal AuthenticatedUser user,
                                            @PathVariable String projectId, @PathVariable("processMapId") String mapKey) {
        // 1. Query authorized lock state through the service.
        LockResponse lock = service.get(user, projectId, mapKey);
        // 2. Distinguish unlocked state without a synthetic response.
        return lock == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(lock);
    }

    /** Acquires an exclusive 90-second edit lease. */
    @PostMapping
    public ResponseEntity<LockResponse> acquire(@AuthenticationPrincipal AuthenticatedUser user,
                                                @PathVariable String projectId, @PathVariable("processMapId") String mapKey,
                                                @Valid @RequestBody LockRequest request) {
        // 1. Acquire the lease and return its one-time plaintext token.
        return ResponseEntity.status(201).body(service.acquire(user, projectId, mapKey, request));
    }

    /** Renews a caller-owned lease for another 90 seconds. */
    @PutMapping("/renew")
    public LockResponse renew(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId,
                              @PathVariable("processMapId") String mapKey, @RequestHeader("X-Lock-Token") String token,
                              @Valid @RequestBody LockRequest request) {
        // 1. Renew the lease through multi-factor ownership validation.
        return service.renew(user, projectId, mapKey, token, request);
    }

    /** Releases a caller-owned lease. */
    @DeleteMapping
    public ResponseEntity<Void> unlock(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId,
                                       @PathVariable("processMapId") String mapKey, @RequestHeader("X-Lock-Token") String token,
                                       @Valid @RequestBody LockRequest request) {
        // 1. Release the owned lease and record its audit event.
        service.unlock(user, projectId, mapKey, token, request);
        // 2. Return an empty successful response.
        return ResponseEntity.noContent().build();
    }

    /** Force-releases a lease as project owner with a mandatory reason. */
    @DeleteMapping("/force")
    public ResponseEntity<Void> forceUnlock(@AuthenticationPrincipal AuthenticatedUser user,
                                            @PathVariable String projectId, @PathVariable("processMapId") String mapKey,
                                            @Valid @RequestBody ForceUnlockRequest request) {
        // 1. Force-release through the owner-only audited use case.
        service.forceUnlock(user, projectId, mapKey, request);
        // 2. Return an empty successful response.
        return ResponseEntity.noContent().build();
    }
}
