import { WEBSOCKET_PATH } from './proxyConfig';

export type RealtimeStatus = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'RECONNECTING';

export interface ProjectRealtimeEvent {
  eventId: string;
  type: string;
  projectId: string;
  mapId?: string;
  occurredAt: string;
  version?: number;
  payload?: unknown;
}

export interface ProjectRealtimeClient {
  activate: () => void;
  deactivate: () => void;
  publish: (destination: string, body: unknown) => boolean;
}

interface ProjectRealtimeOptions {
  projectId: string;
  getAccessToken: () => string | null;
  refreshAccessToken: () => Promise<string>;
  onAuthenticationExpired: () => void;
  onEvent: (event: ProjectRealtimeEvent) => void;
  onStatusChange: (status: RealtimeStatus) => void;
}

const TOKEN_REFRESH_LEAD_MS = 45_000;

/** Reads JWT expiry only to schedule refresh; it does not validate identity or authorization. */
export function getJwtExpiryMs(token: string): number | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const decoded = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof decoded.exp === 'number' && Number.isFinite(decoded.exp) ? decoded.exp * 1000 : null;
  } catch {
    return null;
  }
}

/** Builds the same-origin STOMP WebSocket endpoint for the current page protocol. */
export function getBrokerUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${WEBSOCKET_PATH}`;
}

/** Creates one STOMP 1.2 text frame with a null terminator. */
function createFrame(command: string, headers: Record<string, string>, body = ''): string {
  const headerLines = Object.entries(headers).map(([name, value]) => `${name}:${value}`);
  return `${command}\n${headerLines.join('\n')}\n\n${body}\u0000`;
}

/** Extracts the command and body from one complete STOMP text frame. */
function parseFrame(frame: string): { command: string; body: string } | null {
  const normalized = frame.replace(/^\n+/, '');
  const firstNewline = normalized.indexOf('\n');
  const bodyStart = normalized.indexOf('\n\n');
  if (firstNewline < 0 || bodyStart < 0) return null;
  return { command: normalized.slice(0, firstNewline), body: normalized.slice(bodyStart + 2) };
}

/** Parses a project event body and rejects payloads missing stable envelope fields. */
function parseProjectEvent(body: string): ProjectRealtimeEvent | null {
  try {
    const value = JSON.parse(body) as Partial<ProjectRealtimeEvent> & {
      eventType?: string;
      processMapId?: string;
      aggregateVersion?: number;
    };
    const type = value.type ?? value.eventType;
    const projectId = value.projectId === undefined ? '' : String(value.projectId);
    if (!value.eventId || !type || !projectId || !value.occurredAt) return null;
    return {
      eventId: value.eventId,
      type,
      projectId,
      mapId: value.mapId ?? value.processMapId,
      occurredAt: value.occurredAt,
      version: value.version ?? value.aggregateVersion,
      payload: value.payload,
    };
  } catch {
    return null;
  }
}

/** Creates a dependency-free reconnecting STOMP project-room client with event deduplication. */
export function createProjectRealtimeClient(options: ProjectRealtimeOptions): ProjectRealtimeClient {
  const seenEventIds = new Set<string>();
  let socket: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let heartbeatTimer: number | null = null;
  let tokenRefreshTimer: number | null = null;
  let reconnectAttempts = 0;
  let active = false;
  let connectedOnce = false;
  let authRecoveryUsed = false;
  let authenticationRecovery: Promise<void> | null = null;
  const intentionallyClosed = new WeakSet<WebSocket>();

  /** Clears timers and closes the current transport without scheduling a reconnect. */
  const closeTransport = () => {
    if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
    if (tokenRefreshTimer !== null) window.clearTimeout(tokenRefreshTimer);
    reconnectTimer = null;
    heartbeatTimer = null;
    tokenRefreshTimer = null;
    if (socket && socket.readyState < WebSocket.CLOSING) {
      intentionallyClosed.add(socket);
      socket.close();
    }
    socket = null;
  };

  /** Permanently stops this room after refresh cannot restore authentication. */
  const expireAuthentication = () => {
    active = false;
    closeTransport();
    options.onStatusChange('DISCONNECTED');
    options.onAuthenticationExpired();
  };

  /** Refreshes at most once before a successful CONNECTED frame prevents authentication loops. */
  const recoverAuthentication = () => {
    if (!active || authenticationRecovery) return;
    if (authRecoveryUsed) {
      expireAuthentication();
      return;
    }
    authRecoveryUsed = true;
    options.onStatusChange('RECONNECTING');
    closeTransport();
    authenticationRecovery = options.refreshAccessToken()
      .then(() => {
        authenticationRecovery = null;
        if (active) connect();
      })
      .catch(() => {
        authenticationRecovery = null;
        expireAuthentication();
      });
  };

  /** Schedules proactive rotation shortly before the current JWT expiry. */
  const scheduleTokenRefresh = () => {
    if (tokenRefreshTimer !== null) window.clearTimeout(tokenRefreshTimer);
    tokenRefreshTimer = null;
    const token = options.getAccessToken();
    const expiresAt = token ? getJwtExpiryMs(token) : null;
    if (expiresAt === null) return;
    const delay = Math.max(0, expiresAt - Date.now() - TOKEN_REFRESH_LEAD_MS);
    tokenRefreshTimer = window.setTimeout(recoverAuthentication, delay);
  };

  /** Schedules the next reconnect with bounded exponential backoff and jitter. */
  const scheduleReconnect = () => {
    if (!active || reconnectTimer !== null) return;
    options.onStatusChange('RECONNECTING');
    const baseDelay = Math.min(30_000, 1_000 * (2 ** reconnectAttempts));
    const delay = Math.round(baseDelay * (0.8 + Math.random() * 0.4));
    reconnectAttempts += 1;
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  /** Opens the WebSocket, performs STOMP CONNECT, and subscribes to the project topic. */
  const connect = () => {
    if (!active) return;
    options.onStatusChange(connectedOnce ? 'RECONNECTING' : 'CONNECTING');
    const nextSocket = new WebSocket(getBrokerUrl());
    socket = nextSocket;
    nextSocket.addEventListener('open', () => {
      nextSocket.send(createFrame('CONNECT', {
        'accept-version': '1.2',
        'heart-beat': '20000,20000',
        Authorization: `Bearer ${options.getAccessToken() || ''}`,
      }));
    });
    nextSocket.addEventListener('message', event => {
      if (typeof event.data !== 'string') return;
      event.data.split('\u0000').filter(Boolean).forEach(rawFrame => {
        const frame = parseFrame(rawFrame);
        if (!frame) return;
        if (frame.command === 'CONNECTED') {
          connectedOnce = true;
          authRecoveryUsed = false;
          reconnectAttempts = 0;
          options.onStatusChange('CONNECTED');
          nextSocket.send(createFrame('SUBSCRIBE', {
            id: 'project-room',
            destination: `/topic/projects/${options.projectId}`,
            ack: 'auto',
          }));
          if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
          heartbeatTimer = window.setInterval(() => nextSocket.readyState === WebSocket.OPEN && nextSocket.send('\n'), 20_000);
          scheduleTokenRefresh();
          return;
        }
        if (frame.command === 'ERROR') {
          recoverAuthentication();
          return;
        }
        if (frame.command !== 'MESSAGE') return;
        const projectEvent = parseProjectEvent(frame.body);
        if (!projectEvent || seenEventIds.has(projectEvent.eventId)) return;
        seenEventIds.add(projectEvent.eventId);
        if (seenEventIds.size > 1_000) seenEventIds.delete(seenEventIds.values().next().value as string);
        options.onEvent(projectEvent);
      });
    });
    nextSocket.addEventListener('close', event => {
      if (socket === nextSocket) socket = null;
      if (intentionallyClosed.has(nextSocket)) return;
      if (event instanceof CloseEvent && event.code === 1008) recoverAuthentication();
      else scheduleReconnect();
    });
    nextSocket.addEventListener('error', () => nextSocket.close());
  };

  return {
    /** Activates the room connection exactly once. */
    activate: () => {
      if (active) return;
      active = true;
      connect();
    },
    /** Stops reconnect attempts and closes the current room connection. */
    deactivate: () => {
      active = false;
      closeTransport();
      options.onStatusChange('DISCONNECTED');
    },
    /** Publishes one JSON application message when the STOMP room is connected. */
    publish: (destination: string, body: unknown) => {
      if (!socket || socket.readyState !== WebSocket.OPEN) return false;
      socket.send(createFrame('SEND', { destination, 'content-type': 'application/json' }, JSON.stringify(body)));
      return true;
    },
  };
}
