import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchDomains, fetchCurriculum } from '../data/curriculum'
import { getTopicStatesForChapter } from '../hooks/useTopicState'
import { StatusBadge } from '../components/StatusBadge'

// ─── Pastel theme palette (cycles by chapter index) ─────────────────────────
const THEMES = [
  { accent: '#F472B6', bg: '#FFF0F7', light: '#FCE7F3', text: '#BE185D' },
  { accent: '#A78BFA', bg: '#F5F0FF', light: '#EDE9FE', text: '#6D28D9' },
  { accent: '#60A5FA', bg: '#EFF6FF', light: '#DBEAFE', text: '#1D4ED8' },
  { accent: '#34D399', bg: '#ECFDF5', light: '#D1FAE5', text: '#047857' },
  { accent: '#FB923C', bg: '#FFF7ED', light: '#FFEDD5', text: '#C2410C' },
  { accent: '#FBBF24', bg: '#FFFBEB', light: '#FEF3C7', text: '#B45309' },
  { accent: '#2DD4BF', bg: '#F0FDFA', light: '#CCFBF1', text: '#0F766E' },
  { accent: '#C084FC', bg: '#FAF5FF', light: '#F3E8FF', text: '#7E22CE' },
  { accent: '#FB7185', bg: '#FFF1F2', light: '#FFE4E6', text: '#BE123C' },
  { accent: '#22D3EE', bg: '#ECFEFF', light: '#CFFAFE', text: '#0E7490' },
]

// ─── Progress bar ─────────────────────────────────────────────────────────────
function ProgressPill({ chapter, theme }) {
  const states = getTopicStatesForChapter(chapter)
  const total = states.length
  const done  = states.filter(s => s.state !== 'not_started').length
  const pct   = total === 0 ? 0 : Math.round((done / total) * 100)

  return (
    <div className="flex items-center gap-2 shrink-0">
      <span className="text-xs font-semibold" style={{ color: theme.text }}>
        {done}/{total}
      </span>
      <div className="w-28 h-2 rounded-full overflow-hidden" style={{ background: theme.light }}>
        <div className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, background: theme.accent }} />
      </div>
    </div>
  )
}

// ─── Topic row ────────────────────────────────────────────────────────────────
function TopicRow({ topic, index, theme }) {
  const state = localStorage.getItem(`ts_${topic.topic_id}`) || 'not_started'

  return (
    <Link
      to={`/topic/${topic.topic_id}`}
      className="flex items-center gap-3 px-3 py-2 rounded-xl transition-colors group"
      onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.7)'}
      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
    >
      <span className="text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center shrink-0"
        style={{ background: theme.light, color: theme.text }}>
        {index + 1}
      </span>
      <span className="text-sm text-gray-700 capitalize flex-1 group-hover:text-gray-900 transition-colors">
        {topic.title}
      </span>
      <StatusBadge state={state} />
    </Link>
  )
}

// ─── Subchapter group ─────────────────────────────────────────────────────────
function SubchapterGroup({ subchapter, startIndex, theme }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="mb-1">
      <button onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-3 py-1.5 w-full text-left"
        style={{ color: theme.text }}>
        <span className="text-xs font-bold tracking-widest uppercase opacity-70">
          {open ? '▾' : '▸'} {subchapter.title}
        </span>
        <span className="text-xs font-semibold px-1.5 rounded-full"
          style={{ background: theme.light, color: theme.text }}>
          {subchapter.topics.length}
        </span>
      </button>
      {open && (
        <div className="space-y-0.5 animate-fadeIn">
          {subchapter.topics.map((topic, i) => (
            <TopicRow key={topic.topic_id} topic={topic} index={startIndex + i} theme={theme} />
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Chapter accordion ────────────────────────────────────────────────────────
function ChapterAccordion({ chapter, chapterIndex }) {
  const [open, setOpen] = useState(false)
  const theme = THEMES[chapterIndex % THEMES.length]
  const hasSubchapters = chapter.subchapters?.length > 0
  const topicCount = hasSubchapters
    ? chapter.subchapters.reduce((sum, s) => sum + s.topics.length, 0)
    : (chapter.topics?.length || 0)

  return (
    <div className="rounded-2xl overflow-hidden shadow-sm"
      style={{ border: `1.5px solid ${theme.light}`, background: '#fff' }}>

      <button onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-3.5 transition-colors hover:brightness-[0.98]"
        style={{ background: open ? theme.bg : '#fff' }}>
        {/* Left: accent bar + name + count */}
        <div className="flex items-center gap-3">
          <div className="w-1 h-8 rounded-full shrink-0" style={{ background: theme.accent }} />
          <div className="text-left">
            <p className="font-bold text-gray-800 text-sm leading-tight">{chapter.title}</p>
            <p className="text-xs mt-0.5" style={{ color: theme.text }}>{topicCount} topics</p>
          </div>
        </div>
        {/* Right: progress + chevron */}
        <div className="flex items-center gap-3">
          <ProgressPill chapter={chapter} theme={theme} />
          <span className="text-sm inline-block transition-transform duration-200"
            style={{ color: theme.accent, transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}>
            ▾
          </span>
        </div>
      </button>

      {open && (
        <div className="px-2 py-2 animate-fadeIn" style={{ background: theme.bg }}>
          {hasSubchapters ? (() => {
            let idx = 0
            return chapter.subchapters.map(sub => {
              const startIndex = idx
              idx += sub.topics.length
              return (
                <SubchapterGroup key={sub.subchapter_id} subchapter={sub}
                  startIndex={startIndex} theme={theme} />
              )
            })
          })() : (
            <div className="space-y-0.5">
              {chapter.topics.map((topic, i) => (
                <TopicRow key={topic.topic_id} topic={topic} index={i} theme={theme} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export function HomePage() {
  const [domains, setDomains]         = useState([])
  const [activeDomain, setActiveDomain] = useState(null)
  const [curriculum, setCurriculum]   = useState(null)
  const [error, setError]             = useState(null)

  // Load all domains once
  useEffect(() => {
    fetchDomains()
      .then(list => {
        setDomains(list)
        if (list.length > 0) setActiveDomain(list[0].domain)
      })
      .catch(() => setError('Could not load domains. Is the backend running?'))
  }, [])

  // Load curriculum whenever active domain changes
  useEffect(() => {
    if (!activeDomain) return
    setCurriculum(null)
    fetchCurriculum(activeDomain)
      .then(setCurriculum)
      .catch(() => setError(`Could not load curriculum for "${activeDomain}".`))
  }, [activeDomain])

  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <p className="text-rose-400 text-sm font-semibold">{error}</p>
        <p className="text-gray-400 text-xs mt-2">
          Start backend:{' '}
          <code className="bg-white px-2 py-0.5 rounded-lg border border-gray-200 text-gray-600">
            cd backend && python -m uvicorn app.main:app --reload --port 8000
          </code>
        </p>
      </div>
    )
  }

  const totalTopics = curriculum?.chapters.reduce((sum, ch) => {
    if (ch.subchapters?.length > 0)
      return sum + ch.subchapters.reduce((s, sub) => s + sub.topics.length, 0)
    return sum + (ch.topics?.length || 0)
  }, 0) ?? 0

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">

      {/* ── Page header ── */}
      <div className="mb-6 text-center">
        <div className="inline-flex items-center gap-2 bg-white rounded-2xl px-5 py-3 shadow-sm border border-purple-100 mb-3">
          <span className="text-2xl">✦</span>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: '#5B21B6' }}>
            Interview Prep
          </h1>
        </div>

        {/* ── Domain switcher ── */}
        {domains.length > 0 && (
          <div className="flex items-center justify-center gap-2 flex-wrap mt-3">
            {domains.map(d => (
              <button
                key={d.domain}
                onClick={() => setActiveDomain(d.domain)}
                className="px-4 py-1.5 rounded-full text-sm font-bold transition-all shadow-sm"
                style={activeDomain === d.domain
                  ? { background: '#5B21B6', color: '#fff', border: '1.5px solid #4C1D95' }
                  : { background: '#fff', color: '#7C3AED', border: '1.5px solid #DDD6FE' }
                }
              >
                {d.title}
              </button>
            ))}
          </div>
        )}

        {curriculum && (
          <p className="text-xs text-purple-300 font-semibold mt-2">
            {curriculum.chapters.length} chapters · {totalTopics} topics
          </p>
        )}
      </div>

      {/* ── Loading ── */}
      {!curriculum && !error && (
        <div className="flex items-center justify-center py-20">
          <div className="text-center space-y-2">
            <div className="text-3xl animate-spin inline-block">✦</div>
            <p className="text-purple-300 font-semibold text-sm">loading...</p>
          </div>
        </div>
      )}

      {/* ── Chapter list ── */}
      {curriculum && (
        <div className="space-y-3">
          {curriculum.chapters.map((ch, i) => (
            <ChapterAccordion key={ch.chapter_id} chapter={ch} chapterIndex={i} />
          ))}
        </div>
      )}
    </div>
  )
}
