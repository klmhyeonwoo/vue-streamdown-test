<script setup lang="ts">
import { ref, onUnmounted } from 'vue'
import { Streamdown } from "vue-streamdown";
import { createCodePlugin } from "@streamdown/code";
import VegaLiteRenderer from './components/VegaLiteRenderer.vue';
import { createMermaidPlugin } from "@streamdown/mermaid";
import { createMathPlugin } from "@streamdown/math";
import "katex/dist/katex.min.css";

const content = ref("");
const inputMarkdown = ref("");
const isStreaming = ref(false);

let es: EventSource | null = null;

function applyInput() {
  content.value = inputMarkdown.value;
  isStreaming.value = false;
}

async function preview() {
  content.value = "";
  isStreaming.value = false;
  const res = await fetch("/api/report-full");
  const data = await res.json();
  content.value = data.content;
  inputMarkdown.value = data.content;
}

function chat() {
  content.value = "";
  isStreaming.value = true;

  // Vite 프록시를 통해 상대 경로 사용
  es = new EventSource("/api/stream/report");

  es.addEventListener("chunk", (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data);
      // content가 문자열인 경우만 추가 (Object 방지)
      if (typeof data.content === "string") {
        content.value += data.content;
      } else if (data.content != null) {
        content.value += String(data.content);
      }
    } catch {
      // JSON 파싱 실패 시 raw 텍스트로 처리
      content.value += (e as MessageEvent).data;
    }
  });

  es.addEventListener("end", () => {
    isStreaming.value = false;
    es?.close();
    es = null;
  });

  es.onerror = () => {
    isStreaming.value = false;
    es?.close();
    es = null;
  };
}

onUnmounted(() => {
  es?.close();
  es = null;
});

const plugins = {
  code: createCodePlugin(),
  mermaid: createMermaidPlugin(),
  math: createMathPlugin(),
  renderers: [
    { language: 'vega-lite', component: VegaLiteRenderer },
  ]
};
</script>

<template>
  <div class="flex h-screen overflow-hidden">
    <!-- 왼쪽: 입력 패널 -->
    <div class="flex w-[420px] shrink-0 flex-col border-r border-gray-200">
      <div class="flex items-center gap-2 border-b border-gray-200 px-3 py-2">
        <span class="text-sm font-medium text-gray-600">Markdown Input</span>
        <div class="ml-auto flex gap-1">
          <button class="rounded bg-gray-100 px-2 py-1 text-xs hover:bg-gray-200" @click="preview" :disabled="isStreaming">Load demo</button>
          <button class="rounded bg-gray-100 px-2 py-1 text-xs hover:bg-gray-200" @click="chat" :disabled="isStreaming">
            {{ isStreaming ? 'Streaming...' : 'Stream demo' }}
          </button>
          <button class="rounded bg-black px-2 py-1 text-xs text-white hover:bg-gray-800" @click="applyInput" :disabled="isStreaming">Render</button>
        </div>
      </div>
      <textarea
        v-model="inputMarkdown"
        class="flex-1 resize-none p-3 font-mono text-sm outline-none"
        placeholder="마크다운을 입력하세요..."
        spellcheck="false"
      />
    </div>
    <!-- 오른쪽: 렌더링 결과 -->
    <main class="flex-1 overflow-y-auto px-10 py-8">
      <div class="mx-auto w-full max-w-[800px]">
        <Streamdown
          :model-value="content"
          :is-animating="isStreaming"
          mode="streaming"
          caret="block"
          :plugins="plugins"
        />
      </div>
    </main>
  </div>
</template>