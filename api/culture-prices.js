import {
  CultureApiError,
  fetchDetailXml,
  fetchListXml,
  pickTag,
} from './_lib/culture.js'
import { readPrices, savePrice } from './_lib/priceCache.js'

// 목록 API에는 관람료가 없어서, 전시마다 상세 API를 호출해 관람료를 모은다.
// 상세 API는 초당 요청 제한이 있어 한 건씩 천천히 요청해야 하므로
// 전시를 PAGE_SIZE개씩 나눠 요청받고, 페이지별 결과를 20시간 동안 캐시한다.
// 전시별 관람료는 따로 저장해 두어 새로 배포해도 다시 모으지 않는다.

const PAGE_SIZE = 30
const REQUEST_GAP_MS = 250
const TIME_LIMIT_MS = 45 * 1000
// 이보다 오래된 관람료는 다시 받는다 (매일 새벽 한 번 새로 받게 하루보다 짧게)
const FRESH_MS = 20 * 60 * 60 * 1000

export default async function handler(request, response) {
  const serviceKey = process.env.CULTURE_API_KEY
  const page = Math.max(0, Number.parseInt(request.query.page, 10) || 0)

  if (!serviceKey) {
    return response.status(500).json({
      message: '문화정보 API 키가 설정되지 않았습니다.',
    })
  }

  try {
    const listXml = await fetchListXml(serviceKey)

    const allSeqs = [
      ...listXml.matchAll(
        /<serviceName>전시<\/serviceName>\s*<seq>(\d+)<\/seq>/g
      ),
    ].map((match) => match[1])

    const totalPages = Math.ceil(allSeqs.length / PAGE_SIZE)
    const seqs = allSeqs.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

    // 저장해 둔 관람료를 먼저 쓰고, 없거나 오래된 것만 상세 API로 받는다
    const saved = await readPrices(seqs)
    const prices = Object.fromEntries(
      [...saved].map(([seq, { price }]) => [seq, price])
    )
    const savedAt = (seq) => saved.get(seq)?.savedAt || 0
    const startedAt = Date.now()

    // 저장된 값이 없는 전시부터, 그다음은 오래된 순으로
    const queue = seqs
      .filter((seq) => startedAt - savedAt(seq) > FRESH_MS)
      .sort((a, b) => savedAt(a) - savedAt(b))

    let refreshedCount = 0
    let failedCount = 0
    let lastError = ''

    for (const seq of queue) {
      if (Date.now() - startedAt > TIME_LIMIT_MS) break

      try {
        const detailXml = await fetchDetailXml(serviceKey, seq)
        prices[seq] = pickTag(detailXml, 'price')
        refreshedCount += 1
        await savePrice(seq, prices[seq])
        saved.set(seq, { savedAt: Date.now() })
      } catch (error) {
        console.error(seq, error.message)
        failedCount += 1
        lastError = error.message
      }

      await new Promise((resolve) => setTimeout(resolve, REQUEST_GAP_MS))
    }

    const isComplete = seqs.every((seq) => seq in prices)
    const oldestAge = Date.now() - Math.min(...seqs.map(savedAt))

    // 빠진 관람료가 있으면 짧게, 다 있으면 가장 오래된 값이 만료될 때까지 캐시한다
    // (이미 오래된 값을 쓴 경우는 한 시간).
    // stale-while-revalidate는 쓰지 않는다: 만료된 페이지들이 한꺼번에 갱신되면서
    // 초당 요청 제한에 걸린다. 20시간이면 매일 새벽 warm-prices가 돌 때는
    // 만료돼 있어 새로 받는다
    const maxAge = isComplete
      ? Math.round(Math.max(FRESH_MS - oldestAge, 60 * 60 * 1000) / 1000)
      : 60

    response.setHeader('Cache-Control', `s-maxage=${maxAge}`)

    return response.status(200).json({
      page,
      totalPages,
      prices,
      isComplete,
      // 이번에 새로 받은 수, 받지 못한 수와 마지막 오류 (원인 확인용)
      refreshedCount,
      failedCount,
      lastError,
    })
  } catch (error) {
    console.error(error)

    if (error instanceof CultureApiError) {
      return response.status(502).json({
        message: '문화정보 API가 요청을 거절했습니다.',
        ...error.detail,
      })
    }

    return response.status(500).json({
      message: '관람료 정보를 불러오지 못했습니다.',
    })
  }
}
