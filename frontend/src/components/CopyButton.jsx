import { useState } from 'react'

export function CopyButton({ label = 'Copy to Evaluate', getPrompt, onCopied, variant = 'default' }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    await navigator.clipboard.writeText(getPrompt())
    setCopied(true)
    onCopied?.()
    setTimeout(() => setCopied(false), 2000)
  }

  let style
  if (copied)
    style = { background: '#ECFDF5', border: '1.5px solid #A7F3D0', color: '#065F46' }
  else if (variant === 'followup')
    style = { background: '#EFF6FF', border: '1.5px solid #BFDBFE', color: '#1D4ED8' }
  else
    style = { background: '#F5F0FF', border: '1.5px solid #DDD6FE', color: '#5B21B6' }

  return (
    <button
      onClick={handleCopy}
      className="text-xs px-2.5 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap"
      style={style}
    >
      {copied ? '✓ Copied!' : label}
    </button>
  )
}
