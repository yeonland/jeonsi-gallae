import { buildListUrl, pickTag } from './_lib/culture.js'

export default async function handler(request, response) {
  const serviceKey = process.env.CULTURE_API_KEY

  if (!serviceKey) {
    return response.status(500).json({
      message: '문화정보 API 키가 설정되지 않았습니다.',
    })
  }

  try {
    const apiResponse = await fetch(buildListUrl(serviceKey))
    const xmlText = await apiResponse.text()

    // 공공데이터포털은 키 오류 등을 <returnReasonCode>가 담긴 XML로 알려준다
    const reasonCode = pickTag(xmlText, 'returnReasonCode')

    if (!apiResponse.ok || (reasonCode && reasonCode !== '00')) {
      const detail = {
        status: apiResponse.status,
        reasonCode,
        reason:
          pickTag(xmlText, 'returnAuthMsg') ||
          pickTag(xmlText, 'errMsg') ||
          xmlText.slice(0, 200),
      }

      console.error('문화정보 API 오류', detail)

      return response.status(502).json({
        message: '문화정보 API가 요청을 거절했습니다.',
        ...detail,
      })
    }

    response.setHeader(
      'Content-Type',
      'application/xml; charset=utf-8'
    )

    // 같은 응답을 1시간 동안 CDN에 캐시해 API 호출 수를 줄인다
    response.setHeader(
      'Cache-Control',
      's-maxage=3600, stale-while-revalidate=86400'
    )

    return response.status(200).send(xmlText)
  } catch (error) {
    console.error(error)

    return response.status(500).json({
      message: '전시 정보를 불러오지 못했습니다.',
    })
  }
}
