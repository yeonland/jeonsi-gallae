// api/_lib 아래 파일은 Vercel이 함수로 배포하지 않는 공용 모듈이다

const BASE_URL = 'https://apis.data.go.kr/B553457/cultureinfo'

const DAY = 24 * 60 * 60 * 1000

// 서울 기준 날짜를 YYYYMMDD로 (daysFromToday만큼 앞뒤로 옮길 수 있다)
function getSeoulDate(daysFromToday = 0) {
  return new Date(Date.now() + daysFromToday * DAY)
    .toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
    .replaceAll('-', '')
}

// 지난 전시는 최근 이 기간 안에 끝난 전시만 받는다
export const PAST_DAYS = 90

// from~to 사이에 시작일 또는 종료일이 있는 항목이 조회되므로
// 기본은 오늘부터 먼 미래까지로 잡아 진행 중·예정 전시만 받아오고,
// 'past'는 최근 PAST_DAYS일부터 어제까지로 잡는다
// (이 기간에 시작해 아직 진행 중인 전시도 섞여 오므로 화면에서 한 번 더 거른다)
export function getListRange(period) {
  if (period === 'past') {
    return { from: getSeoulDate(-PAST_DAYS), to: getSeoulDate(-1) }
  }

  return { from: getSeoulDate(), to: '20991231' }
}

// 한 번에 받을 수 있는 최대 건수
const LIST_PAGE_SIZE = 1000

export function buildListUrl(serviceKey, pageNo = 1, range = getListRange()) {
  return (
    `${BASE_URL}/period2` +
    `?serviceKey=${serviceKey}` +
    `&PageNo=${pageNo}` +
    `&numOfrows=${LIST_PAGE_SIZE}` +
    `&from=${range.from}` +
    `&to=${range.to}` +
    '&serviceTp=A'
  )
}

// 검색용: 기간·검색어를 직접 받아 한 페이지만 요청한다
export function buildSearchUrl(serviceKey, { from, to, keyword, pageNo, rows }) {
  return (
    `${BASE_URL}/period2` +
    `?serviceKey=${serviceKey}` +
    `&PageNo=${pageNo}` +
    `&numOfrows=${rows}` +
    `&from=${from}` +
    `&to=${to}` +
    '&serviceTp=A' +
    (keyword ? `&keyword=${encodeURIComponent(keyword)}` : '')
  )
}

export function buildDetailUrl(serviceKey, seq) {
  return `${BASE_URL}/detail2?serviceKey=${serviceKey}&seq=${seq}`
}

// 상세 API는 초당 요청 수 제한이 있어 초과하면 잠시 쉬고 다시 요청한다
export async function fetchDetailXml(serviceKey, seq, retries = 3) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const response = await fetch(buildDetailUrl(serviceKey, seq))

    const xmlText = await response.text()

    // 요청 제한은 HTTP 429로도, 200에 오류 XML로도 온다
    const isLimited =
      response.status === 429 ||
      xmlText.includes('LIMITED_NUMBER_OF_SERVICE_REQUESTS')

    if (!isLimited) {
      if (!response.ok) throw new CultureApiError(response.status, xmlText)

      return xmlText
    }

    // 22는 하루 요청 한도 초과라 기다려도 풀리지 않는다
    if (
      attempt === retries ||
      pickTag(xmlText, 'returnReasonCode') === '22'
    ) {
      throw new CultureApiError(response.status, xmlText)
    }

    await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)))
  }
}

export function pickTag(xmlText, tag) {
  return (
    xmlText
      .match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1]
      ?.replaceAll('&amp;', '&')
      .trim() || ''
  )
}

// 공공데이터포털이 요청을 거절했을 때 원인(상태·오류 코드)을 담는 오류
export class CultureApiError extends Error {
  constructor(status, xmlText) {
    const reasonCode = pickTag(xmlText, 'returnReasonCode')
    const reason =
      pickTag(xmlText, 'returnAuthMsg') ||
      pickTag(xmlText, 'errMsg') ||
      xmlText.slice(0, 200)

    super(`문화정보 API 오류: ${status} ${reasonCode} ${reason}`.trim())
    this.detail = { status, reasonCode, reason }
  }
}

async function fetchListPage(serviceKey, pageNo, range) {
  const apiResponse = await fetch(buildListUrl(serviceKey, pageNo, range))
  const xmlText = await apiResponse.text()
  const reasonCode = pickTag(xmlText, 'returnReasonCode')

  // 키 오류 등은 HTTP 200에 오류 XML로 오기도 한다
  if (!apiResponse.ok || (reasonCode && reasonCode !== '00')) {
    throw new CultureApiError(apiResponse.status, xmlText)
  }

  return xmlText
}

// 진행 중·예정 항목이 한 번에 받을 수 있는 건수를 넘으면
// totalCount만큼 페이지를 나눠 받아 <item>을 하나의 XML로 합친다
export async function fetchListXml(serviceKey, period) {
  const range = getListRange(period)
  const firstXml = await fetchListPage(serviceKey, 1, range)
  const totalCount = Number.parseInt(pickTag(firstXml, 'totalCount'), 10) || 0
  const totalPages = Math.ceil(totalCount / LIST_PAGE_SIZE)

  if (totalPages <= 1) return firstXml

  const restXmls = []

  // 요청 제한을 피하려고 남은 페이지는 하나씩 받는다
  for (let pageNo = 2; pageNo <= totalPages; pageNo++) {
    restXmls.push(await fetchListPage(serviceKey, pageNo, range))
  }

  const items = [firstXml, ...restXmls]
    .flatMap((xmlText) => xmlText.match(/<item>[\s\S]*?<\/item>/g) || [])
    .join('')

  return (
    '<response><header><resultCode>00</resultCode></header><body>' +
    `<totalCount>${totalCount}</totalCount><items>${items}</items>` +
    '</body></response>'
  )
}
