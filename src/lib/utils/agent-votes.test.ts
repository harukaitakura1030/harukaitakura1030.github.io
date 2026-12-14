import assert from "node:assert/strict";
import test from "node:test";
import { Request, type Packet, type Vote } from "$lib/types/agent";
import type { Packet as RealtimePacket } from "$lib/types/realtime";
import { getVoteResults } from "./agent-votes";

const names = ["ミナト", "シオン", "ジョージ", "サクラ", "ユミ"];
const agents = names.map((name, index) => ({
    name, idx: index + 1, is_alive: true, avatar: undefined, profile: undefined, team: "", role: "",
}));

function event(idx: number, event: string, from_idx?: number, to_idx?: number): RealtimePacket {
    return {
        id: "match", day: 1, idx, event, agents, from_idx, to_idx,
        is_day: false, message: undefined, bubble_idx: undefined,
    };
}

const votes = [4, 1, 4, 2, 1].map((target, i) => event(32 + i, "投票", i + 1, target));
const execution = event(37, "追放", undefined, 1);
const complete = [...votes, execution];
const finalVotes = votes.map(({ day, from_idx, to_idx }) => ({
    day, agent: names[from_idx! - 1], target: names[to_idx! - 1],
}));

function disclosure(request: Request.DAILY_INITIALIZE | Request.FINISH, vote_list: Vote[]): Packet {
    return {
        request,
        info: { game_id: "match", day: 2, executed_agent: "ミナト", vote_list },
    } as Packet;
}

test("only a completed public ballot is shown, with the server's decision on a tie", () => {
    for (let n = 0; n <= votes.length; n++) {
        assert.equal(getVoteResults("match", true, votes.slice(0, n)).size, 0);
    }
    const packets = [event(30, "襲撃投票", 2, 3), ...votes, votes[0], execution, ...complete];
    const results = getVoteResults("match", true, packets);
    assert.equal(results.size, 1);
    assert.deepEqual(results.get(1), {
        votes: finalVotes,
        counts: [["サクラ", 2], ["ミナト", 2], ["シオン", 1]],
        executed: "ミナト",
    });
});

test("private, unknown and unrelated games never disclose votes from either source", () => {
    const entries = [disclosure(Request.FINISH, finalVotes)];
    for (const visible of [false, undefined]) {
        assert.equal(getVoteResults("match", visible, complete, entries).size, 0);
    }
    assert.equal(getVoteResults("other", true, complete, entries).size, 0);
});

test("next-day and FINISH packets fill missing history once under the voting day", () => {
    const expected = getVoteResults("match", true, complete);
    for (const request of [Request.DAILY_INITIALIZE, Request.FINISH] as const) {
        const packet = disclosure(request, finalVotes);
        for (const packets of [[], votes.slice(0, 2), complete]) {
            assert.deepEqual(getVoteResults("match", true, packets, [packet, packet]), expected);
        }
    }
});

test("incomplete or repeated rounds wait for the final ballot, and days remain separate", () => {
    const rounds = [...votes, event(38, "投票", 1, 2), event(39, "追放", undefined, 1)];
    assert.equal(getVoteResults("match", true, rounds).size, 0);
    assert.equal(getVoteResults("match", true, [event(31, "投票", 1, 99), ...complete]).size, 0);
    const dayTwo = [event(52, "投票", 2, 4), event(53, "追放", undefined, 4)]
        .map(packet => ({ ...packet, day: 2 }));
    const results = getVoteResults("match", true, [...rounds, ...dayTwo], [
        disclosure(Request.DAILY_INITIALIZE, finalVotes),
    ]);
    assert.equal(results.size, 2);
    assert.deepEqual(results.get(1)?.votes, finalVotes);
    assert.deepEqual(results.get(2)?.counts, [["サクラ", 1]]);
});
