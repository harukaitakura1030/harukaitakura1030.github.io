import { Request, type Packet, type Vote } from "$lib/types/agent";
import type { Packet as RealtimePacket } from "$lib/types/realtime";

export interface VoteResult {
    votes: Vote[];
    counts: [string, number][];
    executed?: string;
}

function summarize(votes: Vote[], executed?: string): VoteResult {
    const counts = new Map<string, number>();
    for (const { target } of votes) {
        counts.set(target, (counts.get(target) ?? 0) + 1);
    }
    return { votes, counts: [...counts].sort((a, b) => b[1] - a[1]), executed };
}

export function getVoteResults(
    gameId: string | undefined,
    visible: boolean | undefined,
    packets: RealtimePacket[] = [],
    entries: (Packet | string)[] = [],
): Map<number, VoteResult> {
    const results = new Map<number, VoteResult>();
    if (!gameId || visible !== true) return results;

    // A participant's next-day info (including FINISH) contains only the final ballot.
    for (const entry of entries) {
        if (typeof entry === "string" || entry.request === Request.NIGHT_START) continue;
        const info = entry.info;
        if (info?.game_id !== gameId || !info.vote_list?.length) continue;
        const day = info.day - 1;
        if (results.has(day)) continue;
        const votes = info.vote_list.filter(vote => vote.day === day);
        if (votes.length) results.set(day, summarize(votes, info.executed_agent));
    }

    // The realtime log is a full snapshot. Never publish its in-progress votes.
    const pending = new Map<number, Map<number, Vote>>();
    const incomplete = new Set<number>();
    for (const packet of packets) {
        const { id, day, event, idx, agents, from_idx, to_idx } = packet;
        if (id !== gameId || results.has(day) || (event !== "投票" && event !== "追放")) continue;
        const target = agents?.find(a => a.idx === to_idx)?.name;
        if (event === "投票") {
            const agent = agents?.find(a => a.idx === from_idx)?.name;
            if (!agent || !target) {
                incomplete.add(day);
                continue;
            }
            const ballot = pending.get(day) ?? new Map<number, Vote>();
            ballot.set(idx, { day, agent, target });
            pending.set(day, ballot);
        } else {
            const votes = [...(pending.get(day)?.values() ?? [])];
            // Wait for the official ballot if names are missing or rounds overlap.
            if (incomplete.has(day) || (to_idx !== undefined && (!target || !votes.length))) continue;
            if (new Set(votes.map(v => v.agent)).size !== votes.length) continue;
            results.set(day, summarize(votes, target));
        }
    }
    return results;
}
