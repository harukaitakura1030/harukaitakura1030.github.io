import { Species, type Role, type Status } from "$lib/constants/common";

interface AgentRequestPacket {
    request: Exclude<Request, Request.NIGHT_START>;
    executed_agent?: string;
    info: Info | undefined;
    setting: Setting | undefined;
    talk_history: Talk[] | undefined;
    whisper_history: Talk[] | undefined;
}

export type Packet = AgentRequestPacket | {
    request: Request.NIGHT_START;
    info: Pick<Info, "game_id" | "day">;
};

export enum Request {
    DAY_TALK_INTRO = "DAY_TALK_INTRO",
    NIGHT_START = "NIGHT_START",
    NAME = "NAME",
    TALK = "TALK",
    TALK_BROADCAST = "TALK_BROADCAST",
    TALK_PHASE_START = "TALK_PHASE_START",
    TALK_PHASE_END = "TALK_PHASE_END",
    WHISPER = "WHISPER",
    WHISPER_PHASE_START = "WHISPER_PHASE_START",
    WHISPER_PHASE_END = "WHISPER_PHASE_END",
    WHISPER_BROADCAST = "WHISPER_BROADCAST",
    VOTE = "VOTE",
    EXECUTION_RESULT = "EXECUTION_RESULT",
    DIVINE = "DIVINE",
    GUARD = "GUARD",
    ATTACK = "ATTACK",
    INITIALIZE = "INITIALIZE",
    DAILY_INITIALIZE = "DAILY_INITIALIZE",
    DAILY_FINISH = "DAILY_FINISH",
    FINISH = "FINISH"
}

export function isNightAction(request: Request | null): boolean {
    return request === Request.DIVINE || request === Request.GUARD ||
        request === Request.ATTACK || request === Request.WHISPER;
}

export interface Info {
    game_id: string;
    day: number;
    agent: string;
    profile: string | undefined;
    medium_result: Judge | undefined;
    divine_result: Judge | undefined;
    executed_agent: string | undefined;
    attacked_agent: string | undefined;
    vote_list: Vote[] | undefined;
    attack_vote_list: Vote[] | undefined;
    status_map: Record<string, Status>;
    role_map: Record<string, Role>;
    remain_count: number | undefined;
    remain_length: number | undefined;
    remain_skip: number | undefined;
}

export interface Judge {
    day: number;
    agent: string;
    target: string;
    result: Species;
}

export interface Vote {
    day: number;
    agent: string;
    target: string;
}

export interface MaxLength {
    count_in_word?: boolean;
    per_talk?: number;
    mention_length?: number;
    per_agent?: number;
    base_length?: number;
}

export interface MaxCount {
    per_agent: number;
    per_day: number;
}

export interface TalkSettings {
    max_count: MaxCount;
    max_length: MaxLength;
    max_skip: number;
}

export interface VoteSettings {
    max_count: number;
}

export interface AttackVoteSettings {
    max_count: number;
    allow_no_target: boolean;
}

export interface TimeoutSettings {
    action: number;
    response: number;
}

export interface Setting {
    agent_count: number;
    role_num_map: Record<Role, number>;
    vote_visibility: boolean;
    talk_on_first_day: boolean;
    talk: TalkSettings;
    whisper: TalkSettings;
    vote: VoteSettings;
    attack_vote: AttackVoteSettings;
    timeout: TimeoutSettings;
}

export interface Talk {
    idx: number;
    day: number;
    turn: number;
    agent: string;
    text: string;
    skip: boolean;
    over: boolean;
}

export const DefaultProfileAvatars: Record<string, string> = {
    'ミナト': '/images/male/01.png',
    'タクミ': '/images/male/02.png',
    'ケンジ': '/images/male/03.png',
    'リュウジ': '/images/male/04.png',
    'ダイスケ': '/images/male/05.png',
    'シオン': '/images/male/06.png',
    'ベンジャミン': '/images/male/07.png',
    'トシオ': '/images/male/08.png',
    'ジョナサン': '/images/male/09.png',
    'シュンイチ': '/images/male/10.png',
    'ジョージ': '/images/male/11.png',
    'セルヴァス': '/images/male/12.png',
    'サクラ': '/images/female/01.png',
    'リン': '/images/female/02.png',
    'ユミ': '/images/female/03.png',
    'メイ': '/images/female/04.png',
    'ミサキ': '/images/female/05.png',
    'ミオ': '/images/female/06.png',
    'ミヅキ': '/images/female/07.png',
    'ミナコ': '/images/female/08.png',
    'アスカ': '/images/female/09.png',
    'ミドリ': '/images/female/10.png',
    'ヴィクトリア': '/images/female/11.png',
    'シズエ': '/images/female/12.png'
}
