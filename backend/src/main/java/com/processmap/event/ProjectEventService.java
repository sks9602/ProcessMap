package com.processmap.event;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.processmap.security.AuthenticatedUser;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;

/** Persists typed project events and schedules them for after-commit STOMP publication. */
@Service
public class ProjectEventService {
    private final ProjectEventMapper mapper;
    private final ObjectMapper objectMapper;
    private final ApplicationEventPublisher publisher;

    /** Creates the durable project event service. */
    public ProjectEventService(ProjectEventMapper mapper, ObjectMapper objectMapper,
                               ApplicationEventPublisher publisher) {
        // 1. Retain persistence, JSON, and transaction-aware publication collaborators.
        this.mapper = mapper;
        this.objectMapper = objectMapper;
        this.publisher = publisher;
    }

    /** Persists one project event and queues it for publication after commit. */
    public void record(String projectId, String eventType, String processMapId, AuthenticatedUser actor,
                       Map<String, Object> payload) {
        // 1. Increment the project-wide event sequence before constructing the envelope.
        mapper.incrementProjectRevision(projectId, actor.userId());
        // 2. Read the committed-order revision assigned to this event.
        long revision = mapper.selectProjectRevision(projectId);
        if (revision <= 0) {
            throw new IllegalStateException("Project event revision must be positive");
        }
        String eventId = UUID.randomUUID().toString();
        Map<String, Object> eventPayload = new java.util.HashMap<>(payload);
        eventPayload.putIfAbsent("actorUserId", actor.userId());
        eventPayload.putIfAbsent("actorName", actor.name());
        ProjectEvent event = new ProjectEvent(eventId, eventType, projectId, processMapId,
                OffsetDateTime.now(ZoneOffset.UTC), revision, eventPayload);
        // 3. Serialize a stable replay payload for the project event store.
        String json = serialize(event);
        // 4. Insert the durable project event using eventId as its idempotency request key.
        mapper.insertProjectEvent(projectId, actor.userId(), revision, eventType,
                processMapId == null ? "PROJECT" : "PROCESS_MAP", processMapId, json, eventId);
        // 5. Reload the generated event identifier and create its transactional outbox row.
        long databaseEventId = mapper.selectProjectEventIdByRequest(projectId, eventId);
        if (databaseEventId <= 0) {
            throw new IllegalStateException("Persisted project event identifier must be positive");
        }
        // 6. Insert the outbox row for the resolved durable event identifier.
        mapper.insertOutbox(databaseEventId);
        // 6. Publish an in-process event that is delivered only after transaction commit.
        publisher.publishEvent(new PendingProjectEvent(databaseEventId, event));
    }

    /** Serializes a trusted event envelope for durable replay. */
    private String serialize(ProjectEvent event) {
        // 1. Convert the typed envelope to valid JSON required by the database constraint.
        try {
            return objectMapper.writeValueAsString(event);
        } catch (JsonProcessingException exception) {
            // 2. Abort the transaction when a typed event cannot be serialized.
            throw new IllegalStateException("Project event serialization failed", exception);
        }
    }

    /** Carries a committed event candidate and its durable database identifier. */
    public record PendingProjectEvent(long databaseEventId, ProjectEvent event) {
    }
}
