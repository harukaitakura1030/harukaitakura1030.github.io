import assert from 'node:assert/strict';
import test from 'node:test';
import { get } from 'svelte/store';

import { agentSettings } from '$lib/stores/agent-settings';
import { realtimeSettings } from '$lib/stores/realtime-settings';
import { Request } from '$lib/types/agent';
import { agentSocketState } from './agent-socket';

const originalWebSocket = globalThis.WebSocket;

class FakeWebSocket {
  static OPEN = 1;
  static instances: FakeWebSocket[] = [];
  onmessage!: (event: { data: string }) => void;
  public url: string | URL;
  public readyState = 1;
  public closed = false;
  public sent: string[] = [];

  constructor(url: string | URL) {
    this.url = url;
    FakeWebSocket.instances.push(this);
  }

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.closed = true;
    this.readyState = 3;
  }
}

test('reconnect closes the previous socket before creating a new one', () => {
  globalThis.WebSocket = FakeWebSocket as any;

  agentSettings.set({
    connection: { url: 'ws://localhost:8080/ws', token: '' },
    team: 'test-team',
    display: { largeScale: false },
  });

  let realtimeUrl = '';
  const unsubscribeRealtimeSettings = realtimeSettings.subscribe((value) => {
    realtimeUrl = value.connection.url;
  });

  agentSocketState.connect();
  const firstSocket = FakeWebSocket.instances.at(-1)!;
  assert.equal(realtimeUrl, 'http://localhost:8080');

  agentSocketState.connect();
  const secondSocket = FakeWebSocket.instances.at(-1)!;

  assert.equal(firstSocket.closed, true, 'previous socket should be closed before reconnect');
  assert.notEqual(firstSocket, secondSocket, 'new websocket instance should be created');

  agentSettings.update((current) => ({
    ...current,
    connection: { ...current.connection, url: 'wss://viewer.example/api/ws' },
  }));
  agentSocketState.connect();
  assert.equal(realtimeUrl, 'https://viewer.example/api');

  agentSocketState.disconnect();
  unsubscribeRealtimeSettings();
  globalThis.WebSocket = originalWebSocket;
});

test('participant opts in to phase notices and records their own execution only once', (t) => {
  globalThis.WebSocket = FakeWebSocket as any;
  t.after(() => {
    agentSocketState.disconnect();
    globalThis.WebSocket = originalWebSocket;
  });
  agentSettings.update(current => ({
    ...current,
    connection: { url: 'wss://viewer.example/api/ws?room=42', token: 'test+token' },
  }));
  agentSocketState.connect();
  const socket = FakeWebSocket.instances.at(-1)!;
  const params = new URL(socket.url).searchParams;
  assert.equal(params.get('room'), '42');
  assert.equal(params.get('token'), 'test+token');
  for (const key of ['day_talk_intro', 'execution_result', 'night_start']) {
    assert.equal(params.get(key), '1');
  }

  const receive = (packet: object) => socket.onmessage({ data: JSON.stringify(packet) });
  const info = { game_id: 'match', day: 1, agent: 'ジョージ', role_map: { ジョージ: 'VILLAGER' } };
  receive({ request: Request.INITIALIZE, info });
  receive({ request: Request.VOTE, info });
  assert.ok(get(agentSocketState).deadline);
  receive({ request: Request.EXECUTION_RESULT, executed_agent: 'ジョージ' });
  assert.equal(get(agentSocketState).deadline, null);
  assert.equal(get(agentSocketState).agent, 'ジョージ');
  assert.deepEqual(get(agentSocketState).executedAgents, ['ジョージ']);
  receive({ request: Request.NIGHT_START, info: { game_id: 'match', day: 1 } });
  assert.equal(get(agentSocketState).request, Request.NIGHT_START);
  receive({ request: Request.DAILY_INITIALIZE, info: { ...info, day: 2, executed_agent: 'ジョージ' } });
  assert.deepEqual(get(agentSocketState).executedAgents, ['ジョージ']);
  assert.deepEqual(socket.sent, []);
});
