<script lang="ts">
  import AgentFace from "./AgentFace.svelte";
  import type { Agent } from "$lib/types/realtime";
  import type { GameResult, PhaseAnnouncement } from "$lib/utils/agent-phases";
  import { _ } from "svelte-i18n";

  let {
    announcement,
    result,
    avatars,
    onadvance,
    canDismiss,
  }: {
    announcement: PhaseAnnouncement;
    result?: GameResult;
    avatars: ReadonlyMap<string, Pick<Agent, "idx" | "avatar">>;
    canDismiss: boolean;
    onadvance: () => void;
  } = $props();

  const tones = {
    discussionStart: "day",
    discussionEnd: "day",
    voteStart: "vote",
    waitForVote: "vote",
    waitForOthers: "vote",
    voteEnd: "vote",
    nightStart: "night",
    nightEnd: "night",
    gameEnd: "result",
  } as const;

</script>

{#snippet portrait(name: string, label?: string)}
  <li class="portrait">
    <div class="face">
      <AgentFace {name} avatar={avatars.get(name)} />
      {#if label}<span class="stamp">{label}</span>{/if}
    </div>
    <span class="character-name">{name}</span>
  </li>
{/snippet}

<div class="phase-overlay" data-tone={tones[announcement.kind]}>
  <section class="phase-card">
    {#if announcement.kind === "gameEnd"}
      <button class="close" disabled={!canDismiss} type="button" aria-label={$_("agent.phases.dismiss")} onclick={onadvance}>
        <span aria-hidden="true">×</span>
      </button>
    {/if}
    <p class="day">{$_("agent.phases.day", { values: { day: announcement.day } })}</p>
    <h2>{$_(`agent.phases.${announcement.kind}`)}</h2>

    {#if announcement.kind === "voteEnd" || announcement.kind === "nightEnd"}
      {#if announcement.outcome?.target}
        <ul class="portraits">
          {@render portrait(announcement.outcome.target, $_(announcement.kind === "voteEnd" ? "agent.phases.exiled" : "agent.phases.attacked"))}
        </ul>
      {:else if announcement.outcome}
        <p class="result">{$_(announcement.kind === "voteEnd" ? "agent.phases.noExile" : "agent.phases.noVictim")}</p>
      {/if}
    {:else if announcement.kind === "gameEnd"}
      <p class="result">
        {#if !result}
          {$_("agent.phases.resultPending")}
        {:else if result.winner}
          {$_("agent.phases.victory", { values: { team: $_(`game.teams.${result.winner}`) } })}
        {:else}
          {$_("agent.phases.noWinner")}
        {/if}
      </p>
      {#if result?.winner && result.winners.length}
        <ul class="portraits winners">
          {#each result.winners as name (name)}
            {@render portrait(name)}
          {/each}
        </ul>
      {/if}
    {/if}
  </section>
</div>

<style>
  .phase-overlay {
    --accent: #ffd693;
    position: fixed;
    z-index: 40;
    inset: 0;
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    place-items: center;
    padding: 1rem;
    background: radial-gradient(ellipse, rgb(4 8 18 / 0.72), rgb(4 8 18 / 0.24));
    pointer-events: none;
    animation: fade-in 180ms ease-out both;
  }

  .phase-overlay[data-tone="vote"] { --accent: #ffaaa5; }
  .phase-overlay[data-tone="night"] { --accent: #b8c7ff; }
  .phase-overlay[data-tone="result"] { --accent: #ffe39d; }

  .phase-card {
    position: relative;
    width: min(100%, 38rem);
    max-height: 100%;
    min-height: 0;
    overflow-y: auto;
    padding: clamp(1.25rem, 4vmin, 2.5rem);
    border: 1px solid color-mix(in srgb, var(--accent) 40%, #172339);
    border-block-start: 3px solid var(--accent);
    border-radius: 1rem;
    background: linear-gradient(155deg, #17253b, #101827 75%);
    box-shadow: 0 1rem 4rem rgb(0 0 0 / 0.5);
    color: #f8fafc;
    text-align: center;
    animation: card-in 260ms cubic-bezier(0.2, 0.75, 0.3, 1) both;
  }

  .phase-overlay[data-tone="result"] .phase-card { pointer-events: auto; }

  .close {
    position: absolute;
    inset-block-start: 0.5rem;
    inset-inline-end: 0.5rem;
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 50%;
    color: #e0e7ef;
    font-size: 1.5rem;
    cursor: pointer;
  }

  .close:hover, .close:focus-visible { background: #344258; }

  .day {
    color: var(--accent);
    font-size: clamp(1rem, 2.8vmin, 1.3rem);
    font-weight: 700;
  }

  h2 {
    margin-top: 0.25rem;
    font-size: clamp(1.6rem, 6vmin, 3.25rem);
    font-weight: 800;
    line-height: 1.2;
  }

  .result {
    margin-top: 0.85rem;
    color: var(--accent);
    font-size: clamp(1rem, 3.8vmin, 1.5rem);
    font-weight: 700;
  }

  .portraits {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 1rem 0.625rem;
    margin-top: 1rem;
    padding: 0;
    list-style: none;
  }

  .portrait {
    width: 7rem;
    display: grid;
    justify-items: center;
    align-content: start;
    gap: 0.5rem;
    min-width: 0;
  }

  .winners .portrait { width: clamp(4.25rem, 15vmin, 6rem); }

  .face {
    position: relative;
    width: clamp(4.5rem, 19vmin, 7rem);
    aspect-ratio: 1;
  }

  .winners .face { width: clamp(3.15rem, 12vmin, 4.75rem); }

  .stamp {
    position: absolute;
    inset: auto -0.2rem 12%;
    padding: 0.12rem 0.2rem;
    border: 2px solid #ffd1ce;
    border-radius: 0.3rem;
    background: #951f34;
    color: #fff;
    font-weight: 800;
    transform: rotate(-9deg);
    animation: stamp-in 220ms 160ms ease-out both;
  }

  .character-name {
    max-width: 100%;
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  @keyframes fade-in {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  @keyframes card-in {
    from { opacity: 0; transform: translateY(0.8rem) scale(0.97); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }

  @keyframes stamp-in {
    from { opacity: 0; transform: rotate(-9deg) scale(1.4); }
    to { opacity: 1; transform: rotate(-9deg) scale(1); }
  }

  @media (prefers-reduced-motion: reduce) {
    .phase-overlay, .phase-card, .stamp { animation: none; }
  }
</style>
