package com.processmap.event;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/** Defines project revision, durable event, and outbox persistence operations. */
@Mapper
public interface ProjectEventMapper {
    /** @return updated project row count */ int incrementProjectRevision(@Param("projectId") String projectId, @Param("actorUserId") long actorUserId);
    /** @return current project revision */ long selectProjectRevision(String projectId);
    /** @return inserted event row count */ int insertProjectEvent(@Param("projectId") String projectId, @Param("actorUserId") long actorUserId,
            @Param("revision") long revision, @Param("eventType") String eventType,
            @Param("aggregateType") String aggregateType, @Param("aggregateId") String aggregateId,
            @Param("payload") String payload, @Param("requestId") String requestId);
    /** @return generated project event identifier */ long selectProjectEventIdByRequest(@Param("projectId") String projectId, @Param("requestId") String requestId);
    /** @return inserted outbox row count */ int insertOutbox(long projectEventId);
    /** @return updated outbox row count */ int markOutboxPublished(long projectEventId);
}
