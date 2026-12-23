import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

const ease = 'cubic-bezier(.22,.7,.22,1)'

// Run once per flight phase. The animation clock is independent of WebGL
// telemetry, so camera movement and the day/night cycle never restart it.
export default function useIslandEntrance(
  canvas: RefObject<HTMLCanvasElement | null>,
  arriving: boolean,
  failed: boolean,
  requestedDriving: boolean,
) {
  // The engine responds to the request immediately. Retain the outgoing HUD
  // until its last exit finishes, without cloning the canvas or its controls.
  const [driving, setDriving] = useState(requestedDriving)
  const wasDriving = useRef(driving)
  useLayoutEffect(() => {
    if (requestedDriving === driving) return
    const root = canvas.current?.closest('.appViewport--home')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!root || failed || arriving || !Element.prototype.animate || reduced.matches) {
      setDriving(requestedDriving)
      return
    }

    // Freeze any unfinished entrances so an interrupted reveal doesn't
    // continue brightening underneath the exit.
    const entering = root.getAnimations({ subtree: true }).filter((a) => a.id === 'island-entrance')
    entering.forEach((a) => a.pause())
    const exits: Animation[] = []
    const outgoing: HTMLElement[] = []
    function dismiss(selector: string, to: Keyframe, delay = 0, duration = 265) {
      root?.querySelectorAll<HTMLElement>(selector).forEach((element) => {
        element.inert = true
        outgoing.push(element)
        exits.push(
          element.animate([{}, { ...to, opacity: 0 }], {
            id: 'island-exit',
            delay,
            duration,
            easing: 'cubic-bezier(.45,0,.65,1)',
            fill: 'forwards',
          }),
        )
      })
    }

    const down = { translate: '0 min(22px, 2dvh)' }
    const right = { translate: 'min(24px, 3vw) 0' }
    const left = { translate: 'max(-28px, -3vw) 0' }
    dismiss('.drift__destinations', {}, 0, 180)
    dismiss('.drift__welcome, .drift__journey, .drift__passing', left, 25)
    dismiss('.drift__dashboard, .drift__touch, .drift__speed', down)
    dismiss('.drift__achievement, .drift__hit-toast', {})
    dismiss('.drift__map, .drift__clock, .drift__tools', right, 30)
    dismiss('.navRoot', { translate: '0 -12px' }, 55)
    dismiss('.drift__vignette', {}, 0, 320)

    let active = true
    const complete = () => {
      if (active) setDriving(requestedDriving)
    }
    reduced.addEventListener('change', complete)
    Promise.allSettled(exits.map((motion) => motion.finished)).then(complete)
    return () => {
      active = false
      reduced.removeEventListener('change', complete)
      exits.forEach((motion) => motion.cancel())
      entering.forEach((a) => {
        if (a.playState === 'paused') a.play()
      })
      outgoing.forEach((element) => {
        element.inert = false
      })
    }
  }, [canvas, arriving, failed, driving, requestedDriving])

  useLayoutEffect(() => {
    const root = canvas.current?.closest('.appViewport--home')
    const returning = wasDriving.current && !driving
    wasDriving.current = driving
    if (!root || failed || !Element.prototype.animate) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reduced.matches) return

    const animations = new Map<Element, Animation>()
    function reveal(
      selector: string,
      start: number,
      duration: number,
      from: Keyframe,
      stagger = 0,
    ) {
      root?.querySelectorAll(selector).forEach((element, index) => {
        if (element.matches(':focus-within')) return
        // Animate back to the underlying responsive style, including the
        // mobile map's centring transform and each landmark's anchor.
        const end = from.clipPath ? { clipPath: 'inset(0)' } : {}
        const motion = element.animate([{ opacity: 0, ...from }, end], {
          id: 'island-entrance',
          duration,
          delay: start + index * stagger,
          easing: ease,
          fill: 'backwards',
        })
        animations.set(element, motion)
        motion.onfinish = motion.oncancel = () => animations.delete(element)
      })
    }

    // Stay inside the safe margins even on a narrow or short viewport.
    const drop = { translate: '0 max(-14px, -2dvh)' }
    const rise = { translate: '0 min(16px, 2dvh)' }
    const slide = { translate: 'min(22px, 3vw) 0' }
    reveal('.navBrand', 0, 570, drop)
    reveal('.navMenuItem', 55, 500, drop, 38)
    reveal('.navActions', 170, 590, slide)
    reveal('.drift__tools', 230, 560, slide)
    if (arriving) {
      reveal('.flight__route', 240, 600, rise)
    } else if (driving) {
      reveal('.drift__vignette', 0, 520, {})
      reveal('.drift__journey', 90, 570, drop)
      reveal('.drift__clock', 300, 470, slide)
      reveal('.drift__speed', 165, 520, rise)
      reveal('.drift__map', 215, 540, slide)
      reveal('.drift__dashboard-actions', 120, 540, rise)
      reveal('.drift__dashboard-actions button', 175, 360, { scale: 0.85 }, 45)
      reveal('.drift__controls-note', 255, 480, rise)
      // The live joystick's hit area stays fixed, even on the first frame.
      reveal('.drift__touch', 60, 460, {})
      reveal('.drift__joystick-thumb', 130, 440, { scale: 0.6 })
      reveal('.drift__destinations', 720, 370, {})
    } else {
      reveal('.drift__vignette', 0, 680, {})
      reveal('.drift__eyebrow', 90, 560, rise)
      reveal(
        '.drift__title-line',
        125,
        740,
        {
          translate: '0 0.55em',
          clipPath: 'inset(0 0 100% 0)',
        },
        120,
      )
      reveal('.drift__welcome p', 380, 610, rise)
      reveal('.drift__clock', 360, 580, slide)
      reveal('.drift__welcome .drift__primary', 465, 620, rise)
      reveal('.drift__welcome .drift__primary .anticon:last-child', 690, 470, {
        translate: '-12px 0',
      })
      // Returning from the car, wait for the projected markers to spread
      // out before revealing them. The opening flight is already settled.
      reveal(
        '.drift__destinations button',
        returning ? 675 : 340,
        520,
        { scale: 0.65 },
        returning ? 34 : 55,
      )
      reveal('.drift__map', 545, 630, rise)
      reveal('.drift__map .anticon-compass', 610, 620, { rotate: '-75deg' })
      reveal('.drift__controls-note', 615, 560, rise)
    }

    const finish = () => {
      animations.forEach((animation) => animation.cancel())
      animations.clear()
    }
    // Keyboard focus should be visible immediately. Keep the pointer target
    // stationary between pointerdown and click on touch devices.
    const focus = (event: Event) => {
      if (!(event.target instanceof Element) || !event.target.matches(':focus-visible')) return
      const target = event.target
      animations.forEach((animation, el) => {
        if (el.contains(target)) animation.cancel()
      })
    }
    root.addEventListener('focusin', focus)
    reduced.addEventListener('change', finish)
    return () => {
      root.removeEventListener('focusin', focus)
      reduced.removeEventListener('change', finish)
      finish()
    }
  }, [canvas, arriving, failed, driving])

  return driving
}
