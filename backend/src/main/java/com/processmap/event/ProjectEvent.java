package com.processmap.event;

import java.time.OffsetDateTime;
import java.util.Map;

/** Defines the typed project-room event envelope sent over STOMP. */
public record ProjectEvent(String eventId, String type, String projectId, String mapId,
                           OffsetDateTime occurredAt, long version, Map<String, Object> payload) {
}
