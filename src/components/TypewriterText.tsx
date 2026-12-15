import { useEffect, useState } from "react"

type Props = {
  text: string
  className?: string
  /** ms per character */
  speed?: number
  onDone?: () => void
  /** Skip animation (history messages) */
  instant?: boolean
}

export function TypewriterText({
  text,
  className,
  speed = 14,
  onDone,
  instant = false,
}: Props) {
  const [shown, setShown] = useState(instant ? text : "")

  useEffect(() => {
    if (instant) {
      setShown(text)
      onDone?.()
      return
    }

    setShown("")
    let i = 0
    const id = window.setInterval(() => {
      i += 1
      setShown(text.slice(0, i))
      if (i >= text.length) {
        window.clearInterval(id)
        onDone?.()
      }
    }, speed)

    return () => window.clearInterval(id)
  }, [text, speed, instant, onDone])

  return (
    <span className={className}>
      {shown}
      {!instant && shown.length < text.length ? (
        <span className="ml-0.5 inline-block w-[0.4ch] animate-pulse bg-brand-coral/70 align-baseline">
          &nbsp;
        </span>
      ) : null}
    </span>
  )
}
