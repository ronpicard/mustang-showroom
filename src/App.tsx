import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createAudio } from './audio.ts'
import type { ShowroomAudio } from './audio.ts'
import { stepPart } from './car/parts.ts'
import { nextPaint } from './car/paints.ts'
import type { CameraPreset, HingedPartId, PartId, Settings } from './car/types.ts'
import type { EngineApi, EngineEvents } from './render/engineApi.ts'
import AboutPanel from './ui/AboutPanel.tsx'
import Dock from './ui/Dock.tsx'
import GameCanvas from './ui/GameCanvas.tsx'
import HoverChip from './ui/HoverChip.tsx'
import InfoPanel from './ui/InfoPanel.tsx'
import { measureInsets } from './ui/insets.ts'
import PartsPanel from './ui/PartsPanel.tsx'
import { shortcutFor, type ShortcutAction } from './ui/shortcuts.ts'
import { loadSettings, safeLocalStorage, saveSettings } from './ui/storage.ts'
import Toolbar from './ui/Toolbar.tsx'

const ALL_SHUT: Record<HingedPartId, boolean> = { hood: false, doorLeft: false, doorRight: false, trunkLid: false }

/** Windows at least this wide show the parts list from the start. */
const ROOMY_WINDOW = '(min-width: 1360px) and (min-height: 600px)'
/** Below this the parts list and the part's details would squeeze the car, so they take turns. */
const ONE_PANEL_WINDOW = '(max-width: 1179px), (max-height: 499px)'
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

const matches = (query: string): boolean => window.matchMedia(query).matches

/** The app shell: owns the showroom's state and hands each change to the 3D engine and the sound. */
export default function App() {
  const [storage] = useState(() => safeLocalStorage())
  const [audio] = useState<ShowroomAudio>(() => createAudio())
  const [settings, setSettings] = useState<Settings>(() => loadSettings(storage))

  const [api, setApi] = useState<EngineApi | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)

  const [explode, setExplode] = useState(0)
  const [open, setOpen] = useState(ALL_SHUT)
  // The showroom opens with the turntable turning, the lights on and the engine running.
  const [turntable, setTurntable] = useState(() => !matches(REDUCED_MOTION))
  const [headlights, setHeadlights] = useState(true)
  const [engineRunning, setEngineRunning] = useState(true)
  const [cameraPreset, setCameraPreset] = useState<CameraPreset | 'custom' | 'part'>('showcase')
  const [selected, setSelected] = useState<PartId | null>(null)
  const [lastSelected, setLastSelected] = useState<PartId | null>(null)
  const [hovered, setHovered] = useState<PartId | null>(null)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [partsOpen, setPartsOpen] = useState(() => matches(ROOMY_WINDOW))
  const [touched, setTouched] = useState(false)

  const engineRunningRef = useRef(engineRunning)
  engineRunningRef.current = engineRunning

  useEffect(() => () => audio.dispose(), [audio])

  // Hand a new engine everything it needs to know; later changes go through the handlers below.
  useEffect(() => {
    if (!api) return
    api.setPaint(settings.paint)
    api.setTurntable(turntable)
    api.setHeadlights(headlights)
    api.setEngineRunning(engineRunning)
    audio.setMuted(settings.muted)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api])

  useEffect(() => {
    if (!api) return
    const query = window.matchMedia(REDUCED_MOTION)
    const apply = (): void => api.setReducedMotion(query.matches)
    apply()
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [api])

  // Browsers allow sound only after a gesture. The engine is already running silently by then, so
  // its sound starts at that moment.
  useEffect(() => {
    function unlock() {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
      setTouched(true)
      audio.resume()
      if (engineRunningRef.current) audio.setEngine(true)
    }
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [audio])

  useEffect(() => {
    if (!api) return
    const onVisibility = (): void => {
      api.setPaused(document.hidden)
      if (document.hidden) revEnd()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [api])

  // The car is fitted to whatever the bars and panels leave free. Sizes are measured as laid out,
  // so the picture starts moving together with a panel rather than after it.
  useLayoutEffect(() => {
    api?.setViewInsets(measureInsets())
  }, [api, partsOpen, selected])
  useEffect(() => {
    if (!api) return
    const update = (): void => api.setViewInsets(measureInsets())
    const observer = new ResizeObserver(update)
    document.querySelectorAll('[data-docked]').forEach((element) => observer.observe(element))
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [api])

  function deselect() {
    if (selected === null) return
    setSelected(null)
    api?.setSelected(null)
    api?.focusPart(null)
  }

  function selectPart(id: PartId) {
    if (id === selected) {
      deselect()
      return
    }
    setSelected(id)
    setLastSelected(id)
    if (matches(ONE_PANEL_WINDOW)) setPartsOpen(false)
    api?.setSelected(id)
    api?.focusPart(id)
  }

  function toggleParts() {
    const next = !partsOpen
    setPartsOpen(next)
    if (next && matches(ONE_PANEL_WINDOW)) deselect()
  }

  function chooseCamera(preset: CameraPreset) {
    // A ghosted car makes a poor view, so choosing one lets go of the part.
    if (selected !== null) {
      setSelected(null)
      api?.setSelected(null)
    }
    setCameraPreset(preset)
    api?.setCameraPreset(preset)
    if (preset === 'engine') setPartOpen('hood', true)
  }

  function setPartOpen(part: HingedPartId, value: boolean) {
    setOpen((current) => ({ ...current, [part]: value }))
    api?.setOpen(part, value)
  }

  function toggleDoors() {
    const next = !(open.doorLeft && open.doorRight)
    setPartOpen('doorLeft', next)
    setPartOpen('doorRight', next)
  }

  function changeExplode(value: number) {
    setExplode(value)
    api?.setExplode(value / 100)
  }

  function toggleHeadlights() {
    setHeadlights(!headlights)
    api?.setHeadlights(!headlights)
  }

  function toggleEngine() {
    if (engineRunning) revEnd()
    setEngineRunning(!engineRunning)
    api?.setEngineRunning(!engineRunning)
    audio.setEngine(!engineRunning)
  }

  function revStart() {
    if (!engineRunning) return
    audio.setThrottle(1)
    api?.setThrottle(1)
  }

  function revEnd() {
    audio.setThrottle(0)
    api?.setThrottle(0)
  }

  function toggleTurntable() {
    setTurntable(!turntable)
    api?.setTurntable(!turntable)
  }

  function changeSettings(next: Settings) {
    setSettings(next)
    saveSettings(storage, next)
    audio.setMuted(next.muted)
    api?.setPaint(next.paint)
  }

  const actions: Record<Exclude<ShortcutAction, 'rev'>, () => void> = {
    explode: () => changeExplode(explode > 0 ? 0 : 100),
    hood: () => setPartOpen('hood', !open.hood),
    doors: toggleDoors,
    trunk: () => setPartOpen('trunkLid', !open.trunkLid),
    headlights: toggleHeadlights,
    engine: toggleEngine,
    turntable: toggleTurntable,
    paint: () => changeSettings({ ...settings, paint: nextPaint(settings.paint) }),
    mute: () => changeSettings({ ...settings, muted: !settings.muted }),
    parts: toggleParts,
    about: () => setAboutOpen(true),
    escape: () => {
      if (selected !== null) deselect()
      else if (matches(ONE_PANEL_WINDOW)) setPartsOpen(false)
    },
  }

  function onKeyDown(event: KeyboardEvent) {
    // The dialog has its own keys, and typing in the search box is just typing.
    if (aboutOpen) return
    const target = event.target instanceof Element ? event.target : null
    if (target?.matches('input:not([type="range"]), textarea, select')) {
      if (event.key === 'Escape') (target as HTMLElement).blur()
      return
    }
    const shortcut = shortcutFor(event)
    if (!shortcut) return
    if ('camera' in shortcut) {
      if (!event.repeat) chooseCamera(shortcut.camera)
      return
    }
    if (shortcut.action === 'rev') {
      // Space still presses a button that was reached with the keyboard.
      if (target?.matches('button:focus-visible, a:focus-visible')) return
      event.preventDefault()
      if (!event.repeat) revStart()
      return
    }
    if (!event.repeat) actions[shortcut.action]()
  }

  // The listeners are attached once and always reach the newest handlers.
  const latest = useRef({ onKeyDown, revEnd })
  latest.current = { onKeyDown, revEnd }
  useEffect(() => {
    const down = (event: KeyboardEvent): void => latest.current.onKeyDown(event)
    const up = (event: KeyboardEvent): void => {
      if (event.key === ' ') latest.current.revEnd()
    }
    const blur = (): void => latest.current.revEnd()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])

  const events: EngineEvents = {
    onHover: setHovered,
    onPick: (id) => (id === null ? deselect() : selectPart(id)),
    onCamera: setCameraPreset,
    onSound: (name, intensity) => audio.play(name, intensity),
    onReady: () => setReady(true),
  }

  return (
    <div className={`app${ready ? ' app-ready' : ''}`}>
      <GameCanvas events={events} onReady={setApi} onError={() => setFailed(true)} />

      <Toolbar
        cameraPreset={cameraPreset}
        onCameraPreset={chooseCamera}
        partsOpen={partsOpen}
        onToggleParts={toggleParts}
        turntable={turntable}
        onToggleTurntable={toggleTurntable}
        headlights={headlights}
        onToggleHeadlights={toggleHeadlights}
        muted={settings.muted}
        onToggleMute={actions.mute}
        onOpenAbout={actions.about}
      />

      <Dock
        hidden={matches(ONE_PANEL_WINDOW) && matches('(max-width: 699px)') && (partsOpen || selected !== null)}
        paint={settings.paint}
        onSelectPaint={(paint) => changeSettings({ ...settings, paint })}
        explode={explode}
        onExplode={changeExplode}
        open={open}
        onToggleHood={actions.hood}
        onToggleDoors={toggleDoors}
        onToggleTrunk={actions.trunk}
        engineRunning={engineRunning}
        onToggleEngine={toggleEngine}
        onRevStart={revStart}
        onRevEnd={revEnd}
        partsOpen={partsOpen}
        onToggleParts={toggleParts}
      />

      <PartsPanel selected={selected} onSelect={selectPart} open={partsOpen} onClose={() => setPartsOpen(false)} />
      <InfoPanel
        selected={selected}
        last={lastSelected}
        open={open}
        onStep={(direction) => selected && selectPart(stepPart(selected, direction))}
        onToggleOpen={(part) => setPartOpen(part, !open[part])}
        onClose={deselect}
      />

      {ready && !touched && <p className="hint">Drag to look round. Pick any part to read about it.</p>}
      {hovered && hovered !== selected && <HoverChip id={hovered} />}
      {!ready && !failed && <p className="loading" role="status">Opening the showroom</p>}
      {failed && (
        <p className="failed" role="alert">
          The 3D view could not start. It needs WebGL 2, which this browser has switched off or does not support.
        </p>
      )}
      {aboutOpen && <AboutPanel onClose={() => setAboutOpen(false)} />}
    </div>
  )
}
