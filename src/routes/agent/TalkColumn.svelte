<script lang="ts">
  import { agentSettings } from "$lib/stores/agent-settings";
  import { type Talk } from "$lib/types/agent";
  import type { VoteResult } from "$lib/utils/agent-votes";
  import ChatBubble from "./ChatBubble.svelte";
  import VoteSummary from "./VoteSummary.svelte";

  let { header, talks, agents, voteResults, embedded = false }: {
    header: string;
    talks: Talk[];
    agents: string[];
    voteResults?: ReadonlyMap<number, VoteResult>;
    embedded?: boolean;
  } = $props();

  let days = $derived.by(() => {
    const available = new Set(talks.map(talk => talk.day));
    for (const day of voteResults?.keys() ?? []) available.add(day);
    return [...available].sort((a, b) => b - a);
  });
  let selectedDay = $state<number>();
  let day = $derived(selectedDay !== undefined && days.includes(selectedDay) ? selectedDay : days[0]);
  let result = $derived(voteResults?.get(day));
  let history = $state<HTMLDivElement>();
  let summary = $state<HTMLDivElement>();
  let lastShownDay = -1;

  $effect(() => {
    if (summary && history && day === days[0] && day > lastShownDay) {
      history.scrollTop = summary.offsetTop;
      lastShownDay = day;
    }
  });
</script>

<section class="flex min-h-0 flex-col {embedded ? 'h-full' : 'w-[600px] min-w-[360px] rounded-lg bg-base-200 p-4'}">
  <header class="flex items-center gap-3 pb-2">
    <h2 class:sr-only={embedded} class="shrink-0 font-bold {$agentSettings.display.largeScale ? 'text-3xl' : 'text-xl'}">{header}</h2>
    <div class="flex gap-1 overflow-x-auto" role="group" aria-label={header}>
      {#each days as option (option)}
        <button class="btn btn-sm shrink-0" class:btn-active={day === option}
          aria-pressed={day === option} onclick={() => selectedDay = option}>
          {option}日目
        </button>
      {/each}
    </div>
  </header>
  {#key day}
    <div bind:this={history} class="relative min-h-0 grow overflow-y-auto pr-4">
      {#each talks.filter((talk) => talk.day === day) as talk}
        <ChatBubble {talk} {agents} />
      {/each}
      {#if result}
        <div bind:this={summary} class="pt-3">
          <VoteSummary {result} />
        </div>
      {/if}
    </div>
  {/key}
</section>
