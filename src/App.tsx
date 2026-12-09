import { useCallback, useEffect, useRef, useState } from "react"
import { Info, Maximize, Minus, Pause, Play, Plus, RotateCcw } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Kbd } from "@/components/ui/kbd"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { Toaster } from "@/components/ui/sonner"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { toast } from "sonner"

const PRESETS = [1, 2, 3, 5, 10, 15, 20, 30]

function fmt(s: number) {
  const t = Math.max(0, Math.round(s))
  const m = Math.floor(t / 60)
  const ss = t % 60
  return `${m < 10 ? "0" : ""}${m}:${ss < 10 ? "0" : ""}${ss}`
}

function initialTotal() {
  try {
    const saved = parseInt(localStorage.getItem("classtimer_total") || "", 10)
    if (saved > 0 && saved <= 5999) return saved
  } catch {
    /* storage unavailable */
  }
  return 300
}

export default function App() {
  const [total, setTotalState] = useState<number>(initialTotal)
  const [remaining, setRemaining] = useState<number>(initialTotal)
  const [running, setRunning] = useState(false)
  const [finished, setFinished] = useState(false)
  const [soundOn, setSoundOn] = useState(true)
  const [overtimeOn, setOvertimeOn] = useState(true)
  const [customMin, setCustomMin] = useState("")
  const [customSec, setCustomSec] = useState("")

  const endAtRef = useRef(0)
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const audioRef = useRef<AudioContext | null>(null)
  const minInputRef = useRef<HTMLInputElement>(null)
  const runningRef = useRef(false)
  const finishedRef = useRef(false)
  const overtimeRef = useRef(true)
  const soundRef = useRef(true)
  const totalRef = useRef(total)
  totalRef.current = total
  overtimeRef.current = overtimeOn
  soundRef.current = soundOn

  const warmAudio = useCallback(() => {
    try {
      audioRef.current =
        audioRef.current ||
        new (window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext)()
      if (audioRef.current.state === "suspended") void audioRef.current.resume()
    } catch {
      /* audio unavailable */
    }
  }, [])

  const chime = useCallback(() => {
    if (!soundRef.current) return
    warmAudio()
    const ctx = audioRef.current
    if (!ctx) return
    try {
      ;[523.25, 659.25, 783.99].forEach((freq, i) => {
        const o = ctx.createOscillator()
        const g = ctx.createGain()
        o.type = "sine"
        o.frequency.value = freq
        const t = ctx.currentTime + i * 0.22
        g.gain.setValueAtTime(0.0001, t)
        g.gain.exponentialRampToValueAtTime(0.25, t + 0.03)
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9)
        o.connect(g)
        g.connect(ctx.destination)
        o.start(t)
        o.stop(t + 1)
      })
    } catch {
      /* audio unavailable */
    }
  }, [warmAudio])

  const stopTick = useCallback(() => {
    if (tickRef.current) {
      clearInterval(tickRef.current)
      tickRef.current = null
    }
  }, [])

  const pause = useCallback(() => {
    runningRef.current = false
    setRunning(false)
    stopTick()
  }, [stopTick])

  const setTotal = useCallback(
    (sec: number) => {
      const clamped = Math.max(1, Math.min(5999, Math.round(sec)))
      pause()
      finishedRef.current = false
      setFinished(false)
      setTotalState(clamped)
      totalRef.current = clamped
      setRemaining(clamped)
      try {
        localStorage.setItem("classtimer_total", String(clamped))
      } catch {
        /* storage unavailable */
      }
    },
    [pause]
  )

  const start = useCallback(() => {
    if (runningRef.current) return
    warmAudio()
    let rem = remaining
    if (finishedRef.current || rem <= 0) {
      finishedRef.current = false
      setFinished(false)
      rem = totalRef.current
      setRemaining(rem)
    }
    runningRef.current = true
    setRunning(true)
    endAtRef.current = Date.now() + rem * 1000
    stopTick()
    tickRef.current = setInterval(() => {
      const left = (endAtRef.current - Date.now()) / 1000
      if (left <= 0 && !finishedRef.current) {
        finishedRef.current = true
        setFinished(true)
        chime()
        if (!overtimeRef.current) {
          setRemaining(0)
          runningRef.current = false
          setRunning(false)
          stopTick()
          return
        }
      }
      setRemaining(left)
    }, 100)
  }, [remaining, chime, stopTick, warmAudio])

  const toggleStartPause = useCallback(() => {
    if (runningRef.current) pause()
    else start()
  }, [pause, start])

  const addMinute = useCallback(() => {
    if (finishedRef.current) {
      finishedRef.current = false
      setFinished(false)
    }
    const next = remaining + 60
    setRemaining(next)
    if (next > totalRef.current) {
      setTotalState(next)
      totalRef.current = next
    }
    if (runningRef.current) endAtRef.current += 60000
  }, [remaining])

  const minusMinute = useCallback(() => {
    if (finishedRef.current) return
    // Untouched timer (not running, remaining === total): shrink the total,
    // exactly as v1.9.1 did.
    if (!running && remaining === total) {
      if (total > 60) setTotal(total - 60)
      return
    }
    setRemaining(Math.max(1, remaining - 60))
    if (runningRef.current) endAtRef.current -= 60000
  }, [finished, running, remaining, total, setTotal])

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else if (document.documentElement.requestFullscreen)
      void document.documentElement.requestFullscreen()
  }, [])

  const applyCustom = useCallback(() => {
    const m = parseInt(customMin || "0", 10) || 0
    const s = parseInt(customSec || "0", 10) || 0
    const tot = m * 60 + s
    if (tot > 0) {
      setTotal(tot)
      setCustomMin("")
      setCustomSec("")
    } else {
      toast.error("Enter minutes or seconds first.", { duration: 6000 })
      minInputRef.current?.focus()
    }
  }, [customMin, customSec, setTotal])

  // Keyboard shortcuts — same guards as v1.9.1: inert while typing in an
  // input, and Space never double-fires from a focused button.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target.tagName === "INPUT") return
      if (e.code === "Space") {
        if (target.closest && target.closest("button")) return
        e.preventDefault()
        toggleStartPause()
      } else if (e.key === "-" || e.key === "_") minusMinute()
      else if (e.key === "+" || e.key === "=") addMinute()
      else if (e.key === "r" || e.key === "R") setTotal(totalRef.current)
      else if (e.key === "f" || e.key === "F") toggleFullscreen()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [toggleStartPause, minusMinute, addMinute, setTotal, toggleFullscreen])

  useEffect(() => stopTick, [stopTick])

  // Derived display state
  const frac = total > 0 ? remaining / total : 0
  const stage: "green" | "amber" | "red" = finished
    ? "red"
    : frac > 0.5
      ? "green"
      : frac > 0.2
        ? "amber"
        : "red"
  const stageLabel = finished
    ? "Time's up"
    : running
      ? stage === "green"
        ? "On track"
        : stage === "amber"
          ? "Halfway there"
          : "Almost done"
      : remaining === total
        ? "Ready"
        : "Paused"
  const display =
    finished && overtimeOn ? `+${fmt(-remaining)}` : finished ? "00:00" : fmt(remaining)
  const derivedFeedback = finished
    ? overtimeOn
      ? "Overtime — wrap up and finish up"
      : ""
    : running
      ? ""
      : remaining === total
        ? ""
        : "Paused — press Start to continue"
  const shownFeedback = derivedFeedback
  const badgeVariant =
    stageLabel === "Time's up" || stageLabel === "Almost done"
      ? "destructive"
      : stageLabel === "Halfway there" || stageLabel === "Paused"
        ? "secondary"
        : stageLabel === "Ready"
          ? "outline"
          : "default"
  const progressValue = finished ? 0 : Math.max(0, Math.min(100, frac * 100))
  const timerActive = running || finished || remaining < total
  // Digit colour stages (Ray, 2026-11-25): orange once half the time is
  // gone, red in the last 10 seconds and when time is up.
  const digitColor = !timerActive
    ? ""
    : finished || remaining <= 10
      ? "text-red-600"
      : remaining <= total / 2
        ? "text-orange-500"
        : ""

  useEffect(() => {
    document.title = timerActive
      ? `ClassTimer+ | ${display}`
      : "Teacher Tools: ClassTimer+"
  }, [timerActive, display])

  const startLabel = running ? "Pause" : remaining < total && !finished ? "Resume" : "Start"
  const presetValue = PRESETS.includes(total / 60) ? String(total / 60) : ""

  return (
    <TooltipProvider>
      <Toaster position="bottom-right" toastOptions={{ duration: 3500 }} />
      <div className="flex h-svh flex-col items-center overflow-hidden bg-background px-4 py-3 text-foreground [@media(max-height:640px)]:py-2">
        <header className="flex w-full max-w-4xl shrink-0 flex-col items-center gap-1 text-center">
          <Badge variant="secondary">Teacher Tools</Badge>
          <h1 className="text-2xl font-bold tracking-tight [@media(max-height:768px)]:text-xl">ClassTimer+</h1>
          <p className="max-w-xl text-xs text-muted-foreground [@media(max-height:768px)]:hidden">
            The calm countdown timer for your classroom screen — time the whole
            class can see, without the alarm-clock stress.
          </p>
        </header>

        <main className="flex w-full min-h-0 flex-1 justify-center pt-3 [@media(max-height:640px)]:pt-2">
          <Card className="flex h-full w-full max-w-4xl flex-col gap-2 py-3 [@media(max-height:640px)]:gap-1 [@media(max-height:640px)]:py-2">
            <CardHeader>
              <div className="flex items-start justify-end gap-4">
                <div className="flex items-center gap-3">
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button variant="outline" size="icon" aria-label="How to use ClassTimer+">
                        <Info />
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>How to use</DialogTitle>
                        <DialogDescription>
                          ClassTimer+ in four steps.
                        </DialogDescription>
                      </DialogHeader>
                      <ol className="list-decimal space-y-2 pl-5 text-sm">
                        <li>Pick a preset, or type a custom time and press Set.</li>
                        <li>
                          Press Start. The stage badge changes as time runs down —
                          on track, then halfway, then almost done.
                        </li>
                        <li>
                          Use − 1 min / + 1 min to adjust, even while the timer is
                          running.
                        </li>
                        <li>
                          At zero the chime sounds. If overtime is on, the timer
                          keeps counting up so you can wrap up calmly.
                        </li>
                      </ol>
                      <Separator />
                      <div className="flex flex-col gap-2 text-sm text-muted-foreground">
                        <span className="flex items-center gap-2">
                          <Kbd>Space</Kbd> Start / pause
                        </span>
                        <span className="flex items-center gap-2">
                          <Kbd>−</Kbd> <Kbd>+</Kbd> One minute
                        </span>
                        <span className="flex items-center gap-2">
                          <Kbd>R</Kbd> Reset
                        </span>
                        <span className="flex items-center gap-2">
                          <Kbd>F</Kbd> Fullscreen
                        </span>
                      </div>
                    </DialogContent>
                  </Dialog>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={toggleFullscreen}
                        aria-label="Fullscreen"
                      >
                        <Maximize />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Fullscreen</TooltipContent>
                  </Tooltip>
                </div>
              </div>
            </CardHeader>

            <CardContent className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-hidden [@media(max-height:768px)]:gap-0.5">
              <Badge variant={badgeVariant} className="shrink-0">
                {stageLabel}
              </Badge>

              <div className="flex h-[clamp(3.5rem,15vmin,9.5rem)] shrink-0 items-center justify-center [@media(max-height:768px)]:h-[clamp(2.75rem,9vmin,9.5rem)]">
                <span
                  className={`max-w-full text-[clamp(3rem,14vmin,9rem)] leading-none font-bold tabular-nums tracking-tight transition-colors duration-500 [@media(max-height:768px)]:text-[clamp(2.5rem,8.5vmin,9rem)] ${digitColor}`}
                >
                  {display}
                </span>
              </div>

              <p className="flex h-5 w-full shrink-0 items-center justify-center text-center text-sm whitespace-nowrap text-muted-foreground [@media(max-height:640px)]:h-4">
                {shownFeedback || "\u00A0"}
              </p>
              <div className="sr-only" aria-live="polite">
                {stageLabel}, {display}
              </div>

              <Progress value={progressValue} className="h-3 w-full [@media(max-height:640px)]:h-2" aria-label="Time remaining" />

              <div className="min-h-0 flex-1" />

              <Separator />

              <div className="min-h-0 flex-1" />

              <div className="flex w-full shrink-0 flex-col items-center gap-3 [@media(max-height:768px)]:gap-2">
                <Label className="text-base font-semibold text-foreground [@media(max-height:768px)]:text-sm">Time</Label>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  spacing={3}
                  className="flex-wrap justify-center"
                  value={presetValue}
                  onValueChange={(value) => {
                    if (value) setTotal(parseInt(value, 10) * 60)
                  }}
                  aria-label="Preset times"
                >
                  {PRESETS.map((min) => (
                    <ToggleGroupItem key={min} value={String(min)} className="px-4 py-1.5 [@media(max-height:640px)]:py-0.5">
                      {min} min
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>

                <div className="flex flex-col items-center gap-3 [@media(max-height:768px)]:gap-2">
                  <Label className="text-base font-semibold text-foreground [@media(max-height:768px)]:text-sm">Custom</Label>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <Input
                      id="custom-min"
                      ref={minInputRef}
                      type="number"
                      min={0}
                      max={999}
                      placeholder="min"
                      aria-label="Custom minutes"
                      inputMode="numeric"
                      value={customMin}
                      onChange={(e) => setCustomMin(e.target.value)}
                      className="h-11 w-24 text-center [@media(max-height:768px)]:h-10"
                    />
                    <Input
                      id="custom-sec"
                      type="number"
                      min={0}
                      max={59}
                      placeholder="sec"
                      aria-label="Custom seconds"
                      inputMode="numeric"
                      value={customSec}
                      onChange={(e) => setCustomSec(e.target.value)}
                      className="h-11 w-24 text-center [@media(max-height:768px)]:h-10"
                    />
                    <Button size="lg" variant="secondary" className="w-24" onClick={applyCustom}>
                      Set
                    </Button>
                  </div>
                </div>
              </div>

              <div className="min-h-0 flex-1" />

              <Separator />

              <div className="min-h-0 flex-1" />

              <div className="flex shrink-0 flex-col items-center gap-3 [@media(max-height:768px)]:gap-2">
                <Label className="text-base font-semibold text-foreground [@media(max-height:768px)]:text-sm">Adjust</Label>
                <ButtonGroup>
                  <Button variant="outline" className="w-24 [@media(max-height:640px)]:h-8" onClick={minusMinute} title="Take away one minute">
                    <Minus /> 1 min
                  </Button>
                  <Button variant="outline" className="w-24 [@media(max-height:640px)]:h-8" onClick={addMinute} title="Add one minute">
                    <Plus /> 1 min
                  </Button>
                </ButtonGroup>
              </div>

              <div className="flex shrink-0 flex-wrap items-center justify-center gap-3">
                <Button size="lg" className="w-36 [@media(max-height:640px)]:h-9" onClick={toggleStartPause}>
                  {running ? <Pause /> : <Play />}
                  {startLabel}
                </Button>
                <Button size="lg" variant="outline" className="w-32 [@media(max-height:640px)]:h-9" onClick={() => setTotal(total)}>
                  <RotateCcw /> Reset
                </Button>
              </div>

              <div className="min-h-0 flex-1" />

              <Separator />

              <div className="min-h-0 flex-1" />

              <div className="flex shrink-0 flex-wrap items-center justify-center gap-6">
                <div className="flex items-center gap-2">
                  <Switch id="sound" checked={soundOn} onCheckedChange={setSoundOn} />
                  <Label htmlFor="sound">Gentle chime at zero</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch id="overtime" checked={overtimeOn} onCheckedChange={setOvertimeOn} />
                  <Label htmlFor="overtime">Count overtime after zero</Label>
                </div>
              </div>
            </CardContent>

            <CardFooter className="flex flex-col items-center gap-3">
              <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground [@media(max-height:620px)]:hidden">
                <span className="flex items-center gap-1.5">
                  <Kbd>Space</Kbd> Start / pause
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>−</Kbd> <Kbd>+</Kbd> One minute
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>R</Kbd> Reset
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>F</Kbd> Fullscreen
                </span>
              </div>
            </CardFooter>
          </Card>
        </main>

        <footer className="shrink-0 pt-3 text-center text-xs text-muted-foreground [@media(max-height:640px)]:pt-2">
          © 2026{" "}
          <Button variant="link" size="sm" className="h-auto p-0 text-xs" asChild>
            <a href="https://rayjoshuaa-portfolio.pages.dev" target="_blank" rel="noopener noreferrer">
              Ray Joshua
            </a>
          </Button>
          . All rights reserved.
        </footer>
      </div>
    </TooltipProvider>
  )
}
