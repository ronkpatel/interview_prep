import { useState, useEffect, useRef } from 'react'
import axios from 'axios'

const API = import.meta.env.VITE_API_URL
const POLL_INTERVAL = 2000  // 2 seconds

export function useQuestions(topicId) {
  const [questions, setQuestions] = useState([])
  const [status, setStatus] = useState('idle')  // idle | loading | generating | ready | error
  const pollRef = useRef(null)

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }

  const fetchQuestions = async () => {
    setStatus('loading')
    try {
      const res = await axios.get(`${API}/questions/${topicId}`)
      if (res.data.status === 'ready') {
        setQuestions(res.data.questions)
        setStatus('ready')
        stopPolling()
      } else if (res.data.status === 'generating') {
        setStatus('generating')
        // Start polling if not already running
        if (!pollRef.current) {
          pollRef.current = setInterval(async () => {
            try {
              const poll = await axios.get(`${API}/questions/${topicId}`)
              if (poll.data.status === 'ready') {
                setQuestions(poll.data.questions)
                setStatus('ready')
                stopPolling()
              }
            } catch {
              stopPolling()
              setStatus('error')
            }
          }, POLL_INTERVAL)
        }
      }
    } catch {
      setStatus('error')
    }
  }

  // Cleanup polling on unmount
  useEffect(() => () => stopPolling(), [])

  return { questions, status, fetchQuestions }
}
