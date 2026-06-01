import express from 'express'
import cors from 'cors'

const app = express()
const PORT = 3001

app.use(cors())
app.use(express.json())

// ──────────────────────────────────────────────
// Mock 데이터 생성 유틸리티
// ──────────────────────────────────────────────

const CATEGORIES = ['Technology', 'Science', 'Business', 'Health', 'Sports', 'Entertainment']
const TAGS = ['breaking', 'exclusive', 'trending', 'featured', 'update', 'analysis', 'opinion']
const AUTHORS = [
  { id: 1, name: 'Alice Johnson', avatar: 'https://i.pravatar.cc/40?img=1' },
  { id: 2, name: 'Bob Smith',    avatar: 'https://i.pravatar.cc/40?img=2' },
  { id: 3, name: 'Carol White',  avatar: 'https://i.pravatar.cc/40?img=3' },
  { id: 4, name: 'David Lee',    avatar: 'https://i.pravatar.cc/40?img=4' },
  { id: 5, name: 'Emma Brown',   avatar: 'https://i.pravatar.cc/40?img=5' },
]

const SENTENCES = [
  'The quick brown fox jumps over the lazy dog.',
  'Scientists have discovered a groundbreaking new approach to renewable energy.',
  'Markets surged today following positive economic indicators from major economies.',
  'A new study reveals surprising insights about human cognitive behavior.',
  'The latest software update introduces revolutionary AI-powered features.',
  'Researchers are making significant strides in quantum computing technology.',
  'Global leaders met to discuss critical climate change strategies.',
  'Startup ecosystems are thriving with unprecedented levels of venture capital.',
  'Healthcare professionals are adopting innovative telemedicine solutions.',
  'Space exploration missions are reaching new frontiers in our solar system.',
]

function rand(arr) {
  return arr[Math.floor(Math.random() * arr.length)]
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function generateArticle(index) {
  const category = rand(CATEGORIES)
  const author   = rand(AUTHORS)
  const tagCount = randInt(1, 3)
  const tags     = [...new Set(Array.from({ length: tagCount }, () => rand(TAGS)))]
  const bodyLen  = randInt(3, 6)
  const body     = Array.from({ length: bodyLen }, () => rand(SENTENCES)).join(' ')

  return {
    id:          index,
    title:       `[${category}] Article #${index}: ${rand(SENTENCES).slice(0, 60)}...`,
    summary:     rand(SENTENCES),
    body,
    category,
    tags,
    author,
    views:       randInt(100, 50000),
    likes:       randInt(10, 5000),
    comments:    randInt(0, 300),
    publishedAt: new Date(Date.now() - randInt(0, 30) * 86400000).toISOString(),
    imageUrl:    `https://picsum.photos/seed/${index}/800/400`,
    readTime:    `${randInt(2, 12)} min read`,
  }
}

// 총 200개의 mock 기사 사전 생성
const ARTICLES = Array.from({ length: 200 }, (_, i) => generateArticle(i + 1))

// ──────────────────────────────────────────────
// 일반 REST 엔드포인트 (전체 목록 한번에)
// ──────────────────────────────────────────────
app.get('/api/articles', (req, res) => {
  const page  = parseInt(req.query.page  ?? '1',  10)
  const limit = parseInt(req.query.limit ?? '20', 10)
  const start = (page - 1) * limit
  const items = ARTICLES.slice(start, start + limit)

  res.json({
    page,
    limit,
    total: ARTICLES.length,
    data:  items,
  })
})

// ──────────────────────────────────────────────
// SSE Stream 엔드포인트
// GET /api/stream/articles
//   ?delay=50       각 이벤트 사이 ms (기본 50)
//   ?batch=1        한 번에 보낼 항목 수 (기본 1)
//   ?total=200      보낼 총 항목 수 (기본 200)
// ──────────────────────────────────────────────
app.get('/api/stream/articles', (req, res) => {
  const delay = Math.max(0, parseInt(req.query.delay ?? '50',  10))
  const batch = Math.max(1, parseInt(req.query.batch ?? '1',   10))
  const total = Math.min(ARTICLES.length, parseInt(req.query.total ?? '200', 10))

  // SSE 헤더
  res.setHeader('Content-Type',  'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection',    'keep-alive')
  res.flushHeaders()

  let sent = 0

  // 스트림 시작 이벤트
  res.write(`event: start\ndata: ${JSON.stringify({ total })}\n\n`)

  const timer = setInterval(() => {
    if (sent >= total) {
      // 스트림 종료 이벤트
      res.write(`event: end\ndata: ${JSON.stringify({ message: 'Stream complete', total: sent })}\n\n`)
      clearInterval(timer)
      res.end()
      return
    }

    const chunk = ARTICLES.slice(sent, sent + batch)
    sent += chunk.length

    // 데이터 이벤트: 배치가 1이면 단일 객체, 아니면 배열
    const payload = batch === 1 ? chunk[0] : chunk
    res.write(`event: data\ndata: ${JSON.stringify(payload)}\n\n`)
  }, delay)

  // 클라이언트 연결 종료 시 정리
  req.on('close', () => {
    clearInterval(timer)
    res.end()
  })
})

// ──────────────────────────────────────────────
// SSE Stream 엔드포인트 – 실시간 뉴스 피드 시뮬레이션
// GET /api/stream/live-feed
//   랜덤 간격으로 새 기사를 무한히 push
// ──────────────────────────────────────────────
app.get('/api/stream/live-feed', (req, res) => {
  res.setHeader('Content-Type',  'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection',    'keep-alive')
  res.flushHeaders()

  res.write(`event: connected\ndata: ${JSON.stringify({ message: 'Live feed connected' })}\n\n`)

  let counter = ARTICLES.length + 1

  function scheduleNext() {
    const wait = randInt(300, 2000)
    return setTimeout(() => {
      const article = generateArticle(counter++)
      res.write(`event: new-article\ndata: ${JSON.stringify(article)}\n\n`)
      timer = scheduleNext()
    }, wait)
  }

  let timer = scheduleNext()

  req.on('close', () => {
    clearTimeout(timer)
    res.end()
  })
})

// ──────────────────────────────────────────────
// SSE Stream 엔드포인트 – 마크다운 + 차트 리포트 스트림
// GET /api/stream/report
//   ?delay=40   각 청크 사이 ms (기본 40)
// ──────────────────────────────────────────────

const REPORT_CHUNKS = [
  // ── Section 1: Built-in typography styles ──
  { type: 'text', content: '# Built-in typography styles\n\n' },
  { type: 'text', content: '> Streamdown comes with built-in Tailwind classes for common Markdown components — headings, lists, code blocks, and more.\n\n' },

  // ── Section 2: AI Models Overview ──
  { type: 'text', content: '# AI Models Overview\n\n' },
  { type: 'text', content: 'Modern AI models have revolutionized how we interact with technology. From **language models** to _computer vision_, these systems demonstrate remarkable capabilities.\n\n' },
  { type: 'text', content: '## Key Features\n\n### Benefits\n\n- Natural language understanding\n- Multi-modal processing\n- Real-time inference\n\n' },
  { type: 'text', content: '### Requirements\n\n1. GPU acceleration\n2. Model weights\n3. API access\n\n' },
  { type: 'text', content: '## Architecture\n\n![Model Architecture](https://placehold.co/600x400)\n\n' },
  { type: 'text', content: '## Insights\n\n> "The development of full artificial intelligence could spell the end of the human race." — Stephen Hawking\n\nLearn more about [AI safety](https://example.com) and `transformer` architectures.\n\n' },

  // ── Section 3: GitHub Flavored Markdown ──
  { type: 'text', content: '# GitHub Flavored Markdown\n\n' },
  { type: 'text', content: '> Streamdown supports GitHub Flavored Markdown (GFM) out of the box, so you get things like task lists, tables, and more.\n\n' },
  { type: 'text', content: 'GFM extends standard Markdown with powerful features. Here\'s a comprehensive demo:\n\n' },
  { type: 'text', content: '## Tables\n\n| Feature       | Standard MD | GFM |\n| ------------- | ----------- | --- |\n| Tables        | ❌          | ✅  |\n| Task Lists    | ❌          | ✅  |\n| Strikethrough | ❌          | ✅  |\n\n' },
  { type: 'text', content: '## Task Lists\n\n- [x] Implement authentication\n- [x] Add database models\n- [ ] Write unit tests\n- [ ] Deploy to production\n\n' },
  { type: 'text', content: '## Strikethrough\n\n~~Old approach~~ → New approach with AI models\n\n' },

  // ── Section 4: CJK Language Support ──
  { type: 'text', content: '# CJK Language Support\n\n' },
  { type: 'text', content: '> Built-in support for Chinese, Japanese, and Korean languages ensures emphasis markers work correctly with ideographic punctuation—critical for AI-generated content.\n\n' },
  { type: 'text', content: 'Streamdown properly handles emphasis in Chinese, Japanese, and Korean text, even with ideographic punctuation.\n\n' },
  { type: 'text', content: '## Japanese\n\nStandard markdown breaks with ideographic punctuation:\n\n**この文は太字になります（This sentence will be bolded）。**この文が後に続いても大丈夫です。\n\n*斜体のテキスト【補足情報】。*この文が後に続いても大丈夫です。\n\n~~削除されたテキスト（古い情報）。~~この文は正しいです。\n\n' },
  { type: 'text', content: '## Chinese\n\nWorks seamlessly with Chinese punctuation:\n\n**重要提示（Important Notice）：**请注意。\n\n*这是斜体文字（带括号）。*这句子继续也没问题。\n\n~~旧方法（已废弃）。~~这个句子是正确的。\n\n' },
  { type: 'text', content: '## Korean\n\nKorean text with mixed punctuation:\n\n**한국어 구문(괄호 포함)**을 강조.\n\n*이 텍스트(괄호 포함)*는 기울임꼴입니다.\n\n~~이 텍스트(괄호 포함)~~를 삭제합니다.\n\n' },

  // ── Section 5: Code Blocks ──
  { type: 'text', content: '# Beautiful, interactive code blocks\n\n' },
  { type: 'text', content: '> Streamdown uses [Shiki](https://shiki.style/) to highlight code blocks, and comes with copy and download buttons in the header.\n\n' },
  { type: 'text', content: '```tsx\nimport React from \'react\'\n\ninterface ButtonProps {\n  label: string\n  onClick: () => void\n}\n\nexport const Button: React.FC<ButtonProps> = ({ label, onClick }) => (\n  <button\n    type="button"\n    className="button"\n    onClick={onClick}\n    aria-label={label}\n  >\n    {label}\n  </button>\n)\n```\n\n' },

  // ── Section 6: Mathematical Expressions ──
  { type: 'text', content: '# Mathematical Expressions\n\n' },
  { type: 'text', content: '> Streamdown supports LaTeX math expressions through remark-math and KaTeX, enabling beautiful mathematical notation in your markdown.\n\n' },
  { type: 'text', content: '## Inline Math\n\nThe quadratic formula is $$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$ for solving $$ax^2 + bx + c = 0$$.\n\nEuler\'s identity: $$e^{i\\pi} + 1 = 0$$ combines five fundamental mathematical constants.\n\n' },
  { type: 'text', content: '## Block Math\n\nThe normal distribution probability density function:\n\n$$\nf(x) = \\frac{1}{\\sigma\\sqrt{2\\pi}} e^{-\\frac{1}{2}\\left(\\frac{x-\\mu}{\\sigma}\\right)^2}\n$$\n\n' },
  { type: 'text', content: '## Summations and Integrals\n\nThe sum of the first $$n$$ natural numbers: $$\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}$$\n\nIntegration by parts: $$\\int u \\, dv = uv - \\int v \\, du$$\n\n' },

  // ── Section 7: Mermaid Diagrams ──
  { type: 'text', content: '# Interactive Mermaid Diagrams\n\n' },
  { type: 'text', content: '> Streamdown supports Mermaid diagrams with customizable themes and fullscreen viewing. Theme automatically adapts to light/dark mode.\n\n' },
  { type: 'text', content: 'Interactive diagram rendering with manual control. Use the fullscreen, download, and copy buttons to interact with any Mermaid diagram.\n\n' },
  { type: 'text', content: '## Simple Flowchart\n\n```mermaid\ngraph TD\n    A[Start] --> B{Decision}\n    B -->|Yes| C[Success]\n    B -->|No| D[Try Again]\n    D --> B\n    C --> E[End]\n```\n\n' },
  { type: 'text', content: '## Process Flow\n\n```mermaid\nflowchart LR\n    A[User Input] --> B[Validate]\n    B --> C{Valid?}\n    C -->|Yes| D[Process]\n    C -->|No| E[Show Error]\n    D --> F[Save Result]\n    E --> A\n    F --> G[Complete]\n```\n\n' },
  { type: 'text', content: '## API Sequence\n\n```mermaid\nsequenceDiagram\n    participant U as User\n    participant A as App\n    participant S as Server\n\n    U->>A: Click render\n    A->>S: API Request\n    S-->>A: Response\n    A-->>U: Show diagram\n```\n\n' },

  // ── Section 8: Unterminated Markdown blocks ──
  { type: 'text', content: '# Style unterminated Markdown blocks\n\n' },
  { type: 'text', content: '> Streamdown comes with built-in support for parsing unterminated Markdown blocks (# headings, `inline code`, **bold**, _italic_, [links]() and more), which makes streaming Markdown content much prettier.\n\n' },
  { type: 'text', content: '**This is a very long bold text that keeps going and going without a clear end, so you can see how unterminated bold blocks are handled by the renderer.**\n\n' },
  { type: 'text', content: '_Here is an equally lengthy italicized sentence that stretches on and on, never quite reaching a conclusion, so you can observe how unterminated italic blocks behave in a streaming Markdown context, particularly when the content is verbose._\n\n' },
  { type: 'text', content: '`This is a long inline code block that should be unterminated and continues for quite a while, including some code-like content such as const foo = "bar"; and more, to see how the parser deals with it when the code block is not properly closed`\n\n' },
  { type: 'text', content: '[This is a very long link text that is unterminated and keeps going to show how unterminated links are rendered in the preview, especially when the link text is verbose and the URL is missing or incomplete](https://www.google.com)\n\n' },

  // ── Section 9: Vega-Lite Charts ──
  { type: 'text', content: '## Vega-Lite Charts (Custom Renderer)\n\n' },
  { type: 'text', content: '```vega-lite\n{\n  "$schema": "https://vega.github.io/schema/vega-lite/v5.json",\n  "description": "A bar chart showing monthly revenue.",\n  "width": "container",\n  "height": 200,\n  "data": {\n    "values": [\n      {"month": "Jan", "revenue": 28},\n      {"month": "Feb", "revenue": 55},\n      {"month": "Mar", "revenue": 43},\n      {"month": "Apr", "revenue": 91},\n      {"month": "May", "revenue": 81},\n      {"month": "Jun", "revenue": 53}\n    ]\n  },\n  "mark": {"type": "bar", "cornerRadiusTopLeft": 4, "cornerRadiusTopRight": 4},\n  "encoding": {\n    "x": {"field": "month", "type": "nominal", "axis": {"labelAngle": 0}},\n    "y": {"field": "revenue", "type": "quantitative", "title": "Revenue ($k)"},\n    "color": {"field": "month", "type": "nominal", "legend": null, "scale": {"scheme": "tableau10"}}\n  }\n}\n```\n\n' },
]

app.get('/api/stream/report', (req, res) => {
  const delay = Math.max(0, parseInt(req.query.delay ?? '40', 10))

  res.setHeader('Content-Type',  'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection',    'keep-alive')
  res.flushHeaders()

  res.write(`event: start\ndata: ${JSON.stringify({ total: REPORT_CHUNKS.length })}\n\n`)

  let index = 0

  // 텍스트 청크는 글자 단위로 쪼개서 타이핑 효과를 냄
  const textQueue = []
  let charTimer = null

  function flushTextQueue(onDone) {
    if (textQueue.length === 0) { onDone(); return }
    const full = textQueue.shift()
    let pos = 0
    charTimer = setInterval(() => {
      if (pos >= full.length) {
        clearInterval(charTimer)
        flushTextQueue(onDone)
        return
      }
      const char = full[pos++]
      res.write(`event: chunk\ndata: ${JSON.stringify({ type: 'text', content: char })}\n\n`)
    }, 18)
  }

  function sendNext() {
    if (index >= REPORT_CHUNKS.length) {
      res.write(`event: end\ndata: ${JSON.stringify({ message: 'Report stream complete' })}\n\n`)
      res.end()
      return
    }

    const chunk = REPORT_CHUNKS[index++]

    if (chunk.type === 'text') {
      textQueue.push(chunk.content)
      flushTextQueue(() => setTimeout(sendNext, delay))
    } else {
      // 차트는 바로 전송
      setTimeout(() => {
        res.write(`event: chunk\ndata: ${JSON.stringify(chunk)}\n\n`)
        setTimeout(sendNext, delay * 4)
      }, delay * 2)
    }
  }

  sendNext()

  req.on('close', () => {
    clearInterval(charTimer)
    res.end()
  })
})

// ──────────────────────────────────────────────
// 리포트 전체 내용 (스트리밍 없이 한번에)
// ──────────────────────────────────────────────
app.get('/api/report-full', (_req, res) => {
  const fullContent = REPORT_CHUNKS.map(c => c.content).join('')
  res.json({ content: fullContent })
})

// 헬스체크
// ──────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

app.listen(PORT, () => {
  console.log(`[server] Express listening on http://localhost:${PORT}`)
  console.log(`  REST  → GET /api/articles?page=1&limit=20`)
  console.log(`  SSE   → GET /api/stream/articles?delay=50&batch=1&total=200`)
  console.log(`  LIVE  → GET /api/stream/live-feed`)
})
