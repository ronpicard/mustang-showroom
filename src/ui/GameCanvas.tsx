import { useEffect, useRef } from 'react'
import type { EngineApi, EngineEvents } from '../render/engineApi.ts'
import { createEngine } from '../render/Engine.ts'

interface GameCanvasProps {
  events: EngineEvents
  onReady: (api: EngineApi | null) => void
  /** The browser could not give us a WebGL context. */
  onError: () => void
}

/**
 * Owns the canvas and the 3D engine's lifecycle. The engine is created exactly once per real
 * mount and disposed on unmount, which also makes this safe under React StrictMode's
 * double-invoke: the effect runs create -> dispose -> create, and each create/dispose pair is
 * self-contained.
 *
 * `events` is forwarded through a ref so the engine (built once) always calls the latest
 * versions of the callbacks, even though the engine itself is never recreated when the parent
 * re-renders with a new `events` object.
 */
export default function GameCanvas({ events, onReady, onError }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const eventsRef = useRef(events)
  eventsRef.current = events

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const stableEvents: EngineEvents = {
      onHover: (id) => eventsRef.current.onHover(id),
      onPick: (id) => eventsRef.current.onPick(id),
      onCamera: (preset) => eventsRef.current.onCamera(preset),
      onSound: (name, intensity) => eventsRef.current.onSound(name, intensity),
      onReady: () => eventsRef.current.onReady(),
    }

    let api: EngineApi
    try {
      api = createEngine(canvas, stableEvents)
    } catch (error) {
      console.error('The 3D engine could not start', error)
      onError()
      return
    }
    onReady(api)

    return () => {
      onReady(null)
      api.dispose()
    }
    // Intentionally mount-once: the engine is created for the lifetime of this component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <canvas ref={canvasRef} className="game-canvas" role="img" aria-label="A 1969 Ford Mustang fastback in a studio. Drag to look round it." />
}
