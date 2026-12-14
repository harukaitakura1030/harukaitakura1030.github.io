import type { Role } from '$lib/constants/common';
import { agentSettings } from '$lib/stores/agent-settings';
import { realtimeSettings } from '$lib/stores/realtime-settings';
import { Request, type Info, type Judge, type Packet, type Setting, type Talk } from '$lib/types/agent';
import type { AgentSettings } from '$lib/types/agent-settings';
import { writable } from 'svelte/store';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export interface AgentSocket {
    status: ConnectionStatus;
    deadline: Date | null;
    entries: (Packet | string)[];
    agent: string | null;
    role: Role | null;
    profile: string | null;
    request: Request | null;
    info: Info | null;
    mediumResults: Judge[];
    divineResults: Judge[];
    setting: Setting | null;
    talkHistory: Talk[];
    whisperHistory: Talk[];
    executedAgents: string[];
    attackedAgents: string[];
}

const createInitialState = (): AgentSocket => ({
    status: 'disconnected',
    deadline: null,
    entries: [],
    agent: null,
    role: null,
    profile: null,
    request: null,
    info: null,
    mediumResults: [],
    divineResults: [],
    setting: null,
    talkHistory: [],
    whisperHistory: [],
    executedAgents: [],
    attackedAgents: [],
});

function createAgentSocketState() {
    const { subscribe, update } = writable<AgentSocket>(createInitialState());

    let socket: WebSocket | null = null;
    let settings: AgentSettings | null = null;
    let actionTimeout: number | null = null;
    let actionTimer: Timer | null = null;
    let preserveStateOnClose = false;
    let pendingIntro: Packet | undefined;

    const unsubscribe = agentSettings.subscribe((value) => {
        settings = value;
    });

    function disconnect(options: { preserveState?: boolean } = {}) {
        pendingIntro = undefined;
        if (socket) {
            socket.onclose = null;
            socket.onerror = null;
            socket.close();
            socket = null;
        }

        if (actionTimer) {
            actionTimer.clear();
            actionTimer = null;
        }

        actionTimeout = null;
        update(state => {
            if (options.preserveState) {
                return {
                    ...state,
                    status: "disconnected",
                    deadline: null,
                };
            }

            return { ...createInitialState(), status: "disconnected" };
        });
    }

    function connect() {
        if (!settings) return;

        if (socket) {
            disconnect();
        }

        const socketUrl = new URL(settings.connection.url);
        if (socketUrl.protocol !== 'ws:' && socketUrl.protocol !== 'wss:') {
            throw new Error(`Unsupported agent WebSocket protocol: ${socketUrl.protocol}`);
        }

        const realtimeProtocol = socketUrl.protocol === 'wss:' ? 'https:' : 'http:';
        const realtimePath = socketUrl.pathname.replace(/\/ws\/?$/, '').replace(/\/$/, '');
        realtimeSettings.update(current => ({
            ...current,
            connection: {
                ...current.connection,
                url: `${realtimeProtocol}//${socketUrl.host}${realtimePath}`,
            },
        }));

        update(() => ({ ...createInitialState(), status: "connecting" }));
        if (settings.connection.token) {
            socketUrl.searchParams.set('token', settings.connection.token);
        }

        socketUrl.searchParams.set('day_talk_intro', '1');
        socketUrl.searchParams.set('execution_result', '1');
        socketUrl.searchParams.set('night_start', '1');
        socket = new WebSocket(socketUrl.toString());

        socket.onopen = () => {
            update(state => ({ ...state, status: "connected" }));
        };

        socket.onclose = () => {
            disconnect({ preserveState: preserveStateOnClose });
            preserveStateOnClose = false;
        };

        socket.onerror = () => {
            disconnect();
        };

        socket.onmessage = (event) => {
            try {
                const date = Date.now();
                const packet = JSON.parse(event.data) as Packet;

                if (packet.request !== Request.NIGHT_START) {
                    pendingIntro = packet.request === Request.DAY_TALK_INTRO ? packet : undefined;
                }
                update(state => processPacket(state, packet));
                handlePacketRequest(packet, date);
            } catch (e) {
                console.error("Failed to parse message:", e);
            }
        };
    }


    function send(text: string) {
        if (pendingIntro) return;
        if (actionTimer) {
            actionTimer.clear();
            actionTimer = null;
            update(state => ({ ...state, deadline: null }));
        }
        if (socket && socket.readyState === WebSocket.OPEN) {
            try {
                socket.send(text);
                update(state => {
                    const newEntries = state.entries.slice();
                    newEntries.push(text);
                    return { ...state, entries: newEntries };
                });
            } catch (e) {
                console.error("Failed to send message:", e);
            }
        }
    }

    function processPacket(state: AgentSocket, packet: Packet): AgentSocket {
        if (packet.request === Request.NIGHT_START) {
            if (!state.info || !packet.info || packet.info.game_id !== state.info.game_id ||
                packet.info.day !== state.info.day) return state;
            actionTimer?.clear();
            actionTimer = null;
            // This notification carries no player state and needs no response.
            return { ...state, entries: [...state.entries, packet], request: packet.request, deadline: null };
        }

        const newState = {
            ...state,
            entries: [...state.entries, packet],
            request: packet.request
        };

        if (packet.info) {
            newState.info = packet.info;

            if (packet.info.medium_result) {
                const judge = packet.info.medium_result;
                if (!newState.mediumResults.some(j => j.day === judge.day && j.agent === judge.agent)) {
                    newState.mediumResults.push(judge);
                }
            }

            if (packet.info.divine_result) {
                const judge = packet.info.divine_result;
                if (!newState.divineResults.some(j => j.day === judge.day && j.agent === judge.agent)) {
                    newState.divineResults.push(judge);
                }
            }

            if (packet.info.attacked_agent) {
                newState.attackedAgents.push(packet.info.attacked_agent);
            }
        }

        // The next day's info repeats the execution announced after voting.
        const executedAgent = packet.request === Request.EXECUTION_RESULT
            ? packet.executed_agent
            : packet.info?.executed_agent;
        if (executedAgent && !newState.executedAgents.includes(executedAgent)) {
            newState.executedAgents = [...newState.executedAgents, executedAgent];
        }

        if (packet.setting) {
            newState.setting = packet.setting;
            actionTimeout = packet.setting.timeout.action;
        }

        if (packet.talk_history) {
            newState.talkHistory = appendTalks(newState.talkHistory, packet.talk_history);
        }

        if (packet.whisper_history) {
            newState.whisperHistory = appendTalks(newState.whisperHistory, packet.whisper_history);
        }

        if (packet.request === Request.INITIALIZE && newState.info) {
            newState.agent = newState.info.agent;
            newState.role = newState.info.role_map[newState.info.agent];
            newState.profile = newState.info.profile || null;
        }

        return newState;
    }

    function handlePacketRequest(packet: Packet, date: number) {
        switch (packet.request) {
            case Request.DAY_TALK_INTRO:
            case Request.TALK_PHASE_END:
            case Request.EXECUTION_RESULT:
                actionTimer?.clear();
                actionTimer = null;
                update(state => ({ ...state, deadline: null }));
                break;
            case Request.NAME:
                send(settings?.team || 'viewer' + Math.floor(Math.random() * 1000));
                break;
            case Request.TALK:
            case Request.TALK_BROADCAST:
            case Request.WHISPER:
            case Request.VOTE:
            case Request.DIVINE:
            case Request.GUARD:
            case Request.ATTACK:
                if (actionTimer) {
                    actionTimer.clear();
                }
                actionTimer = new Timer(() => {
                    send("TIMEOUT");
                }, new Date(date + (actionTimeout ?? 60000)));
                update(state => ({ ...state, deadline: actionTimer?.deadline() ?? null }));
                break;
            case Request.FINISH:
                preserveStateOnClose = true;
                disconnect({ preserveState: true });
                break;
        }
    }

    function appendRealtimeTalks(talks: Talk[]) {
        update(state => ({
            ...state,
            talkHistory: appendTalks(state.talkHistory, talks),
        }));
    }

    return {
        subscribe,
        finishDayTalkIntro(gameId: string, day: number) {
            if (pendingIntro?.info?.game_id !== gameId || pendingIntro.info.day !== day ||
                socket?.readyState !== WebSocket.OPEN) return;
            socket.send(JSON.stringify({ response: "DAY_TALK_INTRO_DONE", game_id: gameId, day }));
        },
        connect,
        disconnect,
        send,
        appendRealtimeTalks,
    };
}

function getTalkKey(talk: Talk): string {
    // Normalize key: ignore idx/turn and normalize whitespace to prevent duplicates
    const normalizedText = (talk.text ?? "").replace(/\s+/g, " ").trim();
    return `${talk.day}:${talk.agent}:${normalizedText}`;
}

function appendTalks(current: Talk[], talks: Talk[] | undefined): Talk[] {
    if (!talks || talks.length === 0) {
        return current;
    }

    const seen = new Set(current.map(getTalkKey));
    const next = [...current];

    for (const talk of talks) {
        const key = getTalkKey(talk);

        if (seen.has(key)) {
            continue;
        }

        seen.add(key);
        next.push(talk);
    }

    return next;
}


export const agentSocketState = createAgentSocketState();

class Timer {
    private timeout: NodeJS.Timeout;
    private _deadline: Date;

    constructor(callback: () => void, deadline: Date) {
        this.timeout = setTimeout(callback, deadline.getTime() - new Date().getTime());
        this._deadline = deadline;
    }

    deadline() {
        return this._deadline;
    }

    clear() {
        clearTimeout(this.timeout);
    }
}
