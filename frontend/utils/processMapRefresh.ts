import type { DiagramData } from '../types';
import type { ProjectRealtimeEvent } from '../realtime';

export interface ProcessMapUpdateNotice {
  mapId: string;
  mapName: string;
}

/** Returns an external saved-page notice while ignoring the browser session that performed the save. */
export function getProcessMapUpdateNotice(
  event: ProjectRealtimeEvent,
  clientSessionId: string,
  diagrams: DiagramData[],
): ProcessMapUpdateNotice | null {
  if (event.type !== 'PROCESS_MAP_UPDATED' || !event.mapId) return null;
  const payload = event.payload as { mapName?: string; clientInstanceId?: string } | undefined;
  if (payload?.clientInstanceId === clientSessionId) return null;
  return {
    mapId: event.mapId,
    mapName: payload?.mapName || diagrams.find(diagram => diagram.ID === event.mapId)?.NAME || event.mapId,
  };
}

/** Replaces one refreshed Process Map while preserving every unaffected page. */
export function replaceRefreshedProcessMap(diagrams: DiagramData[], refreshed: DiagramData): DiagramData[] {
  return diagrams.map(diagram => diagram.ID === refreshed.ID ? refreshed : diagram);
}
