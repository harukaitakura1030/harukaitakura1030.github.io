<script lang="ts">
  import { agentSettings } from "$lib/stores/agent-settings";

  const roles = [
    {
      name: "村人", icon: "👤", count: 2, team: "村人陣営",
      description: "特別な能力を持たない普通の村人です。他の人の発言や占い結果から人狼を推理し、議論や投票を通じて人狼の追放を目指しましょう。",
    },
    {
      name: "占い師", icon: "🔮", count: 1, team: "村人陣営",
      description: "夜に1人を占い、その人が人狼かどうかを知ることができます。占い結果を村人たちに伝え、人狼を見つけ出しましょう。狂人を占った場合は、人間と判定されます。",
    },
    {
      name: "人狼", icon: "🐺", count: 1, team: "人狼陣営",
      description: "夜に1人を選んで襲撃することができます。昼の議論では村人のふりをしたり、占い師を名乗ったりして、自分が追放されないようにしましょう。",
    },
    {
      name: "狂人", icon: "🤡", count: 1, team: "人狼陣営",
      description: "人間でありながら、人狼の勝利を目指す役職です。特別な能力はなく、誰が人狼なのかも分かりません。偽物の占い師を名乗ったり、議論を混乱させたりして、人狼を助けましょう。占い師に占われても、人間と判定されます。",
    },
  ];

  const glossary = [
    {
      term: "白（しろ）",
      meaning: "人狼ではないこと。または、人狼ではないと考えられている人のことです。狂人も占い結果では白になります。",
      example: "ミナトさんを占いました。結果は白でした。",
    },
    {
      term: "黒（くろ）",
      meaning: "人狼であること。または、人狼だと疑われている人のことです。",
      example: "ジョージさんに黒が出たので、今日はジョージさんに投票します。",
    },
    {
      term: "CO（カミングアウト）",
      meaning: "自分の役職を公表することです。",
      example: "占い師COします。リンさんは白でした。",
    },
    {
      term: "対抗（たいこう）",
      meaning: "自分と同じ役職を名乗っている別の参加者のことです。",
      example: "私が本物の占い師です。対抗のミナトさんは偽物です。",
    },
    {
      term: "真（しん）",
      meaning: "名乗っている役職が本物であることです。",
      example: "発言に矛盾がないので、リンさんが真の占い師だと思います。",
    },
    {
      term: "吊り（つり）",
      meaning: "投票によって参加者を追放することです。",
      example: "今日は黒が出たジョージさんを吊りたいです。",
    },
    {
      term: "噛み（かみ）",
      meaning: "人狼が夜に参加者を襲撃することです。",
      example: "昨夜は占い師が噛まれてしまいました。",
    },
    {
      term: "白っぽい・黒っぽい",
      meaning: "発言や行動から、村人らしい、または人狼らしいと感じることです。",
      example: "積極的に推理しているので、ミナトさんは白っぽいと思います。",
    },
    {
      term: "PP（パワープレイ）",
      meaning: "人狼陣営が投票の過半数を確保し、票を合わせて村人陣営の参加者を追放することです。例えば、人狼・狂人・村人が1人ずつ生き残っている場合、人狼と狂人が協力することで村人を追放できます。",
      example: "狂人COします。人狼さん、一緒に村人へ投票してPPしましょう。",
    },
  ];
</script>

{#snippet faction(team: string)}
  <span class="inline-flex items-center gap-1.5 font-bold">
    <span class="size-2.5 rounded-full {team === '村人陣営' ? 'bg-blue-500' : 'bg-red-500'}"></span>
    {team}
  </span>
{/snippet}

<div lang="ja" class="space-y-2 leading-relaxed {$agentSettings.display.largeScale ? 'text-xl' : 'text-base'}">
  <details open>
    <summary>🐺 人狼ゲームとは？</summary>
    <div class="space-y-2">
      <p>人狼ゲームは、村人陣営と人狼陣営に分かれて、会話や推理、嘘を駆使して勝利を目指すゲームです。</p>
      <p><strong>村人陣営</strong>は、村人の中に紛れ込んだ人狼を見つけ出しましょう。</p>
      <p><strong>人狼陣営</strong>は、正体を隠しながら村人たちを騙し、仲間の勝利を目指しましょう。</p>
      <p>自分の役職を正直に伝えることも、嘘をついて別の役職を名乗ることもできます。</p>
    </div>
  </details>

  <details>
    <summary>🕒 ゲームの流れ</summary>
    <div class="space-y-3">
      <ol class="space-y-3">
        <li><strong>☀️ 昼・議論</strong><p>参加者同士で会話を行います。発言や占い結果をもとに、誰が人狼なのかを推理しましょう。</p></li>
        <li><strong>🗳️ 投票・追放</strong><p>追放したい人を1人選んで投票します。最も多くの票を集めた人が村から追放されます。</p></li>
        <li><strong>🌙 夜・能力の使用</strong><p>人狼は襲撃する相手を選び、占い師は占う相手を選びます。</p></li>
        <li><strong>🌅 翌朝</strong><p>夜の結果が発表され、再び議論が始まります。</p></li>
      </ol>
      <p>どちらかの陣営が勝利条件を満たすまで、この流れを繰り返します。</p>
      <p>追放・襲撃された人は、その後の議論や投票に参加できません。ただし、自分の所属する陣営が勝利すれば、自分も勝利となります。</p>
    </div>
  </details>

  <details>
    <summary>🏆 勝利条件</summary>
    <div class="space-y-4">
      <div>
        {@render faction("村人陣営")}
        <p><strong>人狼をすべて追放すると勝利！</strong></p>
        <p>狂人が生き残っていても、人狼がいなくなれば村人陣営の勝利です。</p>
      </div>
      <div>
        {@render faction("人狼陣営")}
        <p><strong>生存している人狼の人数が、人狼以外の生存者の人数以上になると勝利！</strong></p>
        <p>例えば、人狼1人と村人1人が生き残っている場合は、人狼陣営の勝利です。</p>
      </div>
      <p>※ 狂人は人狼陣営ですが、勝利条件の人数判定では人間として数えられます。</p>
    </div>
  </details>

  <details>
    <summary>👥 村の内訳</summary>
    <div>
      <table class="w-full text-left">
        <thead><tr><th>役職</th><th>人数</th><th>所属陣営</th></tr></thead>
        <tbody>
          {#each roles as role}
            <tr class="border-t border-base-300">
              <th class="py-2" scope="row">{role.icon} {role.name}</th>
              <td>{role.count}人</td>
              <td>{@render faction(role.team)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </details>

  <details>
    <summary>🎭 役職説明</summary>
    <div class="space-y-4">
      {#each roles as role}
        <div>
          <h3 class="flex flex-wrap items-center gap-3 font-bold">
            {role.icon} {role.name} {@render faction(role.team)}
          </h3>
          <p>{role.description}</p>
        </div>
      {/each}
    </div>
  </details>

  <details>
    <summary>📚 用語集</summary>
    <div>
      <dl class="space-y-4">
        {#each glossary as entry}
          <div>
            <dt class="font-bold">{entry.term}</dt>
            <dd>
              <p>{entry.meaning}</p>
              <p class="mt-1 rounded-md bg-base-200 px-3 py-2">例「{entry.example}」</p>
            </dd>
          </div>
        {/each}
      </dl>
    </div>
  </details>
</div>

<style>
  details {
    background: var(--color-base-100);
    border-radius: 0.5rem;
  }

  summary {
    padding: 0.75rem 1rem;
    cursor: pointer;
    font-weight: 700;
    border-radius: inherit;
  }

  summary:hover {
    background: var(--color-base-300);
  }

  details > div {
    padding: 0 1rem 1rem;
  }
</style>
