package com.processmap.workspace.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.time.LocalDateTime;

/** Groups immutable API contracts for one frontend Process Map diagram. */
public final class DiagramModels {
    /** Prevents construction of the contract namespace. */
    private DiagramModels() {
        // 1. Keep this type as a namespace only.
    }

    /** Represents a relative or absolute two-dimensional point. */
    public record Point(@JsonProperty("X") double x, @JsonProperty("Y") double y) {
    }

    /** Represents the project-wide Process Map Name presentation and geometry. */
    public record MapNameStylePayload(@JsonProperty("X") Double x,
                                      @JsonProperty("Y") Double y,
                                      @JsonProperty("WIDTH") Double width,
                                      @JsonProperty("HEIGHT") Double height,
                                      @JsonProperty("FONT_FAMILY") String fontFamily,
                                      @JsonProperty("FONT_SIZE") Double fontSize,
                                      @JsonProperty("FONT_WEIGHT") String fontWeight,
                                      @JsonProperty("FONT_STYLE") String fontStyle,
                                      @JsonProperty("TEXT_COLOR") String textColor,
                                      @JsonProperty("BACKGROUND_COLOR") String backgroundColor,
                                      @JsonProperty("BORDER_COLOR") String borderColor,
                                      @JsonProperty("BORDER_WIDTH") Double borderWidth,
                                      @JsonProperty("BORDER_STYLE") String borderStyle,
                                      @JsonProperty("BORDER_RADIUS") Double borderRadius) {
    }

    /** Represents one role lane. */
    public record RolePayload(@JsonProperty("ID") @NotBlank @Size(max = 100) String id,
                              @JsonProperty("NAME") @NotBlank @Size(max = 200) String name,
                              @JsonProperty("HEIGHT") double height,
                              @JsonProperty("SIZE_ADJUSTED") Boolean sizeAdjusted,
                              @JsonProperty("ORDER") int order,
                              @JsonProperty("COLOR") String color,
                              @JsonProperty("TEXT_COLOR") String textColor,
                              @JsonProperty("PARENT_ID") String parentId) {
    }

    /** Represents one phase column. */
    public record PhasePayload(@JsonProperty("ID") @NotBlank @Size(max = 100) String id,
                               @JsonProperty("NAME") @NotBlank @Size(max = 200) String name,
                               @JsonProperty("WIDTH") double width,
                               @JsonProperty("SIZE_ADJUSTED") Boolean sizeAdjusted,
                               @JsonProperty("HEIGHT") Double height,
                               @JsonProperty("ORDER") int order,
                               @JsonProperty("DESCRIPTION") String description,
                               @JsonProperty("COLOR") String color,
                               @JsonProperty("PARENT_ID") String parentId) {
    }

    /** Represents a canvas object including help and division-header style fields. */
    public record NodePayload(@JsonProperty("ID") @NotBlank @Size(max = 100) String id,
                              @JsonProperty("TYPE") @NotBlank String type,
                              @JsonProperty("PARENT_ID") String parentId,
                              @JsonProperty("X") double x, @JsonProperty("Y") double y,
                              @JsonProperty("WIDTH") double width, @JsonProperty("HEIGHT") double height,
                              @JsonProperty("LABEL") @NotNull @Size(max = 500) String label,
                              @JsonProperty("PROCESS_ID") String processId,
                              @JsonProperty("DESCRIPTION") String description,
                              @JsonProperty("URL") String url,
                              @JsonProperty("BORDER_COLOR") String borderColor,
                              @JsonProperty("BACKGROUND_COLOR") String backgroundColor,
                              @JsonProperty("FILL_OPACITY") Double fillOpacity,
                              @JsonProperty("TEXT_COLOR") String textColor,
                              @JsonProperty("BORDER_STYLE") String borderStyle,
                              @JsonProperty("BORDER_WIDTH") Double borderWidth,
                              @JsonProperty("HELP_VISIBLE") Boolean helpVisible,
                              @JsonProperty("HELP_EXPANDED_WIDTH") Double helpExpandedWidth,
                              @JsonProperty("HELP_EXPANDED_HEIGHT") Double helpExpandedHeight,
                              @JsonProperty("NODE_SHAPE") String nodeShape,
                              @JsonProperty("HEADER_SHAPE") String headerShape,
                              @JsonProperty("HEADER_X") Double headerX, @JsonProperty("HEADER_Y") Double headerY,
                              @JsonProperty("HEADER_WIDTH") Double headerWidth, @JsonProperty("HEADER_HEIGHT") Double headerHeight,
                              @JsonProperty("HEADER_COLOR") String headerColor,
                              @JsonProperty("HEADER_BORDER_COLOR") String headerBorderColor,
                              @JsonProperty("HEADER_TEXT_COLOR") String headerTextColor,
                              @JsonProperty("CREATED_AT") LocalDateTime createdAt,
                              @JsonProperty("UPDATED_AT") LocalDateTime updatedAt) {
    }

    /** Represents a directional connection and its optional elbow geometry. */
    public record LinkPayload(@JsonProperty("ID") @NotBlank @Size(max = 100) String id,
                              @JsonProperty("SOURCE_ID") @NotBlank String sourceId,
                              @JsonProperty("TARGET_ID") @NotBlank String targetId,
                              @JsonProperty("PARENT_ID") String parentId,
                              @JsonProperty("TYPE") @NotBlank String type,
                              @JsonProperty("STYLE") @NotBlank String style,
                              @JsonProperty("LINE_WIDTH") Double lineWidth,
                              @JsonProperty("COLOR") @NotBlank String color,
                              @JsonProperty("START_MARKER") @NotBlank String startMarker,
                              @JsonProperty("END_MARKER") @NotBlank String endMarker,
                              @JsonProperty("LABEL") String label,
                              @JsonProperty("DESCRIPTION") String description,
                              @JsonProperty("SOURCE_ANCHOR") Point sourceAnchor,
                              @JsonProperty("TARGET_ANCHOR") Point targetAnchor,
                              @JsonProperty("CONTROL_POINTS") List<Double> controlPoints,
                              @JsonProperty("PATH") String path) {
    }

    /** Represents the complete active Process Map aggregate used by the frontend. */
    public record DiagramPayload(@JsonProperty("ID") @NotBlank @Size(max = 100) String id,
                                 @JsonProperty("NAME") @NotBlank @Size(max = 200) String name,
                                 @JsonProperty("DESCRIPTION") String description,
                                 @JsonProperty("NODES") @NotNull List<@Valid NodePayload> nodes,
                                 @JsonProperty("LINKS") @NotNull List<@Valid LinkPayload> links,
                                 @JsonProperty("ROLES") @NotNull List<@Valid RolePayload> roles,
                                 @JsonProperty("PHASES") @NotNull List<@Valid PhasePayload> phases,
                                 @JsonProperty("PHASE_HEIGHT") Double phaseHeight,
                                 @JsonProperty("HIDE_PROCESS_IDS") Boolean hideProcessIds,
                                 @JsonProperty("SHOW_PHASE_SEPARATORS") Boolean showPhaseSeparators,
                                 @JsonProperty("PAPER_SIZE") String paperSize,
                                 @JsonProperty("MAP_NAME_STYLE") MapNameStylePayload mapNameStyle,
                                 @JsonProperty("CREATED_AT") LocalDateTime createdAt,
                                 @JsonProperty("UPDATED_AT") LocalDateTime updatedAt) {
    }

    /** Carries lock identity and the complete diagram replacement. */
    public record SaveDiagramRequest(@NotBlank @Size(max = 100) String clientInstanceId,
                                     @NotNull @Valid DiagramPayload diagram) {
    }

    /** Carries a new or duplicated complete diagram and its requested display order. */
    public record CreateDiagramRequest(@NotNull @Valid DiagramPayload diagram, @Min(0) int displayOrder) {
    }

    /** Carries every project map key in the desired display order. */
    public record ReorderDiagramsRequest(@NotNull @Size(min = 1) List<@NotBlank String> mapKeys) {
    }

    /** Returns a diagram with its server persistence identifier and optimistic version. */
    public record DiagramResponse(long processMapId, long version, DiagramPayload diagram) {
    }
}
