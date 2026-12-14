<script lang="ts">
  import { agentSettings } from "$lib/stores/agent-settings";
  import type { VoteResult } from "$lib/utils/agent-votes";
  import { _ } from "svelte-i18n";

  let { result }: { result: VoteResult } = $props();
</script>

<section class="rounded-lg bg-base-100 p-4 {$agentSettings.display.largeScale ? 'text-xl' : 'text-base'}">
  <h3 class="text-center font-bold">
    <span aria-hidden="true">🗳️</span> {$_("agent.votes.title")}
  </h3>
  {#if result.votes.length}
    <table class="mt-3 w-full table-fixed text-center">
      <thead class="text-base-content/70">
        <tr>
          <th scope="col">{$_("displaySettings.fields.votes.voterName")}</th>
          <td class="w-8" aria-hidden="true"></td>
          <th scope="col">{$_("displaySettings.fields.votes.targetName")}</th>
        </tr>
      </thead>
      <tbody>
        {#each result.votes as vote}
          <tr class="border-t border-base-200">
            <td class="py-1 break-all">{vote.agent}</td>
            <td class="text-base-content/60" aria-hidden="true">→</td>
            <td class="py-1 break-all">{vote.target}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <h4 class="mt-3 border-t border-base-300 pt-3 font-bold">{$_("agent.votes.counts")}</h4>
    <ul class="mt-2 flex flex-wrap gap-2">
      {#each result.counts as [name, count]}
        <li class="rounded-md bg-base-200 px-3 py-1 break-all">
          {name} <strong>{$_("agent.votes.count", { values: { count } })}</strong>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="mt-3 text-center">{$_("agent.votes.empty")}</p>
  {/if}
  <p class="mt-3 rounded-md bg-error/10 p-2 text-center font-bold break-all">
    {result.executed
      ? $_("agent.votes.executed", { values: { name: result.executed } })
      : $_("agent.phases.noExile")}
  </p>
</section>
