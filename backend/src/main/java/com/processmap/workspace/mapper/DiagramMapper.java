package com.processmap.workspace.mapper;

import com.processmap.workspace.domain.DiagramRecords.ControlPointRecord;
import com.processmap.workspace.domain.DiagramRecords.LinkRecord;
import com.processmap.workspace.domain.DiagramRecords.MapRecord;
import com.processmap.workspace.domain.DiagramRecords.NodeRecord;
import com.processmap.workspace.domain.DiagramRecords.PhaseRecord;
import com.processmap.workspace.domain.DiagramRecords.RoleRecord;
import java.util.List;
import org.apache.ibatis.annotations.Param;

/** Defines normalized Process Map aggregate persistence operations. */
public interface DiagramMapper {
    /** @return locked project identifier */ String selectProjectIdForUpdate(String projectId);
    /** @return project Process Maps */ List<MapRecord> selectMaps(String projectId);
    /** @return path-scoped Process Map metadata */ MapRecord selectMap(@Param("projectId") String projectId, @Param("processMapId") long processMapId);
    /** @return path-scoped Process Map metadata by frontend key */ MapRecord selectMapByKey(@Param("projectId") String projectId, @Param("mapKey") String mapKey);
    /** @return inserted row count */ int insertMap(@Param("projectId") String projectId, @Param("userId") long userId,
            @Param("map") MapRecord map);
    /** @return generated Process Map identifier */ long selectMapIdByKey(@Param("projectId") String projectId, @Param("mapKey") String mapKey);
    /** @return optimistic update row count */ int updateMap(@Param("projectId") String projectId, @Param("processMapId") long processMapId,
            @Param("userId") long userId, @Param("version") long version, @Param("map") MapRecord map);
    /** @return project Process Map count */ int countMaps(String projectId);
    /** @return deleted Process Map row count */ int deleteMap(@Param("projectId") String projectId, @Param("mapKey") String mapKey);
    /** @return offset row count */ int offsetMapOrders(String projectId);
    /** @return reordered row count */ int updateMapOrder(@Param("projectId") String projectId, @Param("mapKey") String mapKey,
                                                          @Param("displayOrder") int displayOrder, @Param("userId") long userId);
    /** @return roles */ List<RoleRecord> selectRoles(long processMapId);
    /** @return phases */ List<PhaseRecord> selectPhases(long processMapId);
    /** @return nodes */ List<NodeRecord> selectNodes(long processMapId);
    /** @return links */ List<LinkRecord> selectLinks(long processMapId);
    /** @return control points */ List<ControlPointRecord> selectControlPoints(long processMapId);
    /** @return cleared rows */ int clearNodeParents(long processMapId);
    /** @return cleared rows */ int clearRoleParents(long processMapId);
    /** @return cleared rows */ int clearPhaseParents(long processMapId);
    /** @return deleted rows */ int deleteLinks(long processMapId);
    /** @return deleted rows */ int deleteNodes(long processMapId);
    /** @return deleted rows */ int deleteRoles(long processMapId);
    /** @return deleted rows */ int deletePhases(long processMapId);
    /** @return inserted row count */ int insertRole(@Param("processMapId") long processMapId, @Param("role") RoleRecord role);
    /** @return inserted row count */ int insertPhase(@Param("processMapId") long processMapId, @Param("phase") PhaseRecord phase);
    /** @return inserted row count */ int insertNode(@Param("processMapId") long processMapId, @Param("node") NodeRecord node);
    /** @return inserted row count */ int insertLink(@Param("processMapId") long processMapId, @Param("link") LinkRecord link);
    /** @return generated link identifier */ long selectLinkIdByKey(@Param("processMapId") long processMapId, @Param("linkKey") String linkKey);
    /** @return inserted row count */ int insertControlPoint(@Param("point") ControlPointRecord point);
}
