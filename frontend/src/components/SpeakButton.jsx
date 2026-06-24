import { useState, useRef, useEffect } from 'react'

export function SpeakButton({ text }) {
  const [isSpeaking, setIsSpeaking] = useState(false)
  const utteranceRef = useRef(null)

  useEffect(() => () => { if (utteranceRef.current) window.speechSynthesis.cancel() }, [])

  const handleClick = () => {
    if (!window.speechSynthesis) { alert('TTS not supported in this browser.'); return }
    if (isSpeaking) {
      window.speechSynthesis.cancel(); setIsSpeaking(false); utteranceRef.current = null; return
    }
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'en-US'; u.rate = 0.95; u.pitch = 1; u.volume = 1
    u.onstart = () => setIsSpeaking(true)
    u.onend = u.onerror = () => { setIsSpeaking(false); utteranceRef.current = null }
    utteranceRef.current = u
    window.speechSynthesis.speak(u)
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      title={isSpeaking ? 'Stop speaking' : 'Read question aloud'}
      className="flex-shrink-0 inline-flex items-center gap-1 text-xs px-2 py-1.5 rounded-xl font-bold transition-all"
      style={isSpeaking
        ? { background: '#EDE9FE', border: '1.5px solid #A78BFA', color: '#5B21B6' }
        : { background: '#F5F3FF', border: '1.5px solid #DDD6FE', color: '#A78BFA' }
      }
    >
      {isSpeaking ? (
        <>
          <span className="flex items-end gap-px h-3">
            <span className="w-0.5 bg-violet-500 rounded-sm animate-[soundbar_0.8s_ease-in-out_infinite]"        style={{ height: '40%' }} />
            <span className="w-0.5 bg-violet-500 rounded-sm animate-[soundbar_0.8s_ease-in-out_0.2s_infinite]"  style={{ height: '100%' }} />
            <span className="w-0.5 bg-violet-500 rounded-sm animate-[soundbar_0.8s_ease-in-out_0.4s_infinite]"  style={{ height: '60%' }} />
            <span className="w-0.5 bg-violet-500 rounded-sm animate-[soundbar_0.8s_ease-in-out_0.1s_infinite]"  style={{ height: '80%' }} />
          </span>
          Stop
        </>
      ) : <>🔊</>}
    </button>
  )
}
