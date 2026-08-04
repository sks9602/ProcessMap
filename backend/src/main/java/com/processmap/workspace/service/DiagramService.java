package com.processmap.workspace.service;

import com.processmap.security.AuthenticatedUser;
import com.processmap.workspace.dto.DiagramModels.DiagramPayload;
import com.processmap.workspace.dto.DiagramModels.DiagramResponse;
import com.processmap.workspace.dto.DiagramModels.CreateDiagramRequest;
import com.processmap.workspace.dto.DiagramModels.ReorderDiagramsRequest;
import com.processmap.workspace.dto.DiagramModels.SaveDiagramRequest;
import java.util.List;

/** Declares Process Map aggregate creation, load, and locked replacement use cases. */
public interface DiagramService {
    /** @return project Process Maps */ List<DiagramResponse> list(AuthenticatedUser user, String projectId);
    /** @return one Process Map */ DiagramResponse get(AuthenticatedUser user, String projectId, String mapKey);
    /** @return created Process Map */ DiagramResponse create(AuthenticatedUser user, String projectId, CreateDiagramRequest request);
    /** @return saved Process Map */ DiagramResponse save(AuthenticatedUser user, String projectId, String mapKey,
                                                           long version, String lockToken, SaveDiagramRequest request);
    /** Deletes an unlocked non-final Process Map. */ void delete(AuthenticatedUser user, String projectId, String mapKey);
    /** Reorders every Process Map in a project. */ void reorder(AuthenticatedUser user, String projectId, ReorderDiagramsRequest request);
}
