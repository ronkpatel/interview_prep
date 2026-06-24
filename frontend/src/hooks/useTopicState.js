import { useState, useCallback } from 'react'

const VALID_TRANSITIONS = {
  not_started: ['learned', 'attempted'],
  learned: ['attempted'],
  attempted: []   // terminal state
}

function getStoredState(topicId) {
  return localStorage.getItem(`ts_${topicId}`) || 'not_started'
}

function getStoredAnswer(topicId, questionIndex) {
  return localStorage.getItem(`ta_${topicId}_${questionIndex}`) || ''
}

function saveAnswer(topicId, questionIndex, value) {
  localStorage.setItem(`ta_${topicId}_${questionIndex}`, value)
}

export function useTopicState(topicId) {
  const [state, setState] = useState(() => getStoredState(topicId))

  const transition = useCallback((newState) => {
    const allowed = VALID_TRANSITIONS[state]
    if (!allowed.includes(newState)) {
      console.warn(`Invalid transition: ${state} → ${newState}`)
      return
    }
    localStorage.setItem(`ts_${topicId}`, newState)
    setState(newState)
  }, [topicId, state])

  return { state, transition }
}

export function useTopicAnswer(topicId, questionIndex) {
  const [answer, setAnswer] = useState(() => getStoredAnswer(topicId, questionIndex))

  const updateAnswer = useCallback((value) => {
    saveAnswer(topicId, questionIndex, value)
    setAnswer(value)
  }, [topicId, questionIndex])

  return { answer, updateAnswer }
}

export function useFollowUpAnswer(topicId, questionIndex, fuIndex) {
  const key = `tfa_${topicId}_${questionIndex}_${fuIndex}`
  const [answer, setAnswer] = useState(() => localStorage.getItem(key) || '')

  const updateAnswer = useCallback((value) => {
    localStorage.setItem(key, value)
    setAnswer(value)
  }, [key])

  return { answer, updateAnswer }
}

// Returns all follow-up answers for a question (used when building eval prompt)
export function getFollowUpAnswers(topicId, questionIndex, count) {
  return Array.from({ length: count }, (_, i) =>
    localStorage.getItem(`tfa_${topicId}_${questionIndex}_${i}`) || ''
  )
}

// Used by chapter progress bars on Home page
export function getTopicStatesForChapter(chapter) {
  const topics = chapter.subchapters?.length > 0
    ? chapter.subchapters.flatMap(s => s.topics)
    : (chapter.topics || [])

  return topics.map(t => ({
    topic_id: t.topic_id,
    state: getStoredState(t.topic_id)
  }))
}
