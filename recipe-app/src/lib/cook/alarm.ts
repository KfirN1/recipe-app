// Timer alarm: a WebAudio beep pattern plus vibration. No audio files needed.

let ctx: AudioContext | null = null

/**
 * iOS only lets audio start after a user gesture. Call this from the tap that starts a timer,
 * so the alarm can play later even if no one touches the screen.
 */
export function unlockAudio() {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return
  ctx ??= new AC()
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
}

/** Beeps `times` times (two short tones each) and vibrates when the device can. */
export function ringAlarm(times = 5) {
  try {
    navigator.vibrate?.([400, 200, 400, 200, 400, 200, 400])
  } catch {
    // vibrate can throw in some embedded browsers
  }
  unlockAudio()
  if (!ctx) return
  const start = ctx.currentTime + 0.05
  for (let i = 0; i < times; i++) {
    for (const [offset, freq] of [
      [0, 880],
      [0.2, 1175],
    ] as const) {
      const t = start + i * 0.9 + offset
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'square'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.17)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.18)
    }
  }
}
