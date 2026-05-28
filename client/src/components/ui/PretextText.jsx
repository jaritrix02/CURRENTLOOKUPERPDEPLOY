import { useEffect, useMemo, useRef, useState } from 'react'
import { layoutWithLines, prepareWithSegments } from '@chenglou/pretext'

const px = value => (typeof value === 'number' ? `${value}px` : value)
const numericSize = value => Number.parseFloat(String(value).replace('px', '')) || 14

const getAvailableWidth = (element) => {
  if (!element || typeof window === 'undefined') return 0

  const source = element.parentElement || element
  const sourceWidth = source.getBoundingClientRect().width
  const maxWidth = Number.parseFloat(window.getComputedStyle(element).maxWidth)
  const boundedWidth = Number.isFinite(maxWidth) ? Math.min(sourceWidth, maxWidth) : sourceWidth

  return Math.floor(boundedWidth)
}

export default function PretextText({
  as: Component = 'span',
  text,
  children,
  className = '',
  style,
  width,
  fontSize = 14,
  fontFamily = 'Inter, system-ui, sans-serif',
  fontWeight = 500,
  lineHeight = 20,
  whiteSpace = 'normal',
  wordBreak = 'normal',
  letterSpacing = 0,
  wrapBelowWidth = 360,
}) {
  const ref = useRef(null)
  const [measuredWidth, setMeasuredWidth] = useState(width || 0)
  const content = String(text ?? children ?? '')
  const lineHeightPx = typeof lineHeight === 'number' && lineHeight <= 4
    ? Math.round(numericSize(fontSize) * lineHeight)
    : numericSize(lineHeight)

  useEffect(() => {
    if (width) {
      setMeasuredWidth(width)
      return undefined
    }

    const element = ref.current
    if (!element) return undefined

    const updateWidth = () => setMeasuredWidth(getAvailableWidth(element))
    updateWidth()

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateWidth)
      return () => window.removeEventListener('resize', updateWidth)
    }

    const source = element.parentElement || element
    const observer = new ResizeObserver(([entry]) => {
      const maxWidth = Number.parseFloat(window.getComputedStyle(element).maxWidth)
      const boundedWidth = Number.isFinite(maxWidth)
        ? Math.min(entry.contentRect.width, maxWidth)
        : entry.contentRect.width
      setMeasuredWidth(Math.floor(boundedWidth))
    })
    observer.observe(source)
    window.addEventListener('resize', updateWidth)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updateWidth)
    }
  }, [width])

  const lines = useMemo(() => {
    const shouldUsePretext = !wrapBelowWidth || measuredWidth <= wrapBelowWidth

    if (!shouldUsePretext || !content || !measuredWidth || measuredWidth < 1 || typeof document === 'undefined') {
      return null
    }

    const font = `${fontWeight} ${px(fontSize)} ${fontFamily}`
    const prepared = prepareWithSegments(content, font, { whiteSpace, wordBreak, letterSpacing })
    return layoutWithLines(prepared, measuredWidth, lineHeightPx).lines
  }, [content, fontFamily, fontSize, fontWeight, measuredWidth, lineHeightPx, whiteSpace, wordBreak, letterSpacing, wrapBelowWidth])

  if (!lines) {
    return (
      <Component ref={ref} className={className} style={style}>
        {content}
      </Component>
    )
  }

  return (
    <Component
      ref={ref}
      className={className}
      style={{
        ...style,
        display: 'block',
        minHeight: `${Math.max(lineHeightPx, lines.length * lineHeightPx)}px`,
      }}
    >
      {lines.map((line, index) => (
        <span key={`${line.start.segmentIndex}-${line.start.graphemeIndex}-${index}`} style={{ display: 'block', lineHeight: `${lineHeightPx}px` }}>
          {line.text || '\u00a0'}
        </span>
      ))}
    </Component>
  )
}
