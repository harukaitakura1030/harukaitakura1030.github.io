<script lang="ts">
  import { agentSettings } from "$lib/stores/agent-settings";
  import type { Talk } from "$lib/types/agent";
  import { _ } from "svelte-i18n";
  import GameGuide from "./GameGuide.svelte";
  import TalkColumn from "./TalkColumn.svelte";

  let { isWolf, whisperHistory, agents }: {
    isWolf: boolean;
    whisperHistory: Talk[];
    agents: string[];
  } = $props();

  let selected = $state<"guide" | "whispers">("guide");
  let showWhispers = $derived(isWolf && selected === "whispers");
</script>

<aside class="flex min-h-0 w-[600px] min-w-[340px] flex-col rounded-lg bg-base-200 p-4">
  {#if isWolf}
    <div class="flex gap-1 pb-2" role="group" aria-label="右側の表示切り替え">
      <button class="btn {$agentSettings.display.largeScale ? 'btn-lg' : 'btn-sm'}"
        class:btn-active={!showWhispers} aria-pressed={!showWhispers}
        onclick={() => selected = "guide"}>ゲーム説明</button>
      <button class="btn {$agentSettings.display.largeScale ? 'btn-lg' : 'btn-sm'}"
        class:btn-active={showWhispers} aria-pressed={showWhispers}
        onclick={() => selected = "whispers"}>{$_("agent.whisperHistory")}</button>
    </div>
  {:else}
    <h2 class="pb-2 font-bold {$agentSettings.display.largeScale ? 'text-3xl' : 'text-xl'}">ゲーム説明</h2>
  {/if}

  <div hidden={showWhispers} class="min-h-0 grow overflow-y-auto">
    <GameGuide />
  </div>
  {#if isWolf}
    <div hidden={!showWhispers} class="min-h-0 grow">
      {#if whisperHistory.length}
        <TalkColumn embedded header={$_("agent.whisperHistory")} talks={whisperHistory} {agents} />
      {:else}
        <p class="py-6 text-center text-base-content/70">まだ囁きはありません。</p>
      {/if}
    </div>
  {/if}
</aside>
