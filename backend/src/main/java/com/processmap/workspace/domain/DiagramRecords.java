package com.processmap.workspace.domain;

import java.time.LocalDateTime;

/** Groups normalized persistence records for a Process Map aggregate. */
public final class DiagramRecords {
    /** Prevents construction of the persistence namespace. */
    private DiagramRecords() {
        // 1. Keep this type as a namespace only.
    }

    /** Represents Process Map metadata. */
    public record MapRecord(long processMapId, String projectId, String processMapKey, String processMapName,
                            String description, Double phaseHeight, String hideProcessIdsYn,
                            String showPhaseSeparatorsYn, String paperSizeCode,
                            Double mapNameX, Double mapNameY, Double mapNameWidth, Double mapNameHeight,
                            String mapNameFontFamily, Double mapNameFontSize, String mapNameFontWeight,
                            String mapNameFontStyle, String mapNameTextColor, String mapNameBackgroundColor,
                            String mapNameBorderColor, Double mapNameBorderWidth, String mapNameBorderStyleCode,
                            Double mapNameBorderRadius, int displayOrder, long versionNo,
                            LocalDateTime createdAt, LocalDateTime updatedAt) {
    }

    /** Represents a role lane keyed within a Process Map. */
    public record RoleRecord(String roleKey, String roleName, double roleHeight, String sizeAdjustedYn,
                             int displayOrder, String color, String textColor, String parentRoleKey) {
    }

    /** Represents a phase column keyed within a Process Map. */
    public record PhaseRecord(String phaseKey, String phaseName, double phaseWidth, Double phaseHeight,
                              String sizeAdjustedYn, int displayOrder, String description, String color,
                              String parentPhaseKey) {
    }

    /** Represents a canvas node keyed within a Process Map. */
    public record NodeRecord(String nodeKey, String nodeTypeCode, String parentNodeKey,
                             double x, double y, double width, double height, String label, String processId,
                             String description, String url, String borderColor, String backgroundColor,
                             Double fillOpacity, String textColor, String borderStyleCode, Double borderWidth,
                             String helpVisibleYn, Double helpExpandedWidth, Double helpExpandedHeight,
                             String nodeShapeCode, String headerShapeCode, Double headerX, Double headerY,
                             Double headerWidth, Double headerHeight, String headerColor,
                             String headerBorderColor, String headerTextColor,
                             LocalDateTime createdAt, LocalDateTime updatedAt) {
    }

    /** Represents a connection keyed within a Process Map. */
    public record LinkRecord(long processLinkId, String linkKey, String sourceNodeKey, String targetNodeKey,
                             String parentNodeKey, String linkTypeCode, String lineStyleCode, Double lineWidth,
                             String color, String startMarkerCode, String endMarkerCode, String label,
                             String description, Double sourceAnchorX, Double sourceAnchorY,
                             Double targetAnchorX, Double targetAnchorY, String pathData) {
    }

    /** Represents one ordered elbow control point. */
    public record ControlPointRecord(long processLinkId, int pointOrder, double pointX, double pointY) {
    }
}
