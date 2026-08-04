import { afterEach, describe, expect, it, vi } from 'vitest';
import { createProjectRealtimeClient, getBrokerUrl } from './realtime';

const NativeWebSocket = globalThis.WebSocket;

class FakeWebSocket extends EventTarget {
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static instances: FakeWebSocket[] = [];
  readyState = 0;
  sent: string[] = [];

  /** Records each transport instance so tests can drive server frames. */
  constructor(public readonly url: string) {
    super();
    FakeWebSocket.instances.push(this);
  }

  /** Opens the fake browser transport. */
  open(): void {
    this.readyState = FakeWebSocket.OPEN;
    this.dispatchEvent(new Event('open'));
  }

  /** Records one outgoing STOMP frame. */
  send(value: string): void {
    this.sent.push(value);
  }

  /** Delivers one incoming STOMP frame. */
  receive(value: string): void {
    this.dispatchEvent(new MessageEvent('message', { data: value }));
  }

  /** Closes the fake browser transport. */
  close(code = 1000): void {
    this.readyState = FakeWebSocket.CLOSED;
    this.dispatchEvent(new CloseEvent('close', { code }));
  }

  /** Simulates a server-initiated close with its WebSocket policy code. */
  serverClose(code: number): void {
    this.close(code);
  }
}

afterEach(() => {
  globalThis.WebSocket = NativeWebSocket;
  FakeWebSocket.instances = [];
});

describe('project realtime STOMP client', () => {
  it('uses the shared application context path for the broker endpoint', () => {
    expect(getBrokerUrl()).toBe(`${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/prcm/ws`);
  });

  it('authorizes CONNECT, subscribes, publishes changes, and deduplicates events', () => {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
    const onEvent = vi.fn();
    const client = createProjectRealtimeClient({
      projectId: 'project-1',
      getAccessToken: () => 'access-token',
      refreshAccessToken: vi.fn().mockResolvedValue('renewed-token'),
      onAuthenticationExpired: vi.fn(),
      onEvent,
      onStatusChange: vi.fn(),
    });

    client.activate();
    const socket = FakeWebSocket.instances[0];
    socket.open();
    expect(socket.sent[0]).toContain('CONNECT\n');
    expect(socket.sent[0]).toContain('Authorization:Bearer access-token');

    socket.receive('CONNECTED\nversion:1.2\n\n\u0000');
    expect(socket.sent.some(frame => frame.includes('SUBSCRIBE\n') && frame.includes('destination:/topic/projects/project-1'))).toBe(true);
    expect(client.publish('/app/projects/project-1/process-maps/map-1/changes', { diagram: { ID: 'map-1' } })).toBe(true);
    expect(socket.sent.at(-1)).toContain('SEND\n');

    const body = JSON.stringify({ eventId: 'event-1', type: 'PROCESS_MAP_CHANGED', projectId: 'project-1', occurredAt: '2026-07-16T00:00:00Z' });
    const message = `MESSAGE\ndestination:/topic/projects/project-1\n\n${body}\u0000`;
    socket.receive(message);
    socket.receive(message);
    expect(onEvent).toHaveBeenCalledOnce();
    client.deactivate();
  });

  it('refreshes a JWT before expiry and reconnects with the rotated token', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-16T00:00:00Z'));
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
    const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    let token = `${encode({ alg: 'none' })}.${encode({ exp: Math.floor(Date.now() / 1000) + 120 })}.signature`;
    const refreshAccessToken = vi.fn().mockImplementation(async () => {
      token = `${encode({ alg: 'none' })}.${encode({ exp: Math.floor(Date.now() / 1000) + 900 })}.signature`;
      return token;
    });
    const client = createProjectRealtimeClient({
      projectId: 'project-1', getAccessToken: () => token, refreshAccessToken,
      onAuthenticationExpired: vi.fn(), onEvent: vi.fn(), onStatusChange: vi.fn(),
    });

    client.activate();
    FakeWebSocket.instances[0].open();
    FakeWebSocket.instances[0].receive('CONNECTED\nversion:1.2\n\n\u0000');
    await vi.advanceTimersByTimeAsync(75_000);

    expect(refreshAccessToken).toHaveBeenCalledOnce();
    expect(FakeWebSocket.instances).toHaveLength(2);
    FakeWebSocket.instances[1].open();
    expect(FakeWebSocket.instances[1].sent[0]).toContain(`Authorization:Bearer ${token}`);
    client.deactivate();
    vi.useRealTimers();
  });

  it('refreshes once for close code 1008 and expires authentication on a repeated pre-connect error', async () => {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
    let token = 'expired-token';
    const refreshAccessToken = vi.fn().mockImplementation(async () => { token = 'rotated-token'; return token; });
    const onAuthenticationExpired = vi.fn();
    const client = createProjectRealtimeClient({
      projectId: 'project-1', getAccessToken: () => token, refreshAccessToken,
      onAuthenticationExpired, onEvent: vi.fn(), onStatusChange: vi.fn(),
    });

    client.activate();
    FakeWebSocket.instances[0].open();
    FakeWebSocket.instances[0].serverClose(1008);
    await Promise.resolve();
    await Promise.resolve();
    expect(refreshAccessToken).toHaveBeenCalledOnce();
    expect(FakeWebSocket.instances).toHaveLength(2);
    FakeWebSocket.instances[1].open();
    FakeWebSocket.instances[1].receive('ERROR\nmessage:Unauthorized\n\nDenied\u0000');
    expect(onAuthenticationExpired).toHaveBeenCalledOnce();
    expect(refreshAccessToken).toHaveBeenCalledOnce();
  });
});
