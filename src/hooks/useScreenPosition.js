import { useCallback, useEffect, useRef } from 'react'

// 스크롤이 멈춘 뒤에만 저장한다 (Safari는 replaceState를 자주 부르면 막는다)
const SAVE_DELAY_MS = 400
// 위치를 맞춘 뒤에도 글꼴·관람료가 들어오며 높이가 바뀌므로 잠잠해질 때까지 맞춘다
const SETTLE_MS = 1000
const RESTORE_LIMIT_MS = 30 * 1000
const MAX_VISIBLE_COUNT = 1000

// 이 화면에서 '더보기'로 펼쳐 둔 개수. 저장된 값이 없으면 fallback
export function getSavedVisibleCount(fallback) {
  const count = window.history.state?.visibleCount

  return Number.isInteger(count) && count > fallback
    ? Math.min(count, MAX_VISIBLE_COUNT)
    : fallback
}

// 보던 위치와 펼쳐 둔 개수를 방문 기록(history.state)에 저장해,
// 새로고침하거나 뒤로가기로 돌아왔을 때 그 자리를 보여준다
export function useScreenPosition(visibleCount) {
  const countRef = useRef(visibleCount)
  const stopRestoreRef = useRef(null)
  const saveTimerRef = useRef(null)

  const savePosition = useCallback(() => {
    // 되돌리는 중에는 아직 맨 위라서 저장된 위치를 덮어쓰지 않는다
    if (stopRestoreRef.current) return

    window.history.replaceState(
      {
        ...window.history.state,
        visibleCount: countRef.current,
        scrollY: Math.round(window.scrollY),
      },
      ''
    )
  }, [])

  const scheduleSave = useCallback(() => {
    clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(savePosition, SAVE_DELAY_MS)
  }, [savePosition])

  // 목록·검색 결과는 늦게 도착하므로, 페이지가 길어질 때마다 다시 맞춘다.
  // 사용자가 직접 움직이면 바로 멈춘다
  const restorePosition = useCallback(() => {
    stopRestoreRef.current?.()

    const target = window.history.state?.scrollY

    if (!Number.isFinite(target)) return

    const userEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown']

    let settleTimer

    function move() {
      const root = document.documentElement

      window.scrollTo({ top: target, behavior: 'instant' })
      clearTimeout(settleTimer)

      if (root.scrollHeight - window.innerHeight >= target) {
        settleTimer = setTimeout(stop, SETTLE_MS)
      }
    }

    const observer = new ResizeObserver(move)
    const timer = setTimeout(stop, RESTORE_LIMIT_MS)
    // 바뀐 화면이 그려진 다음에 맞춘다
    const frame = requestAnimationFrame(() => observer.observe(document.body))

    function stop() {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      clearTimeout(settleTimer)
      observer.disconnect()
      userEvents.forEach((name) => window.removeEventListener(name, stop))
      stopRestoreRef.current = null
    }

    userEvents.forEach((name) =>
      window.addEventListener(name, stop, { passive: true })
    )
    stopRestoreRef.current = stop
  }, [])

  useEffect(() => {
    // 브라우저는 목록이 도착하기 전에 위치를 맞추려다 실패하므로 직접 맞춘다
    window.history.scrollRestoration = 'manual'
    restorePosition()

    window.addEventListener('scroll', scheduleSave, { passive: true })
    window.addEventListener('pagehide', savePosition)

    return () => {
      clearTimeout(saveTimerRef.current)
      stopRestoreRef.current?.()
      window.removeEventListener('scroll', scheduleSave)
      window.removeEventListener('pagehide', savePosition)
    }
  }, [restorePosition, savePosition, scheduleSave])

  useEffect(() => {
    if (countRef.current === visibleCount) return

    // 탭을 옮기면 개수도 처음으로 돌아가는데, 바로 저장하면 아직 바뀌지 않은
    // 이전 화면의 기록을 덮어쓰므로 조금 뒤에 저장한다
    countRef.current = visibleCount
    scheduleSave()
  }, [visibleCount, scheduleSave])

  return { savePosition, restorePosition }
}
