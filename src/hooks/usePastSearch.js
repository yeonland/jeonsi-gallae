import { useEffect, useState } from 'react'
import { searchPastExhibitions } from '../api/cultureApi'
import { getTodayString } from '../utils/exhibitionFilters'
import {
  getPastSearch,
  getSearchWords,
  matchesWords,
} from '../utils/searchWords'

// 입력이 멈춘 뒤에만 검색해 공공 API 호출을 줄인다
const DEBOUNCE_MS = 400
const MAX_AUTO_PAGES = 5

const EMPTY = { exhibitions: [], page: 0, hasMore: false, status: 'idle' }

// 검색 결과에서 끝난 전시(지역을 적었다면 그 지역 전시)만 남기고, 한 페이지 안에서는 최근에 끝난 순으로
function pickEnded(exhibitions, region) {
  const today = getTodayString()
  const regionWords = getSearchWords(region)

  return exhibitions
    .filter(
      (exhibition) =>
        exhibition.endDate &&
        exhibition.endDate < today &&
        matchesWords(exhibition, regionWords)
    )
    .sort((a, b) => b.endDate.localeCompare(a.endDate))
}

// 검색어로 2014년 이후 지난 전시를 찾는다 (제목 검색)
export function usePastSearch(keyword, enabled) {
  const { query, region } = getPastSearch(enabled ? keyword : '')
  const searchKey = `${query}|${region}`
  const [result, setResult] = useState(EMPTY)
  const [requestedPage, setRequestedPage] = useState(1)
  const [shownKey, setShownKey] = useState(searchKey)

  // 검색어가 바뀌면 첫 페이지부터 다시
  if (searchKey !== shownKey) {
    setShownKey(searchKey)
    setRequestedPage(1)
    setResult(query ? { ...EMPTY, status: 'loading' } : EMPTY)
  }

  useEffect(() => {
    if (!query) return

    const controller = new AbortController()
    const timer = setTimeout(
      async () => {
        try {
          const { exhibitions, hasMore } = await searchPastExhibitions(
            query,
            requestedPage,
            controller.signal
          )

          const ended = pickEnded(exhibitions, region)

          // 가장 최근 페이지는 아직 진행 중인 전시·공연뿐일 수 있어
          // 끝난 전시가 하나도 없으면 다음 페이지를 이어서 받는다
          if (ended.length === 0 && hasMore && requestedPage < MAX_AUTO_PAGES) {
            setRequestedPage(requestedPage + 1)
            return
          }

          setResult((current) => {
            const base = requestedPage === 1 ? [] : current.exhibitions
            const seenIds = new Set(base.map((item) => item.id))

            return {
              exhibitions: [
                ...base,
                ...ended.filter((item) => !seenIds.has(item.id)),
              ],
              page: requestedPage,
              hasMore,
              status: 'done',
            }
          })
        } catch (error) {
          if (error.name === 'AbortError') return

          console.error(error)
          setResult((current) => ({ ...current, status: 'error' }))
        }
      },
      requestedPage === 1 ? DEBOUNCE_MS : 0
    )

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, region, requestedPage])

  function loadMore() {
    if (result.status !== 'done' || !result.hasMore) return

    setResult((current) => ({ ...current, status: 'loading' }))
    setRequestedPage(result.page + 1)
  }

  return { ...result, query, region, loadMore }
}
