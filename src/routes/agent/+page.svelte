<script lang="ts">
  import { browser } from "$app/environment";
  import { page } from "$app/state";
  import { Role, Status } from "$lib/constants/common";
  import { agentSettings } from "$lib/stores/agent-settings";
  import {
    isNightAction,
    Request,
    type Info,
    type Judge,
    type Packet,
    type Setting,
    type Talk,
  } from "$lib/types/agent";
  import { type AgentSettings } from "$lib/types/agent-settings";
  import { createAgentPhaseTracker, getFinishedGameResult, type PhaseAnnouncement } from "$lib/utils/agent-phases";
  import { agentSocketState } from "$lib/utils/agent-socket";
  import { getVoteResults } from "$lib/utils/agent-votes";
  import { onDestroy, tick } from "svelte";
  import { _ } from "svelte-i18n";
  import "../../app.css";
  import ActionBar from "./ActionBar.svelte";
  import AgentColumn from "./AgentColumn.svelte";
  import GuideColumn from "./GuideColumn.svelte";
  import Navbar from "./Navbar.svelte";
  import PhaseOverlay from "./PhaseOverlay.svelte";
  import TalkColumn from "./TalkColumn.svelte";

  import { realtimeSocketState } from "$lib/utils/realtime-socket";
  import type { Packet as RealtimePacket } from "$lib/types/realtime";

  let settings = $state<AgentSettings | undefined>(undefined);
  let status = $state("");
  let deadline = $state<number | null>(null);
  let agent = $state<string | null>(null);
  let role = $state<Role | null>(null);
  let profile = $state<string | null>(null);
  let request = $state<Request | null>(null);
  let info = $state<Info | null>(null);
  let mediumResults = $state<Judge[]>([]);
  let divineResults = $state<Judge[]>([]);
  let setting = $state<Setting | null>(null);
  let talkHistory = $state<Talk[]>([]);
  let whisperHistory = $state<Talk[]>([]);
  let executedAgents = $state<string[]>([]);
  let attackedAgents = $state<string[]>([]);

  let announcements = $state.raw<PhaseAnnouncement[]>([]);
  let voteWait = $state.raw<PhaseAnnouncement>();
  let phaseTracker = createAgentPhaseTracker();
  let phaseGameId: string | undefined;
  let lastPhasePacket: Packet | undefined;
  const introGames = new WeakMap<PhaseAnnouncement, string>();

  let matchPackets = $derived(info?.game_id ? $realtimeSocketState.entries[info.game_id] : undefined);
  let votingFinished = $derived(matchPackets?.some((packet) => packet.day === info?.day && packet.event === "追放"));
  let voteResults = $derived.by(() => {
    const results = getVoteResults(info?.game_id, setting?.vote_visibility, matchPackets, $agentSocketState.entries);
    // Keep queued outcomes concealed just like the player sidebar.
    for (const notice of announcements.slice(1)) {
      if (notice.kind === "voteEnd") results.delete(notice.day);
    }
    return results;
  });
  let activeAnnouncement = $derived(announcements[0]);
  let nightActionBlocked = $derived(isNightAction(request) && announcements.some(
    (notice) => notice.kind === "nightStart" && notice.day === info?.day,
  ));
  let sidebarStatuses = $derived.by(() => {
    const statuses = { ...info?.status_map };
    for (const name of executedAgents) {
      if (Object.hasOwn(statuses, name)) statuses[name] = Status.DEAD;
    }
    // The first announcement is already visible; only conceal later results.
    for (const notice of announcements.slice(1)) {
      if (notice.kind === "voteEnd" && notice.outcome?.target) {
        statuses[notice.outcome.target] = Status.ALIVE;
      }
    }
    return statuses;
  });
  let elapsedAnnouncement = $state.raw<PhaseAnnouncement>();

  $effect(() => {
    const notice = activeAnnouncement;
    if (!notice) return;
    const timer = setTimeout(() => elapsedAnnouncement = notice, 3000);
    return () => clearTimeout(timer);
  });

  $effect(() => {
    const notice = activeAnnouncement;
    if (!notice || elapsedAnnouncement !== notice || notice.kind === "gameEnd") return;
    if (notice === voteWait && !votingFinished) return;
    announcements = announcements.slice(1);
    const gameId = introGames.get(notice);
    if (gameId !== undefined) {
      // Flush the keyed overlay removal before releasing the server.
      void tick().then(() => agentSocketState.finishDayTalkIntro(gameId, notice.day));
    }
  });
  let avatars = $derived(new Map(
    matchPackets?.at(-1)?.agents.map(({ name, idx, avatar }) => [name, { idx, avatar }]),
  ));
  let gameResult = $derived(request === Request.FINISH && info
    ? getFinishedGameResult(info, matchPackets)
    : undefined);

  function enqueueAnnouncements(next: PhaseAnnouncement[]) {
    if (next.length) announcements = [...announcements, ...next];
  }

  let unsubscribeRealtimeSocketState: (() => void) | null = null;

  let unsubscribeSettings = agentSettings.subscribe((value) => {
    settings = value;
  });

  let unsubscribeSocketState = agentSocketState.subscribe((socketState) => {
    status = socketState.status;

    deadline = socketState.deadline?.getTime() ?? null;

    agent = socketState.agent;
    role = socketState.role;
    profile = socketState.profile;
    request = socketState.request;
    info = socketState.info;
    mediumResults = socketState.mediumResults;
    divineResults = socketState.divineResults;
    setting = socketState.setting;
    talkHistory = socketState.talkHistory;
    whisperHistory = socketState.whisperHistory;
    executedAgents = socketState.executedAgents;
    attackedAgents = socketState.attackedAgents;

    const gameId = socketState.info?.game_id;
    if (gameId !== phaseGameId) {
      phaseTracker = createAgentPhaseTracker();
      phaseGameId = gameId;
      lastPhasePacket = undefined;
      announcements = [];
      voteWait = undefined;
    }
    const packet = socketState.entries.at(-1);
    if (gameId && typeof packet === "object" && packet !== lastPhasePacket) {
      lastPhasePacket = packet;
      voteWait = packet.request === Request.DAILY_FINISH && info && info.day > 0 &&
        info.status_map[info.agent] === Status.ALIVE
        ? { kind: "waitForVote", day: info.day }
        : undefined;
      const notices = phaseTracker.receive(packet);
      if (packet.request === Request.DAY_TALK_INTRO && packet.info) {
        const intro = notices.find((notice) => notice.kind === "discussionStart");
        if (intro) introGames.set(intro, packet.info.game_id);
      }
      enqueueAnnouncements(notices);
      if (voteWait) enqueueAnnouncements([voteWait]);
    } else if (info && request === Request.VOTE && typeof packet === "string" && voteWait?.kind !== "waitForOthers") {
      phaseTracker.voteSubmitted();
      voteWait = { kind: "waitForOthers", day: info.day };
      enqueueAnnouncements([voteWait]);
    }
  });

  function connectWithParams() {
    if (!browser) return;

    const params = page.url.searchParams;
    const url = params.get("url");
    const token = params.get("token");

    if (url) {
      agentSettings.update((value) => ({
        ...value,
        connection: {
          url: url ?? "",
          token: token ?? "",
        },
      }));
      agentSocketState.connect();
    }
  }

  function handleSendMessage(message: string) {
    agentSocketState.send(message);
  }

  function getSpeakerIdxFromRealtimePacket(packet: RealtimePacket): number | null {
    if (packet.from_idx !== undefined) {
      return packet.from_idx;
    }

    if (packet.bubble_idx !== undefined) {
      return packet.bubble_idx;
    }

    return null;
  }

  function getAgentNameFromRealtimePacket(packet: RealtimePacket): string | null {
    const speakerIdx = getSpeakerIdxFromRealtimePacket(packet);

    if (speakerIdx === null) {
      return null;
    }

    // If packet contains agents array, prefer the actual agent name
    if (packet.agents && Array.isArray(packet.agents)) {
      const agentEntry = packet.agents.find((a) => a.idx === speakerIdx);
      if (agentEntry && agentEntry.name) return agentEntry.name;
    }

    return `Agent[${String(speakerIdx).padStart(2, "0")}]`;
  }

  function realtimePacketToTalk(packet: RealtimePacket): Talk | null {
    if (packet.event !== "トーク") {
      return null;
    }

    if (!packet.message) {
      return null;
    }

    const agentName = getAgentNameFromRealtimePacket(packet);

    if (!agentName) {
      return null;
    }

    return {
      idx: packet.idx,
      day: packet.day,
      turn: packet.idx,
      agent: agentName,
      text: packet.message,
      skip: packet.message === "Skip" || packet.message === "SKIP",
      over: packet.message === "Over" || packet.message === "OVER",
    };
  }

  const appendedRealtimeTalkKeys = new Set<string>();
  function getTalkKey(talk: Talk): string {
    // Normalize key to avoid duplicates across sources by ignoring idx/turn
    const normalizedText = (talk.text ?? "").replace(/\s+/g, " ").trim();
    return `${talk.day}:${talk.agent}:${normalizedText}`;
  }


  if (browser) {
    connectWithParams();

    realtimeSocketState.connect();

  unsubscribeRealtimeSocketState = realtimeSocketState.subscribe((realtimeState) => {
    if (!info?.game_id) {
      return;
    }

    const packets = realtimeState.entries[info.game_id];

    if (!packets) {
      return;
    }

    const day = info.day;
    enqueueAnnouncements(phaseTracker.observePublicActivity(day, {
      discussion: packets.some((packet) => packet.day === day && packet.is_day && packet.event === "トーク"),
      voting: packets.some((packet) => packet.day === day && (packet.event === "投票" || packet.event === "追放")),
    }));

    const newTalks = packets
      .map(realtimePacketToTalk)
      .filter((talk): talk is Talk => talk !== null)
      .filter((talk) => {
        const key = getTalkKey(talk);

        if (appendedRealtimeTalkKeys.has(key)) {
          return false;
        }

        appendedRealtimeTalkKeys.add(key);
        return true;
      });

    if (newTalks.length > 0) {
      agentSocketState.appendRealtimeTalks(newTalks);
    }
  });

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (status === "connected") {
        e.preventDefault();
      }
    };

    const handlePopState = (e: PopStateEvent) => {
      if (status === "connected") {
        e.preventDefault();
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("popstate", handlePopState);

    onDestroy(() => {

      unsubscribeRealtimeSocketState?.();
      realtimeSocketState.disconnect();

      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("popstate", handlePopState);

      unsubscribeSettings();
      unsubscribeSocketState();
      agentSocketState.disconnect();
    });
  }
</script>

<main class="h-screen flex flex-col bg-base-300">
  <Navbar gameId={info?.game_id} />
  {#if info !== null}
    <div class="flex min-h-0 grow gap-4 overflow-x-auto overflow-y-hidden p-4">
      <AgentColumn
        {agent}
        {avatars}
        {role}
        {profile}
        {request}
        {info}
        statuses={sidebarStatuses}
        {mediumResults}
        {divineResults}
        {executedAgents}
        {attackedAgents}
      />
      <TalkColumn
        header={$_("agent.talkHistory")}
        talks={talkHistory}
        {voteResults}
        agents={Object.keys(info?.status_map ?? {})}
      />
      {#key info.game_id}
        <GuideColumn
          isWolf={role === Role.WEREWOLF}
          {whisperHistory}
          agents={Object.keys(info?.status_map ?? {})}
        />
      {/key}
    </div>
    {#if !nightActionBlocked && (request === Request.TALK_PHASE_START || (deadline !== null && request !== null && [Request.TALK, Request.TALK_BROADCAST, Request.VOTE, Request.DIVINE, Request.GUARD, Request.ATTACK, Request.WHISPER].includes(request)))}
      <div class="relative z-50 flex-none">
        <ActionBar
          {setting}
          {request}
          {info}
          onSendMessage={handleSendMessage}
        />
      </div>
    {/if}
  {:else if settings?.display.largeScale}
    <div class="flex items-center justify-center h-full">
      <pre class="base-content text-9xl font-bold opacity-70 select-none">{$_(
          "agent.notConnected",
        )}</pre>
    </div>
  {:else}
    <div role="alert" class="alert m-4">
      <span class="text-lg font-bold">{$_("agent.notConnected")}</span>
    </div>
  {/if}
  <div aria-live="polite" aria-atomic="true">
    {#if activeAnnouncement}
      {#key activeAnnouncement}
        <PhaseOverlay
          announcement={activeAnnouncement}
          result={gameResult}
          {avatars}
          canDismiss={elapsedAnnouncement === activeAnnouncement}
          onadvance={() => { announcements = announcements.slice(1); }}
        />
      {/key}
    {/if}
  </div>
</main>
