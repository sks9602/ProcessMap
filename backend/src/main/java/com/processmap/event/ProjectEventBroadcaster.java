package com.processmap.event;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/** Broadcasts committed project events to their STOMP room and closes the outbox item. */
@Component
public class ProjectEventBroadcaster {
    private final SimpMessagingTemplate messagingTemplate;
    private final ProjectEventMapper mapper;

    /** Creates the committed-event broadcaster. */
    public ProjectEventBroadcaster(SimpMessagingTemplate messagingTemplate, ProjectEventMapper mapper) {
        // 1. Retain the broker and outbox persistence boundary.
        this.messagingTemplate = messagingTemplate;
        this.mapper = mapper;
    }

    /** Sends a project event only after its database transaction commits. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void broadcast(ProjectEventService.PendingProjectEvent pending) {
        // 1. Broadcast the typed envelope to authorized project subscribers.
        messagingTemplate.convertAndSend("/topic/projects/" + pending.event().projectId(), pending.event());
        // 2. Mark the durable outbox entry published after successful broker dispatch.
        mapper.markOutboxPublished(pending.databaseEventId());
    }
}
