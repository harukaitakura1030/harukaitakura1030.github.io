import { Role, Status, Teams } from "$lib/constants/common";
import { isNightAction, Request, type Info, type Packet } from "$lib/types/agent";
import type { Packet as RealtimePacket } from "$lib/types/realtime";

type Phase = "discussionStart" | "discussionEnd" | "waitForVote" | "voteStart" | "waitForOthers" | "nightStart" | "gameEnd";

export type PhaseAnnouncement =
    | { kind: Phase; day: number }
    | { kind: "voteEnd" | "nightEnd"; day: number; outcome?: { target?: string } };

export type GameResult =
    | { winner: Teams; winners: string[] }
    | { winner: null };

const roleTeams: Record<Role, Teams> = {
    [Role.WEREWOLF]: Teams.WEREWOLF,
    [Role.POSSESSED]: Teams.WEREWOLF,
    [Role.SEER]: Teams.VILLAGER,
    [Role.BODYGUARD]: Teams.VILLAGER,
    [Role.MEDIUM]: Teams.VILLAGER,
    [Role.VILLAGER]: Teams.VILLAGER,
};

function winnerFromFinalRoster(info: Info): Teams | "NONE" | undefined {
    const players = Object.entries(info.status_map ?? {});
    const roles = info.role_map ?? {};
    if (!players.length || players.length !== Object.keys(roles).length) return;
    let humans = 0;
    let wolves = 0;
    for (const [name, status] of players) {
        if (!Object.hasOwn(roleTeams, roles[name])) return;
        if (status === Status.DEAD) continue;
        if (status !== Status.ALIVE) return;
        if (roles[name] === Role.WEREWOLF) wolves++;
        else humans++;
    }
    if (wolves >= humans) return Teams.WEREWOLF;
    return wolves === 0 ? Teams.VILLAGER : "NONE";
}

export function getFinishedGameResult(info: Info, packets: RealtimePacket[] = []): GameResult | undefined {
    const finalPacket = packets.findLast((packet) => packet.id === info.game_id && packet.event === "終了");
    const winner = finalPacket?.message ?? winnerFromFinalRoster(info);
    if (winner === "NONE") return { winner: null };
    if (winner !== Teams.VILLAGER && winner !== Teams.WEREWOLF) return;

    // FINISH discloses the full role map. Team names in the broadcast are entrant names.
    const roles = new Map(finalPacket?.agents.map(({ name, role }) => [name, role]));
    for (const [name, role] of Object.entries(info.role_map ?? {})) roles.set(name, role);
    const winners = [...roles]
        .filter(([, role]) => roleTeams[role as Role] === winner)
        .map(([name]) => name);
    return { winner, winners };
}

type DayPhase = "waiting" | "discussion" | "discussionEnded" | "voting";

export function createAgentPhaseTracker() {
    let day: number | undefined;
    let phase: DayPhase = "waiting";
    let nightStarted = false;
    let voteEnded = false;
    let finished = false;
    let personalVoteOpen = false;
    let introDay: number | undefined;

    function startDiscussion(day: number, announcements: PhaseAnnouncement[]) {
        if (phase !== "waiting") return;
        phase = "discussion";
        announcements.push({ kind: "discussionStart", day });
    }

    function endDiscussion(day: number, announcements: PhaseAnnouncement[]) {
        if (phase === "discussion") announcements.push({ kind: "discussionEnd", day });
        if (phase === "waiting" || phase === "discussion") phase = "discussionEnded";
    }

    function startVote(day: number, announcements: PhaseAnnouncement[]) {
        if (phase === "voting") return;
        endDiscussion(day, announcements);
        phase = "voting";
    }

    function startNight(day: number, announcements: PhaseAnnouncement[]) {
        if (nightStarted) return;
        endDiscussion(day, announcements);
        nightStarted = true;
        announcements.push({ kind: "nightStart", day });
    }

    function closeDay(day: number, next: Info, announcements: PhaseAnnouncement[]) {
        endDiscussion(day, announcements);
        // Older servers only report the execution under the following day's Info.
        const consecutive = next.day === day + 1;
        const executed = consecutive ? next.executed_agent : undefined;
        const attacked = consecutive ? next.attacked_agent : undefined;
        const hasVotes = consecutive && next.vote_list?.some((vote) => vote.day === day);
        if (!voteEnded && (phase === "voting" || executed || hasVotes)) {
            announcements.push({ kind: "voteEnd", day, outcome: consecutive ? { target: executed } : undefined });
        }
        if (nightStarted || attacked) {
            startNight(day, announcements);
            announcements.push({ kind: "nightEnd", day, outcome: consecutive ? { target: attacked } : undefined });
        }
    }

    return {
        receive(packet: Packet): PhaseAnnouncement[] {
            const announcements: PhaseAnnouncement[] = [];
            const { info, request } = packet;
            if (request === Request.NIGHT_START) {
                if (finished || day === undefined || info.day !== day || nightStarted) return announcements;
                if (!voteEnded && phase === "voting") {
                    announcements.push({ kind: "voteEnd", day, outcome: {} });
                }
                voteEnded = true;
                startNight(day, announcements);
                return announcements;
            }
            if (request === Request.EXECUTION_RESULT && day !== undefined && !finished && !voteEnded && packet.executed_agent) {
                startVote(day, announcements);
                voteEnded = true;
                announcements.push({ kind: "voteEnd", day, outcome: { target: packet.executed_agent } });
                return announcements;
            }
            if (!info || finished || (day !== undefined && info.day < day)) return announcements;

            if (day !== undefined && info.day > day) {
                closeDay(day, info, announcements);
                phase = "waiting";
                nightStarted = false;
                voteEnded = false;
                personalVoteOpen = false;
            }
            day = info.day;

            if (request === Request.DAY_TALK_INTRO && introDay !== day) {
                introDay = day;
                phase = "discussion";
                announcements.push({ kind: "discussionStart", day });
            } else if (request === Request.TALK || request === Request.TALK_PHASE_START || request === Request.TALK_BROADCAST ||
                packet.talk_history?.some((talk) => talk.day === day)) {
                startDiscussion(day, announcements);
            }
            if (isNightAction(request) || request === Request.WHISPER_PHASE_START) {
                startNight(day, announcements);
            }
            switch (request) {
                case Request.DAILY_FINISH:
                    endDiscussion(day, announcements);
                    break;
                case Request.VOTE:
                    startVote(day, announcements);
                    if (!personalVoteOpen) announcements.push({ kind: "voteStart", day });
                    personalVoteOpen = true;
                    break;
                case Request.FINISH:
                    endDiscussion(day, announcements);
                    announcements.push({ kind: "gameEnd", day });
                    finished = true;
                    break;
            }
            return announcements;
        },

        voteSubmitted() {
            personalVoteOpen = false;
        },

        observePublicActivity(activityDay: number, activity: { discussion: boolean; voting: boolean }): PhaseAnnouncement[] {
            const announcements: PhaseAnnouncement[] = [];
            if (finished || day !== activityDay) return announcements;

            // Players who are not asked to act still see the public phase, never the ballots or outcomes.
            if (activity.discussion) startDiscussion(activityDay, announcements);
            if (activity.voting) startVote(activityDay, announcements);
            return announcements;
        },
    };
}
