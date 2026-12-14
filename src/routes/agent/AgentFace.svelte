<script lang="ts">
  import { base } from "$app/paths";
  import { DefaultProfileAvatars } from "$lib/types/agent";
  import type { Agent } from "$lib/types/realtime";

  let { name, avatar }: { name: string; avatar?: Pick<Agent, "idx" | "avatar"> } = $props();
  let fallback = $derived(fallbackAvatar(name, avatar?.idx));
  let src = $derived(avatar?.avatar || fallback);

  function fallbackAvatar(name: string, idx?: number): string | undefined {
    if (Object.hasOwn(DefaultProfileAvatars, name)) {
      return `${base}${DefaultProfileAvatars[name]}`;
    }

    const numericName = name.match(/^(?:Agent\[(\d+)\]|(\d+))$/);
    const avatarIdx = idx ?? Number(numericName?.[1] ?? numericName?.[2]);
    if (avatarIdx >= 1 && avatarIdx <= 13) {
      return `${base}/images/male/${String(avatarIdx).padStart(2, "0")}.png`;
    }
  }
</script>

<span class="avatar-frame" aria-hidden="true">
  <span class="silhouette" aria-hidden="true"></span>
  {#if src}
    {#key src}
      <img
        {src}
        alt=""
        onerror={(event) => {
          const img = event.currentTarget;
          if (fallback && img.getAttribute("src") !== fallback) {
            img.setAttribute("src", fallback);
          } else {
            img.setAttribute("style", "display: none");
          }
        }}
      />
    {/key}
  {/if}
</span>

<style>
  .avatar-frame { position: relative; display: block; width: 100%; height: 100%; }
  img, .silhouette {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 2px solid var(--accent, transparent);
    border-radius: 50%;
    background: #303b4d;
    object-fit: cover;
  }

  .silhouette {
    background:
      radial-gradient(circle, #aab6c8 98%, transparent) 50% 24% / 31% 31% no-repeat,
      radial-gradient(ellipse, #aab6c8 98%, transparent) 50% 125% / 74% 58% no-repeat,
      #303b4d;
  }


</style>
