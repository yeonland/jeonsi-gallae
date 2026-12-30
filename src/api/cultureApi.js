function decodeHtml(text) {
  if (!text) return ''

  const parser = new DOMParser()

  let decoded = text

  // API 데이터가 두 번 인코딩된 경우까지 처리
  for (let i = 0; i < 2; i++) {
    const doc = parser.parseFromString(decoded, 'text/html')
    const next = doc.documentElement.textContent || ''

    if (next === decoded) break

    decoded = next
  }

  return decoded
}

function formatDate(dateString) {
  if (!dateString || dateString.length !== 8) {
    return ''
  }

  return `${dateString.slice(0, 4)}-${dateString.slice(4, 6)}-${dateString.slice(6, 8)}`
}

// 관람료는 페이지별로 나눠 받으며, 한 페이지가 올 때마다 onPage로 알려준다.
// 상세 API 요청 제한이 있어, 첫 페이지로 전체 페이지 수를 알아낸 뒤
// 나머지는 PRICE_CONCURRENCY개씩만 동시에 요청한다.
const PRICE_CONCURRENCY = 2

// 요청 제한에 걸려 일부만 받은 페이지는 서버의 짧은 캐시(60초)가 지난 뒤 다시 받는다
const PRICE_RETRY_DELAY_MS = 65 * 1000
const PRICE_MAX_RETRIES = 5

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason)
      return
    }

    const timer = setTimeout(resolve, ms)

    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(signal.reason)
      },
      { once: true }
    )
  })
}

async function fetchPricePage(page, signal) {
  const response = await fetch(`/api/culture-prices?page=${page}`, { signal })

  if (!response.ok) {
    throw new Error('관람료 정보를 불러오지 못했습니다.')
  }

  return response.json()
}

export async function getExhibitionPrices(onPage, signal) {
  const first = await fetchPricePage(0, signal)
  const { totalPages } = first
  let done = 1
  let incompletePages = first.isComplete ? [] : [0]

  onPage(first.prices, { page: done, totalPages })

  let nextPage = 1

  async function worker() {
    while (nextPage < totalPages) {
      const page = nextPage
      nextPage += 1

      // 한 페이지가 실패해도 나머지는 계속 받는다
      const data = await fetchPricePage(page, signal).catch((error) => {
        if (signal.aborted) throw error

        console.error(error)
        return { prices: {}, isComplete: false }
      })

      if (!data.isComplete) incompletePages.push(page)

      done += 1
      onPage(data.prices, { page: done, totalPages })
    }
  }

  await Promise.all(
    Array.from({ length: PRICE_CONCURRENCY }, () => worker())
  )

  for (
    let retry = 0;
    retry < PRICE_MAX_RETRIES && incompletePages.length > 0;
    retry++
  ) {
    await wait(PRICE_RETRY_DELAY_MS, signal)

    const pages = incompletePages
    incompletePages = []

    // 제한에 다시 걸리지 않게 한 페이지씩 받는다
    for (const page of pages) {
      try {
        const data = await fetchPricePage(page, signal)

        if (!data.isComplete) incompletePages.push(page)
        onPage(data.prices, { page: done, totalPages })
      } catch (error) {
        if (signal.aborted) throw error

        console.error(error)
        incompletePages.push(page)
      }
    }
  }
}

// 국립지방박물관 전시 (서버에서 기존 전시와 같은 모양으로 바꿔서 준다)
// 박물관 API가 응답하지 않을 때 오래 기다리지 않도록 시간 제한을 둔다
const MUSEUM_TIMEOUT_MS = 60000

export async function getMuseumExhibitions() {
  const response = await fetch('/api/museum', {
    signal: AbortSignal.timeout(MUSEUM_TIMEOUT_MS),
  })

  if (!response.ok) {
    throw new Error('박물관 전시 정보를 불러오지 못했습니다.')
  }

  const data = await response.json()

  return Array.isArray(data.exhibitions) ? data.exhibitions : []
}

// period: 'past'면 최근에 끝난 전시, 비우면 진행 중·예정 전시
export async function getCultureExhibitions(period) {
  const url = period === 'past' ? '/api/culture?period=past' : '/api/culture'
  const response = await fetch(url)

  if (!response.ok) {
    throw new Error('전시 정보를 불러오지 못했습니다.')
  }

  const xmlText = await response.text()

  return parseExhibitions(xmlText)
}

// 지난 전시 검색: 2014년부터 어제까지 제목에 검색어가 들어간 전시를
// 최근 것부터 페이지별로 받는다 (공공 API는 제목만 검색한다)
export const PAST_SEARCH_FROM = '20140101'
const PAST_SEARCH_ROWS = 100

export async function searchPastExhibitions(keyword, page, signal) {
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000)
    .toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

  const params = new URLSearchParams({
    keyword,
    from: PAST_SEARCH_FROM,
    to: yesterday.replaceAll('-', ''),
    page: String(page),
    rows: String(PAST_SEARCH_ROWS),
    order: 'newest',
  })

  const response = await fetch(`/api/culture-search?${params}`, { signal })

  if (!response.ok) {
    throw new Error('지난 전시를 검색하지 못했습니다.')
  }

  const xmlText = await response.text()
  const totalCount =
    Number.parseInt(xmlText.match(/<totalCount>(\d+)/)?.[1], 10) || 0
  const lastPage = Math.ceil(totalCount / PAST_SEARCH_ROWS)

  return {
    exhibitions: parseExhibitions(xmlText),
    hasMore: page < lastPage,
  }
}

function parseExhibitions(xmlText) {
  const parser = new DOMParser()
  const xml = parser.parseFromString(xmlText, 'text/xml')

  const items = [...xml.querySelectorAll('item')]

  const exhibitions = items
    .filter((item) => {
      const serviceName =
        item.querySelector('serviceName')?.textContent

      return serviceName === '전시'
    })
    .map((item) => {
      const thumbnail =
        item.querySelector('thumbnail')?.textContent || ''

      return {
        id:
          item.querySelector('seq')?.textContent || '',

        title: decodeHtml(
          item.querySelector('title')?.textContent || ''
        ),

        institution: decodeHtml(
          item.querySelector('place')?.textContent || ''
        ),

        // '서울시'처럼 표기가 섞여 있어 '시'를 떼고 통일
        region:
          (item.querySelector('area')?.textContent || '')
            .trim()
            .replace(/시$/, '') || '기타',

        sigungu:
          item.querySelector('sigungu')?.textContent || '',

        category: decodeHtml(
          item.querySelector('realmName')?.textContent ||
          item.querySelector('serviceName')?.textContent ||
          '전시'
        ),

        startDate: formatDate(
          item.querySelector('startDate')?.textContent || ''
        ),

        endDate: formatDate(
          item.querySelector('endDate')?.textContent || ''
        ),

        thumbnail: thumbnail.replace(
          'http://www.culture.go.kr',
          'https://www.culture.go.kr'
        ),

        gpsX:
          item.querySelector('gpsX')?.textContent || '',

        gpsY:
          item.querySelector('gpsY')?.textContent || '',

        // 관람료는 getExhibitionPrices로 따로 받아 합친다
        price: undefined,
      }
    })

  return exhibitions
}