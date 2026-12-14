<script lang="ts">
  import { Status } from "$lib/constants/common";
  import { agentSettings } from "$lib/stores/agent-settings";
  import { Request, type Info, type Setting } from "$lib/types/agent";
  import type { AgentSettings } from "$lib/types/agent-settings";
  import { runes } from "runes2";
  import { onMount } from "svelte";
  import { _ } from "svelte-i18n";

  let {
    setting,
    request,
    info,
    onSendMessage,
  }: {
    setting: Setting | null;
    request: Request | null;
    info: Info | null;
    onSendMessage: (message: string) => void;
  } = $props();

  let message = $state("");
  let remainingLength = $state(0);
  let settings = $state<AgentSettings | undefined>(undefined);
  let input = $state<HTMLInputElement | null>(null);

  const isTargetSelectionMode = $derived(
    request !== null &&
      [Request.VOTE, Request.DIVINE, Request.GUARD, Request.ATTACK].includes(
        request as Request,
      ),
  );

  function calculateRemainingLength(currentMessage: string): number {
    if (!request || !setting) return 0;

    const config =
      request === Request.TALK || request === Request.TALK_PHASE_START || request === Request.TALK_BROADCAST
        ? setting.talk.max_length
        : request === Request.WHISPER
          ? setting.whisper.max_length
          : null;

    if (!config) return 0;

    let result = config.base_length ?? 0;
    result += info?.remain_length ?? 0;

    if (config.mention_length) {
      for (const agent in info?.status_map ?? {}) {
        if (currentMessage.indexOf("@" + agent) !== -1) {
          result += config.mention_length;
          result += runes("@" + agent).length;
          break;
        }
      }
    }

    if (config.per_talk) {
      result = Math.min(result, config.per_talk);
    }

    result -= runes(currentMessage).length;
    return result;
  }
  $effect(() => {
    remainingLength = calculateRemainingLength(message);
  });

  onMount(() => {
    const settingsUnsubscribe = agentSettings.subscribe((value) => {
      settings = value;
    });

    return () => {
      settingsUnsubscribe();
    };
  });

  function setMessage(value: string) {
    message = value;
    input?.focus();
  }

  function handleSubmit(event?: Event) {
    event?.preventDefault();

    if (!message.trim()) {
      return;
    }

    onSendMessage(message);
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Enter") {
      handleSubmit(event);
    }
  }

  function onUse(element: HTMLElement) {
    element.focus();
  }
</script>

{#snippet remainingTalks()}
  {#if !isTargetSelectionMode && info?.remain_count != null}
    <span class="shrink-0 font-bold" aria-live="polite">
      {$_("agent.remainingTalks", { values: { count: info.remain_count } })}
    </span>
  {/if}
{/snippet}

<form
  class="flex-none bg-base-200"
  data-sveltekit-keepfocus
  onsubmit={handleSubmit}
>
  {#if settings?.display.largeScale}
    <div class="flex gap-2 items-center px-4 pt-4 pb-4 overflow-x-auto">
      {@render remainingTalks()}
      <span
        class="bg-primary text-primary-content w-full py-2 text-3xl font-bold text-nowrap text-center"
      >
        {isTargetSelectionMode
          ? `${$_(`game.request.${request}`)}${$_("agent.selectTarget")}`
          : `${$_(`game.request.${request}`)}${$_("agent.enterContent")}`}
      </span>
    </div>
    <div class="flex gap-2 items-center px-4 pt-2 pb-4 overflow-x-auto">
      {#if isTargetSelectionMode}
        {#each Object.entries(info?.status_map ?? {}) as [key, value]}
          {#if value === Status.ALIVE && key !== info?.agent}
            <button class="btn btn-xl" onclick={() => setMessage(key)}>
              {key}
            </button>
          {/if}
        {/each}
      {:else}
        {#if (info?.remain_skip ?? 0) > 0}
          <button
            class="btn btn-xl"
            onclick={() => setMessage("Skip")}
            aria-label="Skip"
          >
            <iconify-icon icon="mdi:arrow-u-down-right-bold"></iconify-icon>
            SKIP
          </button>
        {/if}
        <button
          class="btn btn-xl"
          onclick={() => setMessage("Over")}
          aria-label="Over"
        >
          <iconify-icon icon="mdi:skip-forward"></iconify-icon>
          OVER
        </button>
      {/if}
      <input
        type="text"
        class="input input-xl min-w-64 flex-1"
        bind:value={message}
        list="suggests"
        onkeydown={onKeydown}
        use:onUse
        bind:this={input}
      />
      <datalist id="suggests">
        {#if isTargetSelectionMode}
          {#each Object.entries(info?.status_map ?? {}) as [key, value]}
            {#if value === Status.ALIVE && key !== info?.agent}
              <option value={key}></option>
            {/if}
          {/each}
        {:else}
          {#if (info?.remain_skip ?? 0) > 0}
            <option value="Skip"></option>
          {/if}
          <option value="Over"></option>
        {/if}
      </datalist>
      {#if remainingLength >= 0}
        <pre class="text-2xl">{$_("agent.remainingChars", {
            values: { count: remainingLength },
          })}</pre>
      {:else}
        <pre class="text-2xl bg-error text-error-content">{$_(
            "agent.exceededChars",
            { values: { count: remainingLength * -1 } },
          )}</pre>
      {/if}
      <button
        type="button"
        class="btn btn-xl"
        onclick={() => handleSubmit()}
        aria-label="Send"
      >
        <iconify-icon icon="mdi:send"></iconify-icon>
        {$_("agent.send")}
      </button>
    </div>
  {:else}
    <div class="flex gap-2 items-center p-4 overflow-x-auto">
      {@render remainingTalks()}
      {#if isTargetSelectionMode}
        <span
          class="bg-primary text-primary-content text-lg font-bold text-nowrap"
        >
          {$_(`game.request.${request}`)}{$_("agent.selectTarget")}
        </span>
        {#each Object.entries(info?.status_map ?? {}) as [key, value]}
          {#if value === Status.ALIVE && key !== info?.agent}
            <button class="btn" onclick={() => setMessage(key)}>
              {key}
            </button>
          {/if}
        {/each}
      {:else}
        <span
          class="bg-primary text-primary-content text-lg font-bold text-nowrap"
        >
          {$_(`game.request.${request}`)}{$_("agent.enterContent")}
        </span>
        {#if (info?.remain_skip ?? 0) > 0}
          <button
            class="btn"
            onclick={() => setMessage("Skip")}
            aria-label="Skip"
          >
            <iconify-icon icon="mdi:arrow-u-down-right-bold"></iconify-icon>
            SKIP
          </button>
        {/if}
        <button
          class="btn"
          onclick={() => setMessage("Over")}
          aria-label="Over"
        >
          <iconify-icon icon="mdi:skip-forward"></iconify-icon>
          OVER
        </button>
      {/if}
      <input
        type="text"
        class="input min-w-64 flex-1"
        bind:value={message}
        list="suggests"
        onkeydown={onKeydown}
        use:onUse
        bind:this={input}
      />
      <datalist id="suggests">
        {#if isTargetSelectionMode}
          {#each Object.entries(info?.status_map ?? {}) as [key, value]}
            {#if value === Status.ALIVE && key !== info?.agent}
              <option value={key}></option>
            {/if}
          {/each}
        {:else}
          {#if (info?.remain_skip ?? 0) > 0}
            <option value="Skip"></option>
          {/if}
          <option value="Over"></option>
        {/if}
      </datalist>
      {#if remainingLength >= 0}
        <pre class="text-md">{$_("agent.remainingChars", {
            values: { count: remainingLength },
          })}</pre>
      {:else}
        <pre class="text-md bg-error text-error-content">{$_(
            "agent.exceededChars",
            { values: { count: remainingLength * -1 } },
          )}</pre>
      {/if}
      <button
        type="button"
        class="btn"
        onclick={() => handleSubmit()}
        aria-label="Send"
      >
        <iconify-icon icon="mdi:send"></iconify-icon>
        {$_("agent.send")}
      </button>
    </div>
  {/if}
</form>
