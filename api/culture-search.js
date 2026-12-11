import { CultureApiError, buildSearchUrl, pickTag } from './_lib/culture.js'

const DATE_PATTERN = /^\d{8}$/
const MAX_ROWS = 100

// 지난 전시 검색: 기간(from~to)과 검색어로 목록 API를 한 페이지만 조회한다
// 예) /api/culture-search?keyword=사진&from=20240101&to=20241231
// 공공 API는 시작일이 오래된 순으로만 주므로, order=newest면
// 전체 건수를 먼저 확인한 뒤 뒤쪽 페이지부터 거꾸로 돌려준다
// (page=1이 가장 최근 전시가 있는 마지막 페이지)
async function fetchSearchPage(serviceKey, query) {
  const apiResponse = await fetch(buildSearchUrl(serviceKey, query))
  const xmlText = await apiResponse.text()
  const reasonCode = pickTag(xmlText, 'returnReasonCode')

  if (!apiResponse.ok || (reasonCode && reasonCode !== '00')) {
    throw new CultureApiError(apiResponse.status, xmlText)
  }

  return xmlText
}

export default async function handler(request, response) {
  const serviceKey = process.env.CULTURE_API_KEY
  const { from = '', to = '', keyword = '' } = request.query
  const pageNo = Math.max(1, Number.parseInt(request.query.page, 10) || 1)
  const rows = Math.min(
    MAX_ROWS,
    Math.max(1, Number.parseInt(request.query.rows, 10) || MAX_ROWS)
  )
  const trimmedKeyword = String(keyword).trim().slice(0, 50)

  if (!serviceKey) {
    return response.status(500).json({
      message: '문화정보 API 키가 설정되지 않았습니다.',
    })
  }

  if (!DATE_PATTERN.test(from) || !DATE_PATTERN.test(to) || from > to) {
    return response.status(400).json({
      message: 'from, to는 YYYYMMDD 형식이고 from이 to보다 앞서야 합니다.',
    })
  }

  const query = { from, to, keyword: trimmedKeyword, rows }

  try {
    let apiPageNo = pageNo

    if (request.query.order === 'newest') {
      const countXml = await fetchSearchPage(serviceKey, {
        ...query,
        rows: 1,
        pageNo: 1,
      })
      const totalCount =
        Number.parseInt(pickTag(countXml, 'totalCount'), 10) || 0
      const lastPage = Math.max(1, Math.ceil(totalCount / rows))

      apiPageNo = lastPage - pageNo + 1

      // 범위를 넘으면 빈 결과로 돌려준다
      if (apiPageNo < 1) {
        response.setHeader('Content-Type', 'application/xml; charset=utf-8')
        return response
          .status(200)
          .send(
            `<response><body><totalCount>${totalCount}</totalCount><items/></body></response>`
          )
      }
    }

    const xmlText = await fetchSearchPage(serviceKey, {
      ...query,
      pageNo: apiPageNo,
    })

    response.setHeader('Content-Type', 'application/xml; charset=utf-8')

    // 지난 전시는 거의 바뀌지 않으므로 하루 동안 캐시한다
    response.setHeader(
      'Cache-Control',
      's-maxage=86400, stale-while-revalidate=604800'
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
      message: '전시 정보를 검색하지 못했습니다.',
    })
  }
}
