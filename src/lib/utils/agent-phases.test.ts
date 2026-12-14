import assert from "node:assert/strict";
import test from "node:test";
import { Role, Status, Teams } from "$lib/constants/common";
import { Request, type Info, type Packet } from "$lib/types/agent";
import type { Packet as RealtimePacket } from "$lib/types/realtime";
import { createAgentPhaseTracker, getFinishedGameResult } from "./agent-phases";

type GamePacket = Exclude<Packet, { request: Request.NIGHT_START }>;

function packet(request: GamePacket["request"], day: number, info: Partial<Info> = {}): GamePacket {
    return {
        request,
        info: {
            game_id: "match",
            day,
            agent: "ミナト",
            profile: undefined,
            medium_result: undefined,
            divine_result: undefined,
            executed_agent: undefined,
            attacked_agent: undefined,
            vote_list: undefined,
            attack_vote_list: undefined,
            status_map: { ミナト: Status.ALIVE },
            role_map: { ミナト: Role.VILLAGER },
            remain_count: undefined,
            remain_length: undefined,
            remain_skip: undefined,
            ...info,
        },
        setting: undefined,
        talk_history: undefined,
        whisper_history: undefined,
    };
}

test("participant outcomes are announced once, in order, only when the next day's notice discloses them", () => {
    const tracker = createAgentPhaseTracker();
    assert.deepEqual(tracker.receive(packet(Request.DAILY_INITIALIZE, 1)), []);
    assert.deepEqual(tracker.receive(packet(Request.TALK_BROADCAST, 1)), [{ kind: "discussionStart", day: 1 }]);
    assert.deepEqual(tracker.receive(packet(Request.TALK, 1)), []);
    assert.deepEqual(tracker.receive(packet(Request.DAILY_FINISH, 1)), [{ kind: "discussionEnd", day: 1 }]);
    assert.deepEqual(tracker.receive(packet(Request.VOTE, 1)), [{ kind: "voteStart", day: 1 }]);
    assert.deepEqual(tracker.receive(packet(Request.VOTE, 1)), []);
    tracker.voteSubmitted();
    assert.deepEqual(tracker.receive(packet(Request.VOTE, 1)), [{ kind: "voteStart", day: 1 }]);
    assert.deepEqual(tracker.receive(packet(Request.ATTACK, 1)), [{ kind: "nightStart", day: 1 }]);

    const outcomes = { executed_agent: "リン", attacked_agent: "タクミ" };
    assert.deepEqual(tracker.receive(packet(Request.DAILY_INITIALIZE, 2, outcomes)), [
        { kind: "voteEnd", day: 1, outcome: { target: "リン" } },
        { kind: "nightEnd", day: 1, outcome: { target: "タクミ" } },
    ]);
    assert.deepEqual(tracker.receive(packet(Request.DAILY_INITIALIZE, 2, outcomes)), []);
    assert.deepEqual(tracker.receive(packet(Request.FINISH, 2, outcomes)), [{ kind: "gameEnd", day: 2 }]);
    assert.deepEqual(tracker.receive(packet(Request.FINISH, 2, outcomes)), []);
});

test("the night notice follows the execution and is not replayed by actions or the next day", () => {
    const tracker = createAgentPhaseTracker();
    tracker.receive(packet(Request.DAILY_INITIALIZE, 1));
    tracker.receive(packet(Request.DAILY_FINISH, 1));

    const execution = { ...packet(Request.EXECUTION_RESULT, 1), info: undefined, executed_agent: "リン" };
    assert.deepEqual(tracker.receive(execution), [
        { kind: "voteEnd", day: 1, outcome: { target: "リン" } },
    ]);
    assert.deepEqual(tracker.receive(execution), []);
    const night: Packet = { request: Request.NIGHT_START, info: { game_id: "match", day: 1 } };
    assert.deepEqual(tracker.receive(night), [{ kind: "nightStart", day: 1 }]);
    assert.deepEqual(tracker.receive(night), []);
    assert.deepEqual(tracker.receive(packet(Request.DIVINE, 1)), []);
    assert.deepEqual(tracker.receive(packet(Request.GUARD, 1)), []);
    assert.deepEqual(tracker.receive(packet(Request.DAILY_INITIALIZE, 2, { executed_agent: "リン" })), [
        { kind: "nightEnd", day: 1, outcome: { target: undefined } },
    ]);
});

test("night starts without a personal action or a prior vote", () => {
    const tracker = createAgentPhaseTracker();
    tracker.receive(packet(Request.DAILY_INITIALIZE, 0));
    tracker.receive(packet(Request.DAILY_FINISH, 0));
    assert.deepEqual(tracker.receive({ request: Request.NIGHT_START, info: { game_id: "match", day: 0 } }), [
        { kind: "nightStart", day: 0 },
    ]);
    assert.deepEqual(tracker.receive(packet(Request.DAILY_INITIALIZE, 1)), [
        { kind: "nightEnd", day: 0, outcome: { target: undefined } },
    ]);
});

test("a day boundary without a night notice or activity does not invent a night", () => {
    const tracker = createAgentPhaseTracker();
    tracker.receive(packet(Request.DAILY_INITIALIZE, 0));
    tracker.receive(packet(Request.DAILY_FINISH, 0));
    assert.deepEqual(tracker.receive(packet(Request.DAILY_INITIALIZE, 1)), []);

    const execution = { ...packet(Request.EXECUTION_RESULT, 1), info: undefined, executed_agent: "リン" };
    assert.deepEqual(tracker.receive(execution), [
        { kind: "voteEnd", day: 1, outcome: { target: "リン" } },
    ]);
    assert.deepEqual(tracker.receive(packet(Request.FINISH, 2, { executed_agent: "リン" })), [
        { kind: "gameEnd", day: 2 },
    ]);
});

test("the intro precedes speech and the unlock does not replay the overlay", () => {
    for (const unlock of [Request.TALK_PHASE_START, Request.TALK] as const) {
        const tracker = createAgentPhaseTracker();
        for (const day of [0, 1]) {
            tracker.receive(packet(Request.DAILY_INITIALIZE, day));
            assert.deepEqual(tracker.receive(packet(Request.DAY_TALK_INTRO, day)), [{ kind: "discussionStart", day }]);
            assert.deepEqual(tracker.receive(packet(Request.DAY_TALK_INTRO, day)), []);
            assert.deepEqual(tracker.receive(packet(unlock, day)), []);
        }
    }
});

test("public phase activity covers a player who is not called to talk or vote, without announcing a result", () => {
    const tracker = createAgentPhaseTracker();
    tracker.receive(packet(Request.DAILY_INITIALIZE, 1));
    assert.deepEqual(tracker.observePublicActivity(1, { discussion: true, voting: true }), [
        { kind: "discussionStart", day: 1 },
        { kind: "discussionEnd", day: 1 },
    ]);
    assert.deepEqual(tracker.observePublicActivity(1, { discussion: true, voting: true }), []);
    assert.deepEqual(tracker.receive(packet(Request.FINISH, 2, { executed_agent: "リン" })), [
        { kind: "voteEnd", day: 1, outcome: { target: "リン" } },
        { kind: "gameEnd", day: 2 },
    ]);
});

test("the result must belong to the same game and includes eliminated members of the winning faction", () => {
    const { info } = packet(Request.FINISH, 2, {
        role_map: { ミナト: Role.VILLAGER, リン: Role.WEREWOLF, タクミ: Role.POSSESSED },
        status_map: { ミナト: Status.ALIVE, リン: Status.ALIVE, タクミ: Status.DEAD },
    });
    assert.ok(info);
    const result: RealtimePacket = {
        id: "match",
        idx: 5,
        day: 2,
        is_day: false,
        event: "終了",
        message: Teams.WEREWOLF,
        agents: [],
        to_idx: undefined,
        from_idx: undefined,
        bubble_idx: undefined,
    };
    const wolfVictory = { winner: Teams.WEREWOLF, winners: ["リン", "タクミ"] };
    assert.deepEqual(getFinishedGameResult(info), wolfVictory);
    assert.deepEqual(getFinishedGameResult(info, [{ ...result, id: "other", message: Teams.VILLAGER }]), wolfVictory);
    assert.deepEqual(getFinishedGameResult({ ...info, status_map: { ...info.status_map, リン: Status.DEAD } }),
        { winner: Teams.VILLAGER, winners: ["ミナト"] });
    assert.equal(getFinishedGameResult({ ...info, role_map: { ミナト: Role.VILLAGER } }), undefined);
    assert.deepEqual(getFinishedGameResult(info, [result]), { winner: Teams.WEREWOLF, winners: ["リン", "タクミ"] });
    assert.deepEqual(getFinishedGameResult(info, [{ ...result, message: "NONE" }]), { winner: null });
});
