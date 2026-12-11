// 국립지방박물관 통합 전시 정보 (문화공공데이터광장, 국립경주박물관 제공)
// api/_lib 아래 파일은 Vercel이 함수로 배포하지 않는 공용 모듈이다

const MUSEUM_API_URL =
  'https://api.kcisa.kr/openapi/service/CNV/API_CNV_042/request'

const PAGE_SIZE = 500
const MAX_PAGES = 10

// 박물관 API가 응답하지 않을 때 함수가 끝없이 기다리지 않도록 페이지마다 시간 제한을 둔다
const PAGE_TIMEOUT_MS = 8000

// API에 좌표·지역이 없어 13개 박물관의 위치를 직접 둔다
// (좌표는 박물관 위치를 지도에 표시하기 위한 근삿값)
export const MUSEUMS = [
  { name: '국립경주박물관', region: '경북', sigungu: '경주시', lat: 35.829, lng: 129.2276, homepage: 'https://gyeongju.museum.go.kr' },
  { name: '국립광주박물관', region: '광주', sigungu: '북구', lat: 35.1891, lng: 126.8838, homepage: 'https://gwangju.museum.go.kr' },
  { name: '국립대구박물관', region: '대구', sigungu: '수성구', lat: 35.846, lng: 128.6382, homepage: 'https://daegu.museum.go.kr' },
  { name: '국립청주박물관', region: '충북', sigungu: '청주시', lat: 36.6517, lng: 127.5085, homepage: 'https://cheongju.museum.go.kr' },
  { name: '국립제주박물관', region: '제주', sigungu: '제주시', lat: 33.5136, lng: 126.5486, homepage: 'https://jeju.museum.go.kr' },
  { name: '국립춘천박물관', region: '강원', sigungu: '춘천시', lat: 37.864, lng: 127.7514, homepage: 'https://chuncheon.museum.go.kr' },
  { name: '국립진주박물관', region: '경남', sigungu: '진주시', lat: 35.1891, lng: 128.0817, homepage: 'https://jinju.museum.go.kr' },
  { name: '국립공주박물관', region: '충남', sigungu: '공주시', lat: 36.4625, lng: 127.1124, homepage: 'https://gongju.museum.go.kr' },
  { name: '국립나주박물관', region: '전남', sigungu: '나주시', lat: 34.9583, lng: 126.6511, homepage: 'https://naju.museum.go.kr' },
  { name: '국립익산박물관', region: '전북', sigungu: '익산시', lat: 36.0119, lng: 127.0314, homepage: 'https://iksan.museum.go.kr' },
  { name: '국립김해박물관', region: '경남', sigungu: '김해시', lat: 35.242, lng: 128.8737, homepage: 'https://gimhae.museum.go.kr' },
  { name: '국립부여박물관', region: '충남', sigungu: '부여군', lat: 36.2766, lng: 126.9146, homepage: 'https://buyeo.museum.go.kr' },
  { name: '국립전주박물관', region: '전북', sigungu: '전주시', lat: 35.8008, lng: 127.0898, homepage: 'https://jeonju.museum.go.kr' },
]

export class MuseumApiError extends Error {
  constructor(status, body) {
    super(`박물관 API 오류: ${status}`)
    this.detail = { status, body: String(body).slice(0, 300) }
  }
}

function decodeEntities(text) {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim()
}

// XML이든 JSON이든 <item> 하나를 { 필드명: 값 } 객체로 바꾼다
export function parseItems(text) {
  const trimmed = text.trim()

  if (trimmed.startsWith('{')) {
    const data = JSON.parse(trimmed)
    const body = data.response?.body || data.body || {}
    const item = body.items?.item ?? body.items ?? []

    return {
      totalCount: Number(body.totalCount) || 0,
      resultCode: String(data.response?.header?.resultCode ?? ''),
      items: (Array.isArray(item) ? item : [item]).filter(Boolean),
    }
  }

  const items = (trimmed.match(/<item>[\s\S]*?<\/item>/g) || []).map(
    (block) => {
      const fields = {}

      // 바깥 <item> 태그를 떼고 안쪽 필드만 읽는다
      const inner = block.replace(/^<item>|<\/item>$/g, '')

      for (const [, name, value] of inner.matchAll(
        /<(\w+)>([\s\S]*?)<\/\1>/g
      )) {
        fields[name] = decodeEntities(value)
      }

      return fields
    }
  )

  return {
    totalCount:
      Number(trimmed.match(/<totalCount>(\d+)<\/totalCount>/)?.[1]) || 0,
    resultCode: trimmed.match(/<resultCode>([^<]*)<\/resultCode>/)?.[1] || '',
    items,
  }
}

const pad = (value) => String(value).padStart(2, '0')

// '2026.10.01 ~ 2027.01.05', '2026-10-01~2027-01-05', '20261001~20270105',
// '2026년 10월 1일 ~ 2027년 1월 5일' 같은 기간 문구에서 시작일·종료일을 뽑는다
export function parsePeriod(text) {
  if (!text) return null

  const dates = [
    ...String(text).matchAll(
      /(\d{4})\s*(?:[.\-/년]\s*)?(\d{1,2})\s*(?:[.\-/월]\s*)?(\d{1,2})\s*일?/g
    ),
  ]
    .map(([, year, month, day]) => ({ year: +year, month: +month, day: +day }))
    .filter(
      ({ year, month, day }) =>
        year >= 1900 && month >= 1 && month <= 12 && day >= 1 && day <= 31
    )
    .map(({ year, month, day }) => `${year}-${pad(month)}-${pad(day)}`)

  // '2026.10.01 ~ 12.31'처럼 종료일에 연도가 없으면 시작 연도(넘어가면 다음 해)로 본다
  if (dates.length === 1) {
    const endMatch = String(text).match(
      /[~∼-]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?\s*\.?\s*(?:\(|$)/
    )

    if (!endMatch) return null

    const [year] = dates[0].split('-').map(Number)
    let endDate = `${year}-${pad(endMatch[1])}-${pad(endMatch[2])}`

    if (endDate < dates[0]) endDate = `${year + 1}-${pad(endMatch[1])}-${pad(endMatch[2])}`

    return { startDate: dates[0], endDate }
  }

  if (dates.length < 2) return null

  const [startDate] = dates
  const endDate = dates[dates.length - 1]

  return startDate <= endDate ? { startDate, endDate } : null
}

function findMuseum(item) {
  const text = `${item.creater || ''} ${item.spatialCoverage || ''} ${item.affiliation || ''}`

  return MUSEUMS.find((museum) => text.includes(museum.name))
}

function toHttps(url) {
  return (url || '').trim().replace(/^http:\/\//, 'https://')
}

// 박물관 API 항목을 기존 전시 데이터와 같은 모양으로 바꾼다
export function toExhibition(item, today) {
  const museum = findMuseum(item)
  const period = parsePeriod(item.period)

  if (!museum) return { skipped: 'unknownMuseum' }
  if (!period) return { skipped: 'noPeriod' }
  if (period.endDate < today) return { skipped: 'ended' }

  const link = toHttps(item.url)

  return {
    exhibition: {
      id: `museum-${item.publisher || museum.name}-${item.localId || item.title}`,
      title: item.title || '',
      institution: museum.name,
      region: museum.region,
      sigungu: museum.sigungu,
      category: '전시',
      startDate: period.startDate,
      endDate: period.endDate,
      thumbnail: toHttps(item.imageObject),
      gpsX: String(museum.lng),
      gpsY: String(museum.lat),
      // charge(유료/무료)를 관람료 문구로 쓴다. 비어 있으면 '관람료 문의'
      price: item.charge || '',
      // 공식 페이지: URL이 있으면 그 주소, 없으면 박물관 누리집
      link: /^https?:\/\//.test(link) ? link : museum.homepage,
      source: 'museum',
    },
  }
}

export function getToday() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
}

async function fetchPage(serviceKey, pageNo) {
  const url =
    `${MUSEUM_API_URL}?serviceKey=${serviceKey}` +
    `&numOfRows=${PAGE_SIZE}&pageNo=${pageNo}`
  let response

  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
    })
  } catch (error) {
    if (error.name === 'TimeoutError') {
      throw new MuseumApiError(504, `박물관 API가 ${PAGE_TIMEOUT_MS / 1000}초 안에 응답하지 않았습니다.`)
    }

    throw error
  }

  // 오류 원문에 키가 섞여 나오지 않게 가린다
  const text = (await response.text()).replaceAll(serviceKey, '[KEY]')

  if (!response.ok) throw new MuseumApiError(response.status, text)

  let parsed

  try {
    parsed = parseItems(text)
  } catch {
    throw new MuseumApiError(response.status, text)
  }

  // 정상 코드는 0000. 오류 응답이면 원문 일부를 함께 남긴다
  if (parsed.resultCode && !/^0+$/.test(parsed.resultCode)) {
    throw new MuseumApiError(`${response.status} ${parsed.resultCode}`, text)
  }

  return parsed
}

// 전체 페이지를 받아 진행 중·예정 전시만 돌려준다
export async function fetchMuseumExhibitions(serviceKey) {
  const first = await fetchPage(serviceKey, 1)
  const totalPages = Math.min(
    MAX_PAGES,
    Math.ceil(first.totalCount / PAGE_SIZE) || 1
  )
  const items = [...first.items]

  // 첫 페이지 뒤에서 실패하면 받은 데까지만 쓴다
  for (let pageNo = 2; pageNo <= totalPages; pageNo++) {
    try {
      const page = await fetchPage(serviceKey, pageNo)
      items.push(...page.items)
    } catch (error) {
      console.error(error)
      break
    }
  }

  const today = getToday()
  const exhibitions = []
  const skipped = { unknownMuseum: 0, noPeriod: 0, ended: 0 }

  items.forEach((item) => {
    const result = toExhibition(item, today)

    if (result.exhibition) exhibitions.push(result.exhibition)
    else skipped[result.skipped] += 1
  })

  return { totalCount: first.totalCount, items, exhibitions, skipped }
}
