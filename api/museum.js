import { fetchMuseumExhibitions, MuseumApiError } from './_lib/museum.js'

// 국립지방박물관 전시 목록. 기존 전시 목록과 같은 모양의 JSON으로 돌려준다.
// ?debug=1 이면 받은 원본 개수·건너뛴 이유·기간 문구 예시를 함께 보여준다
export default async function handler(request, response) {
  const serviceKey = process.env.MUSEUM_API_KEY

  if (!serviceKey) {
    return response.status(500).json({
      message: '박물관 API 키(MUSEUM_API_KEY)가 설정되지 않았습니다.',
    })
  }

  const isDebug = request.query?.debug === '1'

  try {
    const { totalCount, items, exhibitions, skipped, attempts } =
      await fetchMuseumExhibitions(serviceKey)

    if (isDebug) {
      response.setHeader('Cache-Control', 'no-store')

      return response.status(200).json({
        totalCount,
        fetched: items.length,
        kept: exhibitions.length,
        skipped,
        attempts,
        // 기간 문구가 어떤 형식으로 오는지 확인용
        periodSamples: [
          ...new Set(items.map((item) => item.period).filter(Boolean)),
        ].slice(0, 15),
        institutions: [
          ...new Set(items.map((item) => item.creater).filter(Boolean)),
        ],
        fieldNames: Object.keys(items[0] || {}),
        exhibitions: exhibitions.slice(0, 5),
      })
    }

    // 같은 응답을 1시간 동안 CDN에 캐시한다
    response.setHeader(
      'Cache-Control',
      's-maxage=3600, stale-while-revalidate=86400'
    )

    return response.status(200).json({ exhibitions })
  } catch (error) {
    console.error(error)

    if (error instanceof MuseumApiError) {
      // 실패 응답도 잠깐 캐시해, 응답 없는 API를 매번 기다리지 않게 한다
      response.setHeader('Cache-Control', isDebug ? 'no-store' : 's-maxage=300')

      return response.status(502).json({
        message: '박물관 API 요청에 실패했습니다.',
        ...error.detail,
      })
    }

    return response.status(500).json({
      message: '박물관 전시 정보를 불러오지 못했습니다.',
    })
  }
}
