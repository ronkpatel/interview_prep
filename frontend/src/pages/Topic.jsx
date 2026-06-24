import { useParams, Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { fetchDomains, fetchCurriculum, getChapterTopics } from '../data/curriculum'
import { useTopicState } from '../hooks/useTopicState'
import { useQuestions } from '../hooks/useQuestions'
import { StatusBadge } from '../components/StatusBadge'
import { QuestionPanel } from '../components/QuestionPanel'
import { getUnderstandingPrompt } from '../utils/prompts'

export function TopicPage() {
  const { topicId } = useParams()
  const [topicMeta, setTopicMeta] = useState(null)   // { title, chapterTitle }
  const [notFound, setNotFound]   = useState(false)
  const { state, transition }     = useTopicState(topicId)
  const { questions, status, fetchQuestions } = useQuestions(topicId)
  const [promptCopied, setPromptCopied] = useState(false)

  // Search all domains for this topic_id
  useEffect(() => {
    let cancelled = false
    fetchDomains().then(async (domains) => {
      for (const d of domains) {
        const curriculum = await fetchCurriculum(d.domain)
        for (const chapter of curriculum.chapters) {
          const found = getChapterTopics(chapter).find(t => t.topic_id === topicId)
          if (found) {
            if (!cancelled) setTopicMeta({ title: found.title, chapterTitle: chapter.title })
            return
          }
        }
      }
      if (!cancelled) setNotFound(true)
    }).catch(() => { if (!cancelled) setNotFound(true) })
    return () => { cancelled = true }
  }, [topicId])

  const handleCopyPrompt = async () => {
    if (!topicMeta) return
    await navigator.clipboard.writeText(getUnderstandingPrompt(topicMeta.title, topicMeta.chapterTitle))
    setPromptCopied(true)
    setTimeout(() => setPromptCopied(false), 2000)
    if (state === 'not_started') transition('learned')
  }

  if (notFound) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <p className="text-rose-400 text-sm font-semibold">Topic not found.</p>
        <Link to="/" className="text-sm text-violet-400 hover:underline mt-2 inline-block">← Back to curriculum</Link>
      </div>
    )
  }

  if (!topicMeta) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center space-y-2">
          <div className="text-3xl animate-spin inline-block">✦</div>
          <p className="text-purple-300 font-semibold text-sm">loading...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">

      <Link to="/"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-purple-400 hover:text-purple-600 transition-colors">
        ← back to curriculum
      </Link>

      {/* Header card */}
      <div className="rounded-2xl px-6 py-5 shadow-sm"
        style={{ background: 'linear-gradient(135deg, #EDE9FE 0%, #FDF4FF 100%)', border: '1.5px solid #DDD6FE' }}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-widest uppercase text-violet-400 mb-1">
              {topicMeta.chapterTitle}
            </p>
            <h1 className="text-2xl font-extrabold capitalize leading-snug" style={{ color: '#4C1D95' }}>
              {topicMeta.title}
            </h1>
          </div>
          <StatusBadge state={state} />
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap gap-3">
        <button onClick={handleCopyPrompt}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all shadow-sm"
          style={promptCopied
            ? { background: '#D1FAE5', color: '#065F46', border: '1.5px solid #A7F3D0' }
            : { background: '#EDE9FE', color: '#5B21B6', border: '1.5px solid #DDD6FE' }
          }>
          {promptCopied ? '✓ Copied!' : '📋 Copy Understanding Prompt'}
        </button>

        {state === 'not_started' && (
          <button onClick={() => transition('learned')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all shadow-sm"
            style={{ background: '#EDE9FE', color: '#5B21B6', border: '1.5px solid #DDD6FE' }}>
            ◆ Mark as Learned
          </button>
        )}

        {status === 'idle' && (
          <button onClick={fetchQuestions}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all shadow-sm"
            style={{ background: '#5B21B6', color: '#fff', border: '1.5px solid #4C1D95' }}>
            ✦ Get Interview Questions
          </button>
        )}
      </div>

      {state === 'not_started' && (
        <p className="text-xs text-violet-300 font-medium -mt-2 px-1">
          Tip: Copy the Understanding Prompt → paste into Claude → study → come back and practice ✦
        </p>
      )}

      {status === 'loading' && (
        <div className="flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold"
          style={{ background: '#F5F0FF', border: '1.5px solid #EDE9FE', color: '#6D28D9' }}>
          <span className="animate-spin inline-block">✦</span> Checking cache...
        </div>
      )}
      {status === 'generating' && (
        <div className="flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold"
          style={{ background: '#FFF7ED', border: '1.5px solid #FFEDD5', color: '#C2410C' }}>
          <span className="animate-spin inline-block text-base">⟳</span>
          Generating 10 questions with web search... ~15 seconds
        </div>
      )}
      {status === 'error' && (
        <div className="flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-semibold"
          style={{ background: '#FFF1F2', border: '1.5px solid #FFE4E6', color: '#BE123C' }}>
          <span>Failed to generate questions.</span>
          <button onClick={fetchQuestions} className="text-xs underline font-bold ml-4">Retry</button>
        </div>
      )}

      {status === 'ready' && questions.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-lg font-extrabold" style={{ color: '#4C1D95' }}>
              Interview Questions
            </h2>
            <span className="text-xs text-violet-300 font-semibold">
              {questions.length} questions · answers saved locally
            </span>
          </div>
          <QuestionPanel
            topicId={topicId}
            topicTitle={topicMeta.title}
            chapterTitle={topicMeta.chapterTitle}
            questions={questions}
            onFirstAttempt={() => transition('attempted')}
          />
        </div>
      )}
    </div>
  )
}
