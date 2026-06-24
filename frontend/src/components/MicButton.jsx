import { useSpeechToText } from '../hooks/useSpeechToText'

export function MicButton({ onTranscript }) {
  const { isListening, interimText, start, stop } = useSpeechToText()

  const handleClick = () => {
    if (isListening) stop()
    else start((text) => { if (text) onTranscript(text) })
  }

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl font-bold transition-all"
        style={isListening
          ? { background: '#FFF1F2', border: '1.5px solid #FCA5A5', color: '#BE123C' }
          : { background: '#F5F0FF', border: '1.5px solid #DDD6FE', color: '#5B21B6' }
        }
      >
        {isListening ? (
          <>
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
            </span>
            Stop Listening
          </>
        ) : (
          <><span>🎤</span> Speak Answer</>
        )}
      </button>
      {isListening && interimText && (
        <p className="text-xs italic pl-1 max-w-prose truncate" style={{ color: '#A78BFA' }}>
          {interimText}
        </p>
      )}
    </div>
  )
}
