import { CultureApiError, fetchListXml } from './_lib/culture.js'

export default async function handler(request, response) {
  const serviceKey = process.env.CULTURE_API_KEY

  if (!serviceKey) {
    return response.status(500).json({
      message: '문화정보 API 키가 설정되지 않았습니다.',
    })
  }

  // ?period=past면 최근에 끝난 전시를, 아니면 진행 중·예정 전시를 받는다
  const period = request.query.period === 'past' ? 'past' : 'current'

  try {
    const xmlText = await fetchListXml(serviceKey, period)

    response.setHeader(
      'Content-Type',
      'application/xml; charset=utf-8'
    )

    // 같은 응답을 CDN에 캐시해 API 호출 수를 줄인다
    // (지난 전시는 하루에 한 번만 바뀌므로 더 오래 둔다)
    response.setHeader(
      'Cache-Control',
      period === 'past'
        ? 's-maxage=21600, stale-while-revalidate=86400'
        : 's-maxage=3600, stale-while-revalidate=86400'
    )

    return response.status(200).send(xmlText)
  } catch (error) {
    console.error(error)

    if (error instanceof CultureApiError) {
      return response.status(502).json({
        message: '문화정보 API가 요청을 거절했습니다.',
        ...error.detail,
      })
    }

    return response.status(500).json({
      message: '전시 정보를 불러오지 못했습니다.',
    })
  }
}
