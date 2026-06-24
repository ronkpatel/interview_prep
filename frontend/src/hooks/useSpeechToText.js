import { useState, useRef, useCallback } from 'react'

/**
 * Web Speech API wrapper.
 *
 * Usage:
 *   const { isListening, interimText, start, stop } = useSpeechToText()
 *   start((finalText) => updateAnswer(prev => prev ? prev + ' ' + finalText : finalText))
 *   stop()  // called by the same button toggle
 */
export function useSpeechToText() {
  const [isListening, setIsListening]   = useState(false)
  const [interimText, setInterimText]   = useState('')
  const recognitionRef                  = useRef(null)
  const accumulatedRef                  = useRef('')   // all final chunks this session
  const onDoneRef                       = useRef(null) // callback fired on end

  const start = useCallback((onDone) => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) {
      alert('Speech recognition is not supported in this browser.\nPlease use Chrome or Edge.')
      return
    }

    accumulatedRef.current = ''
    onDoneRef.current = onDone

    const r = new SR()
    r.continuous      = true   // keep listening until explicitly stopped
    r.interimResults  = true   // show live preview while speaking
    r.lang            = 'en-US'

    r.onresult = (e) => {
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) {
          accumulatedRef.current += e.results[i][0].transcript + ' '
        } else {
          interim += e.results[i][0].transcript
        }
      }
      setInterimText(interim)
    }

    r.onerror = (e) => {
      console.error('[STT error]', e.error)
      setIsListening(false)
      setInterimText('')
    }

    r.onend = () => {
      setIsListening(false)
      setInterimText('')
      // Fire callback with everything captured this session
      if (onDoneRef.current) {
        onDoneRef.current(accumulatedRef.current.trim())
        onDoneRef.current = null
      }
    }

    recognitionRef.current = r
    r.start()
    setIsListening(true)
  }, [])

  const stop = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop() // triggers r.onend → fires callback
      recognitionRef.current = null
    }
  }, [])

  return { isListening, interimText, start, stop }
}
