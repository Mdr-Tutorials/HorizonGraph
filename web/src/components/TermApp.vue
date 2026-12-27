<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { ArrowUpRight, ChevronDown, ChevronUp, GitBranch } from "lucide-vue-next";
import { ABSTRACTION_LEVEL_LABELS, RELATION_GROUP_LABELS } from "../generated/contracts.gen";
import { getNode, resolveRedirect, getRelations, getEcoChains, getDomainChains, findPath, type NodeView, type EcoLabel, type PathHop, type Row } from "../lib/graph";
import { search, type Hit } from "../lib/search";
import { loadDesc } from "../lib/l2";
import { renderMarkdown } from "../lib/markdown";
import { TXT } from "../lib/ui";

const B = import.meta.env.BASE_URL;
const id = ref("");
const node = ref<NodeView | null>(null);
const rows = ref<Row[]>([]);
const ecoChains = ref<EcoLabel[][]>([]);
const domChains = ref<EcoLabel[][]>([]);
const desc = ref("");
const renderedDesc = computed(() => desc.value ? renderMarkdown(desc.value) : "");
const missing = ref(false);
const loading = ref(true);
const expanded = ref(false);
const loadError = ref("");
const descError = ref(false);
let requestId = 0;

// 轻量最短路径探索状态（A -> B）
const pathOpen = ref(false);
const pathQuery = ref("");
const pathHits = ref<Hit[]>([]);
const pathTarget = ref<Hit | null>(null);
const pathHops = ref<PathHop[]>([]);
const pathSearched = ref(false);
const pathLoading = ref(false);
let pathSearchSeq = 0;

let initialTitle = "";

function currentId(): string {
  if (typeof location === "undefined") return "";
  const m = location.pathname.match(/\/term\/([^/]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

const active = computed(() => !!id.value || (loading.value && !!currentId()));

function resetPath() {
  pathOpen.value = false;
  pathQuery.value = "";
  pathHits.value = [];
  pathTarget.value = null;
  pathHops.value = [];
  pathSearched.value = false;
  pathLoading.value = false;
}

async function show(tid: string) {
  const request = ++requestId;
  loading.value = true;
  id.value = tid;
  node.value = null;
  rows.value = [];
  ecoChains.value = [];
  domChains.value = [];
  desc.value = "";
  loadError.value = "";
  descError.value = false;
  expanded.value = false;
  resetPath();
  if (!tid) {
    missing.value = true;
    loading.value = false;
    return;
  }
  try {
    const [nextNode, nextRows, nextChains, nextDoms] = await Promise.all([
      getNode(tid), getRelations(tid), getEcoChains(tid), getDomainChains(tid),
    ]);
    if (request !== requestId || id.value !== tid) return;
    if (!nextNode) {
      const target = await resolveRedirect(tid);
      if (request !== requestId || id.value !== tid) return;
      if (target) {
        history.replaceState(null, "", `${B}term/${target}`);
        return show(target);
      }
    }
    missing.value = nextNode === null;
    node.value = nextNode;
    rows.value = nextRows;
    ecoChains.value = nextChains;
    domChains.value = nextDoms;
    loading.value = false;
    if (nextNode) {
      document.title = `${nextNode.primary} · HorizonGraph`;
      scrollTo(0, 0);
      try {
        const nextDesc = await loadDesc(tid);
        if (request === requestId && id.value === tid) desc.value = nextDesc;
      } catch {
        if (request === requestId && id.value === tid) descError.value = true;
      }
    }
  } catch {
    if (request !== requestId || id.value !== tid) return;
    loading.value = false;
    missing.value = false;
    loadError.value = "词条暂时无法加载，请检查网络连接或重新打开页面。";
  }
}

async function onPathInput() {
  const seq = ++pathSearchSeq;
  pathTarget.value = null;
  pathHops.value = [];
  pathSearched.value = false;
  const q = pathQuery.value.trim();
  if (!q) { pathHits.value = []; return; }
  try {
    const res = await search(q);
    if (seq === pathSearchSeq) pathHits.value = res.terms.filter((h) => h.id !== id.value).slice(0, 6);
  } catch {
    if (seq === pathSearchSeq) pathHits.value = [];
  }
}

async function selectPathTarget(hit: Hit) {
  pathTarget.value = hit;
  pathQuery.value = hit.primary;
  pathHits.value = [];
  pathLoading.value = true;
  pathSearched.value = false;
  try {
    pathHops.value = await findPath(id.value, hit.id);
  } catch {
    pathHops.value = [];
  } finally {
    pathLoading.value = false;
    pathSearched.value = true;
  }
}

function navigate(tid: string, updateHistory = false) {
  const slot = document.getElementById("hg-static-slot");
  if (tid) {
    if (slot) slot.style.display = "none";
    if (updateHistory) history.pushState(null, "", `${B}term/${tid}`);
    show(tid);
  } else {
    requestId++;
    if (slot) slot.style.display = "";
    id.value = "";
    node.value = null;
    rows.value = [];
    ecoChains.value = [];
    domChains.value = [];
    desc.value = "";
    loadError.value = "";
    descError.value = false;
    missing.value = false;
    loading.value = false;
    resetPath();
    if (initialTitle) document.title = initialTitle;
  }
}

function onClick(e: MouseEvent) {
  if (e.defaultPrevented) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  const a = (e.target as HTMLElement).closest("a");
  if (!a) return;
  if (!a.hasAttribute("href") || a.hasAttribute("download") || (a.target && a.target !== "_self")) return;
  let url: URL;
  try { url = new URL(a.href, location.href); } catch { return; }
  const prefix = `${B}term/`;
  if (url.origin !== location.origin || url.search || url.hash || !url.pathname.startsWith(prefix)) return;
  const p = url.pathname.slice(prefix.length);
  if (!/^[^/]+\/?$/.test(p)) return;
  let tid: string;
  try { tid = decodeURIComponent(p.replace(/\/$/, "")); } catch { return; }
  e.preventDefault();
  navigate(tid, true);
}

function onPop() { navigate(currentId(), false); }
function onCustomNav(e: Event) {
  const tid = (e as CustomEvent).detail?.id;
  if (tid) navigate(tid, true);
}

onMounted(() => {
  initialTitle = document.title;
  const tid = currentId();
  if (tid) navigate(tid, false);
  else loading.value = false;
  addEventListener("popstate", onPop);
  document.addEventListener("click", onClick);
  addEventListener("hg-term-nav", onCustomNav as EventListener);
});

onUnmounted(() => {
  requestId++;
  removeEventListener("popstate", onPop);
  document.removeEventListener("click", onClick);
  removeEventListener("hg-term-nav", onCustomNav as EventListener);
});

function href(en: Row["entry"]) {
  return `${B}${en.kind === 0 ? "cat" : "term"}/${en.id}`;
}
const ecoRows = computed(() =>
  ecoChains.value.map((chain, ci) => ({ chain, key: ci }))
);
const domRows = computed(() =>
  domChains.value.map((chain, ci) => ({ chain, key: ci }))
);
const navRows = computed(() => rows.value.filter((r) => r.label === "属于" || r.label === "父分类"));
const verRows = computed(() => rows.value.filter((r) => r.label === "版本"));
const kinRows = computed(() => rows.value.filter((r) => (r.label === "包含" || r.label === "子分类") && r.entry.kind === 0));
const relRows = computed(
  () => rows.value.filter((r) => !navRows.value.includes(r) && !verRows.value.includes(r) && !kinRows.value.includes(r))
);

const GROUP_ORDER = ["lineage", "learning", "stack", "taxonomy", "usage", "comparison", "industry"];
const groupedRelRows = computed(() => {
  const src = expanded.value ? relRows.value : relRows.value.slice(0, 32);
  const buckets = new Map<string, Row[]>();
  for (const r of src) {
    const g = r.group || "usage";
    if (!buckets.has(g)) buckets.set(g, []);
    buckets.get(g)!.push(r);
  }
  return GROUP_ORDER.filter((g) => buckets.has(g)).map((g) => ({
    key: g,
    title: RELATION_GROUP_LABELS[g]?.zh ?? g,
    rows: buckets.get(g)!,
  }));
});

function toggle() { expanded.value = !expanded.value; }

const POPULAR_BANDS: [number, string][] = [
  [81, "极高知名度"],
  [61, "高知名度"],
  [41, "中知名度"],
  [1, "低知名度"],
];
const popularBand = computed(() => {
  const p = node.value?.popular ?? 0;
  if (!p) return "";
  return POPULAR_BANDS.find(([min]) => p >= min)![1];
});
const levelText = computed(() => {
  const lv = node.value?.level;
  return lv ? (ABSTRACTION_LEVEL_LABELS[lv] ?? lv) : "";
});
const releaseYear = computed(() => node.value?.first ? node.value.first.slice(0, 4) : "");
</script>

<template>
  <div v-if="active">
    <p v-if="loading" class="font-mono text-sm text-ink-3 py-24 text-center">loading</p>
    <div v-else-if="loadError" class="py-24 text-center">
      <p class="text-sm text-ink-3">{{ loadError }}</p>
      <button @click="show(id)" class="mt-2 text-sm text-accent hover:underline cursor-pointer bg-transparent border-0">重试</button>
    </div>
    <div v-else-if="missing" class="py-24 text-center">
      <p class="font-mono text-ink-2">{{ id || "404" }}</p>
      <p class="mt-2 text-sm text-ink-3">未找到词条 · <a :href="B" class="text-accent hover:underline">返回首页</a></p>
    </div>
    <article v-else-if="node">
      <header>
        <h1 class="text-2xl font-semibold flex items-baseline gap-3 flex-wrap">
          <span class="font-term" :class="TXT[node.realm] ?? TXT.technical">{{ node.primary }}</span>
          <span v-if="node.secondary" class="font-term text-base font-normal text-secondary-name">{{ node.secondary }}</span>
          <a
            v-if="node.official"
            :href="node.official"
            target="_blank"
            rel="noopener"
            class="inline-flex items-center text-accent hover:underline no-underline"
          >
            <ArrowUpRight :size="15" class="translate-y-0.5" />
          </a>
        </h1>
        <p class="mt-2 text-sm text-ink-3 flex items-baseline gap-4 flex-wrap">
          <span v-if="levelText" class="text-ink-2">{{ levelText }}</span>
          <span v-if="releaseYear" class="font-mono text-xs">{{ releaseYear }}</span>
          <span v-if="popularBand" class="inline-flex items-baseline gap-1.5">
            <span class="font-mono text-sm text-ink-2">{{ node.popular }}</span>
            <span>{{ popularBand }}</span>
          </span>
          <span v-if="node.aliases.length" class="group relative inline-flex items-baseline gap-1.5">
            <span class="font-mono text-xs">{{ node.aliases.length }}</span>
            <span class="cursor-default">别名</span>
            <span
              class="pointer-events-none absolute left-0 top-full z-10 mt-1 hidden w-max max-w-[70vw] rounded border border-line bg-page px-2.5 py-1.5 text-sm text-ink-2 shadow-lg group-hover:block"
            >{{ node.aliases.join(" · ") }}</span>
          </span>
        </p>
      </header>
      <p class="mt-5 leading-7">{{ node.summary }}</p>

      <section class="mt-8 grid gap-x-10 gap-y-7 md:grid-cols-2 xl:grid-cols-3">
        <div v-if="node.kind === 1 && navRows.length">
          <h2 class="text-sm font-semibold text-ink-2">属于</h2>
          <ul class="mt-2">
            <li v-for="r in navRows" :key="r.entry.id" class="py-1">
              <a :href="href(r.entry)" class="w-fit hover:underline no-underline">
                <span class="font-term font-medium text-realm-concept">{{ r.entry.primary }}</span>
                <span v-if="r.entry.secondary" class="font-term text-sm text-secondary-name">{{ r.entry.secondary }}</span>
              </a>
            </li>
          </ul>
        </div>
        <div v-if="verRows.length">
          <h2 class="text-sm font-semibold text-ink-2">
            版本<span class="font-mono text-xs font-normal text-ink-3 ml-2">{{ verRows.length }}</span>
          </h2>
          <ul class="mt-2">
            <li v-for="r in verRows" :key="r.entry.id" class="py-1">
              <a v-if="r.entry.id !== id" :href="href(r.entry)" class="w-fit hover:underline no-underline">
                <span class="font-term font-medium" :class="TXT[r.entry.realm] ?? TXT.technical">{{ r.entry.primary }}</span>
                <span v-if="r.entry.secondary" class="font-term text-sm text-secondary-name">{{ r.entry.secondary }}</span>
              </a>
              <span v-else class="w-fit">
                <span class="font-term font-medium" :class="TXT[r.entry.realm] ?? TXT.technical">{{ r.entry.primary }}</span>
                <span v-if="r.entry.secondary" class="font-term text-sm text-secondary-name">{{ r.entry.secondary }}</span>
              </span>
            </li>
          </ul>
        </div>
        <div v-if="kinRows.length">
          <h2 class="text-sm font-semibold text-ink-2">
            子分类<span class="font-mono text-xs font-normal text-ink-3 ml-2">{{ kinRows.length }}</span>
          </h2>
          <ul class="mt-2">
            <li v-for="r in kinRows" :key="r.entry.id" class="py-1">
              <a :href="href(r.entry)" class="w-fit hover:underline no-underline">
                <span class="font-term font-medium text-realm-concept">{{ r.entry.primary }}</span>
                <span v-if="r.entry.secondary" class="font-term text-sm text-secondary-name">{{ r.entry.secondary }}</span>
              </a>
            </li>
          </ul>
        </div>
        <div v-if="domRows.length">
          <h2 class="text-sm font-semibold text-ink-2">
            学科领域<span class="font-mono text-xs font-normal text-ink-3 ml-2">{{ domChains.length }}</span>
          </h2>
          <ul class="mt-2">
            <li v-for="c in domRows" :key="c.key" class="py-1">
              <template v-for="(v, vi) in c.chain" :key="v.value">
                <a :href="`${B}domain/${v.value}`" class="font-term font-medium text-realm-concept w-fit hover:underline no-underline whitespace-nowrap">{{ v.zh }}</a>
                <span v-if="vi < c.chain.length - 1" class="text-ink-3">&nbsp;→&nbsp;</span>
              </template>
            </li>
          </ul>
        </div>
        <div v-if="ecoRows.length">
          <h2 class="text-sm font-semibold text-ink-2">
            生态<span class="font-mono text-xs font-normal text-ink-3 ml-2">{{ ecoChains.length }}</span>
          </h2>
          <ul class="mt-2">
            <li v-for="c in ecoRows" :key="c.key" class="py-1">
              <template v-for="(v, vi) in c.chain" :key="v.value">
                <a :href="`${B}eco/${v.value}`" class="font-term font-medium text-realm-tech w-fit hover:underline no-underline whitespace-nowrap">{{ v.zh }}</a>
                <span v-if="vi < c.chain.length - 1" class="text-ink-3">&nbsp;→&nbsp;</span>
              </template>
            </li>
          </ul>
        </div>
      </section>

      <section v-if="relRows.length" class="mt-8">
        <div class="flex items-baseline justify-between gap-4 flex-wrap">
          <h2 class="text-sm font-semibold text-ink-2">
            关系<span class="font-mono text-xs font-normal text-ink-3 ml-2">{{ relRows.length }}</span>
          </h2>
          <button
            v-if="node.kind === 1"
            @click="pathOpen = !pathOpen"
            class="inline-flex items-center gap-1.5 text-xs text-ink-3 hover:text-ink-2 cursor-pointer bg-transparent border-0 p-0"
          >
            <GitBranch :size="13" />
            <span>{{ pathOpen ? "收起路径探索" : "探索关联路径" }}</span>
          </button>
        </div>

        <div v-if="pathOpen" class="mt-3 pb-4 border-b border-line">
          <div class="flex items-baseline gap-2 flex-wrap max-w-lg">
            <span class="text-xs text-ink-3 shrink-0">{{ node.primary }} →</span>
            <input
              v-model="pathQuery"
              @input="onPathInput"
              placeholder="输入目标词条名称（如 Rust、HTTP、Transformer）"
              class="flex-1 min-w-[200px] bg-transparent border-0 border-b border-line text-sm py-1 outline-none text-ink placeholder:text-ink-3"
            />
          </div>
          <div v-if="pathHits.length" class="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            <button
              v-for="h in pathHits"
              :key="h.id"
              @click="selectPathTarget(h)"
              class="text-sm text-left cursor-pointer bg-transparent border-0 p-0 hover:underline"
            >
              <span class="font-term font-medium" :class="TXT[h.realm] ?? TXT.technical">{{ h.primary }}</span>
              <span v-if="h.secondary" class="font-term text-xs text-secondary-name ml-1">{{ h.secondary }}</span>
            </button>
          </div>
          <p v-if="pathLoading" class="mt-2 text-xs text-ink-3">正在计算最短拓扑路径…</p>
          <ol v-else-if="pathHops.length" class="mt-3 space-y-1.5 text-sm">
            <li v-for="(hop, hi) in pathHops" :key="hi" class="flex flex-col">
              <div class="flex items-baseline gap-2 flex-wrap">
                <span class="font-mono text-xs text-ink-3">{{ hi + 1 }}.</span>
                <span class="text-xs text-ink-3">{{ hop.label }}</span>
                <a :href="href(hop.entry)" class="hover:underline no-underline">
                  <span class="font-term font-medium" :class="TXT[hop.entry.realm] ?? TXT.technical">{{ hop.entry.primary }}</span>
                  <span v-if="hop.entry.secondary" class="font-term text-xs text-secondary-name ml-1">{{ hop.entry.secondary }}</span>
                </a>
              </div>
              <p v-if="hop.context" class="ml-5 text-xs text-ink-3">{{ hop.context }}</p>
            </li>
          </ol>
          <p v-else-if="pathSearched && pathTarget" class="mt-2 text-xs text-ink-3">
            8 跳内未找到 {{ node.primary }} 与 {{ pathTarget.primary }} 的直接语义路径。
          </p>
        </div>

        <div v-for="grp in groupedRelRows" :key="grp.key" class="mt-5">
          <h3 class="text-xs font-semibold text-ink-3">{{ grp.title }}</h3>
          <ul class="mt-1.5 space-y-1">
            <li v-for="r in grp.rows" :key="r.label + r.entry.id" class="py-0.5">
              <div class="flex items-baseline gap-3 flex-wrap">
                <span class="w-16 shrink-0 text-sm text-ink-3">{{ r.label }}</span>
                <a :href="href(r.entry)" class="inline-flex items-baseline gap-2 w-fit hover:underline no-underline">
                  <span class="font-term font-medium" :class="TXT[r.entry.realm] ?? TXT.technical">{{ r.entry.primary }}</span>
                  <span v-if="r.entry.secondary" class="font-term text-sm text-secondary-name">{{ r.entry.secondary }}</span>
                </a>
                <span v-if="r.context" class="text-xs text-ink-3 leading-5">{{ r.context }}</span>
              </div>
            </li>
          </ul>
        </div>

        <button
          v-if="relRows.length > 32"
          @click="toggle()"
          class="mt-3 inline-flex items-center gap-1 text-xs text-ink-3 hover:text-ink-2 cursor-pointer bg-transparent border-0 p-0"
        >
          {{ expanded ? "收起" : `展开全部 ${relRows.length}` }}
          <component :is="expanded ? ChevronUp : ChevronDown" :size="12" />
        </button>
      </section>

      <div v-if="desc" class="term-description mt-10 pt-6 border-t border-line text-sm leading-7 text-ink-2" v-html="renderedDesc"></div>
      <p v-else-if="descError" class="mt-10 text-sm text-ink-3">词条说明暂时无法加载。</p>
    </article>
  </div>
</template>
