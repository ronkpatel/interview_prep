import { useState } from 'react'
import { CopyButton } from './CopyButton'
import { MicButton } from './MicButton'
import { SpeakButton } from './SpeakButton'
import { useTopicAnswer, useFollowUpAnswer } from '../hooks/useTopicState'
import { getMainEvalPrompt, getFollowUpEvalPrompt } from '../utils/prompts'

// ─── Follow-up row ────────────────────────────────────────────────────────────
function FollowUpRow({ topicId, topicTitle, chapterTitle, mainQuestion, questionIndex, fuIndex, fu }) {
  const { answer, updateAnswer } = useFollowUpAnswer(topicId, questionIndex, fuIndex)
  const [showRef, setShowRef] = useState(false)
  const handleTranscript = (text) => updateAnswer(answer ? answer + ' ' + text : text)

  return (
    <div className="space-y-2.5">
      <div className="flex items-start gap-2">
        <p className="text-sm font-semibold text-gray-700 flex-1 leading-relaxed">
          <span className="text-xs font-bold mr-1.5 px-1.5 py-0.5 rounded-full"
            style={{ background: '#EDE9FE', color: '#5B21B6' }}>
            FU{fuIndex + 1}
          </span>
          {fu.question}
        </p>
        <SpeakButton text={fu.question} />
      </div>

      <textarea
        value={answer}
        onChange={(e) => updateAnswer(e.target.value)}
        placeholder="Type or speak your answer..."
        rows={3}
        className="w-full text-sm rounded-xl p-3 resize-y focus:outline-none transition-shadow font-[inherit]"
        style={{ border: '1.5px solid #DDD6FE', background: '#FAFAFF' }}
        onFocus={e => e.target.style.border = '1.5px solid #A78BFA'}
        onBlur={e  => e.target.style.border = '1.5px solid #DDD6FE'}
      />

      <div className="flex flex-wrap items-start gap-3">
        <MicButton onTranscript={handleTranscript} />
        <div className="flex items-center gap-3 pt-0.5">
          <button onClick={() => setShowRef(!showRef)}
            className="text-xs font-bold transition-colors"
            style={{ color: showRef ? '#7E22CE' : '#A78BFA' }}>
            {showRef ? 'hide reference ▴' : 'show reference ▾'}
          </button>
          <CopyButton label="Copy to Evaluate" variant="followup"
            getPrompt={() => getFollowUpEvalPrompt({
              topicTitle, chapterTitle, mainQuestion,
              followUpQuestion: fu.question,
              followUpReferenceAnswer: fu.answer,
              userAnswer: answer,
            })} />
        </div>
      </div>

      {showRef && (
        <div className="text-sm rounded-xl p-3 animate-fadeIn"
          style={{ background: '#F5F0FF', border: '1.5px solid #EDE9FE', color: '#4C1D95' }}>
          <span className="text-xs font-bold uppercase tracking-widest block mb-1" style={{ color: '#A78BFA' }}>
            Reference Answer
          </span>
          {fu.answer}
        </div>
      )}
    </div>
  )
}

// ─── Question card ────────────────────────────────────────────────────────────
function QuestionCard({ topicId, topicTitle, chapterTitle, question, index, onFirstCopy }) {
  const [showFollowUps, setShowFollowUps] = useState(false)
  const [showRefAnswer, setShowRefAnswer] = useState(false)
  const { answer, updateAnswer } = useTopicAnswer(topicId, index)
  const [hasCopied, setHasCopied] = useState(false)
  const handleCopied = () => { if (!hasCopied) { setHasCopied(true); onFirstCopy() } }
  const handleTranscript = (text) => updateAnswer(answer ? answer + ' ' + text : text)

  return (
    <div className="rounded-2xl p-5 space-y-3.5 shadow-sm"
      style={{ background: '#fff', border: '1.5px solid #EDE9FE' }}>

      <div className="flex items-start gap-3">
        <span className="text-xs font-extrabold w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5"
          style={{ background: '#EDE9FE', color: '#5B21B6' }}>
          {index + 1}
        </span>
        <p className="text-sm font-semibold text-gray-800 flex-1 leading-relaxed pt-0.5">
          {question.question}
        </p>
        <div className="flex items-center gap-1.5 shrink-0">
          <SpeakButton text={question.question} />
          <CopyButton label="Copy to Evaluate" variant="default"
            getPrompt={() => getMainEvalPrompt({
              topicTitle, chapterTitle,
              question: question.question,
              originalAnswer: question.answer,
              userAnswer: answer,
            })}
            onCopied={handleCopied} />
        </div>
      </div>

      <textarea
        value={answer}
        onChange={(e) => updateAnswer(e.target.value)}
        placeholder="Type or speak your answer here..."
        rows={4}
        className="w-full text-sm rounded-xl p-3 resize-y focus:outline-none transition-colors font-[inherit]"
        style={{ border: '1.5px solid #DDD6FE', background: '#FAFAFF' }}
        onFocus={e => e.target.style.border = '1.5px solid #A78BFA'}
        onBlur={e  => e.target.style.border = '1.5px solid #DDD6FE'}
      />

      <div className="flex flex-wrap items-start gap-4">
        <MicButton onTranscript={handleTranscript} />
        <div className="flex items-center gap-4 pt-0.5">
          <button onClick={() => setShowFollowUps(!showFollowUps)}
            className="text-xs font-bold transition-colors"
            style={{ color: showFollowUps ? '#1D4ED8' : '#60A5FA' }}>
            {showFollowUps ? 'hide follow-ups ▴' : `follow-ups (${question.follow_ups.length}) ▾`}
          </button>
          <button onClick={() => setShowRefAnswer(!showRefAnswer)}
            className="text-xs font-bold transition-colors"
            style={{ color: showRefAnswer ? '#7E22CE' : '#A78BFA' }}>
            {showRefAnswer ? 'hide reference ▴' : 'show reference ▾'}
          </button>
        </div>
      </div>

      {showFollowUps && (
        <div className="space-y-5 p-4 rounded-xl animate-fadeIn"
          style={{ background: '#F8F7FF', border: '1.5px solid #EDE9FE' }}>
          {question.follow_ups.map((fu, i) => (
            <FollowUpRow key={i} topicId={topicId} topicTitle={topicTitle} chapterTitle={chapterTitle}
              mainQuestion={question.question} questionIndex={index} fuIndex={i} fu={fu} />
          ))}
        </div>
      )}

      {showRefAnswer && (
        <div className="text-sm rounded-xl p-4 animate-fadeIn"
          style={{ background: '#F5F0FF', border: '1.5px solid #EDE9FE', color: '#4C1D95' }}>
          <span className="text-xs font-bold uppercase tracking-widest block mb-1.5" style={{ color: '#A78BFA' }}>
            ◈ Reference Answer
          </span>
          {question.answer}
        </div>
      )}
    </div>
  )
}

// ─── Panel ────────────────────────────────────────────────────────────────────
export function QuestionPanel({ topicId, topicTitle, chapterTitle, questions, onFirstAttempt }) {
  const [hasTriggered, setHasTriggered] = useState(false)
  const handleFirstCopy = () => { if (!hasTriggered) { setHasTriggered(true); onFirstAttempt() } }

  return (
    <div className="space-y-4">
      {questions.map((q, i) => (
        <QuestionCard key={i} topicId={topicId} topicTitle={topicTitle} chapterTitle={chapterTitle}
          question={q} index={i} onFirstCopy={handleFirstCopy} />
      ))}
    </div>
  )
}
