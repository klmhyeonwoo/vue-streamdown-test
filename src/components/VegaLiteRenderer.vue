<script setup lang="ts">
import { ref, watchEffect } from 'vue'
import { CodeBlockContainer, CodeBlockHeader } from 'vue-streamdown'

const props = defineProps<{
  code: string
  language: string
  isIncomplete: boolean
  meta?: string
}>()

const containerRef = ref<HTMLDivElement | null>(null)

watchEffect((onCleanup) => {
  // isIncomplete(스트리밍 중)이거나 DOM이 아직 없으면 대기
  if (props.isIncomplete || !containerRef.value) return

  let cancelled = false
  onCleanup(() => { cancelled = true })

  ;(async () => {
    try {
      const spec = JSON.parse(props.code)
      const vegaEmbed = (await import('vega-embed')).default
      if (cancelled || !containerRef.value) return
      containerRef.value.innerHTML = ''
      await vegaEmbed(containerRef.value, spec, {
        actions: false,
        renderer: 'svg',
      })
    } catch {
      // 스트리밍 중 불완전한 JSON이거나 렌더 오류 → 무시
    }
  })()
}, { flush: 'post' }) // DOM 업데이트 후 실행하여 containerRef 접근 보장
</script>

<template>
  <CodeBlockContainer :language="language" :is-incomplete="isIncomplete">
    <CodeBlockHeader :language="language" />
    <!-- 스트리밍 완료 전: 로딩 플레이스홀더 -->
    <div
      v-if="isIncomplete"
      class="flex h-48 items-center justify-center rounded-md bg-muted"
    >
      <span class="text-muted-foreground text-sm">Loading chart...</span>
    </div>
    <!-- 스트리밍 완료 후: vega-embed 마운트 대상 -->
    <div v-else ref="containerRef" class="overflow-hidden rounded-md p-4" />
  </CodeBlockContainer>
</template>
