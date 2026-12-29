// 검색어를 띄어쓰기로 나눠, 모든 단어가 맞는 전시를 찾는다.
// '무료'와 지역 이름은 글자뿐 아니라 관람료·지역 조건으로도 알아듣는다

const FREE_WORD = '무료'

const REGIONS = new Set([
  '서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기',
  '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주',
])

const LONG_REGION_NAMES = {
  충청북: '충북',
  충청남: '충남',
  전라북: '전북',
  전라남: '전남',
  경상북: '경북',
  경상남: '경남',
}

// '서울시', '부산광역시', '경상남도'를 목록의 지역 표기로 바꾼다. 지역이 아니면 ''
function toRegion(word) {
  const name = word.replace(/(특별자치도|특별자치시|특별시|광역시|시|도)$/, '')
  const region = LONG_REGION_NAMES[name] || name

  return REGIONS.has(region) ? region : ''
}

export function getSearchWords(keyword) {
  return keyword.trim().toLowerCase().split(/\s+/).filter(Boolean)
}

export function hasFreeWord(keyword) {
  return getSearchWords(keyword).includes(FREE_WORD)
}

export function removeFreeWord(keyword) {
  return getSearchWords(keyword)
    .filter((word) => word !== FREE_WORD)
    .join(' ')
}

// '무료', '무료 (사전예약)'처럼 무료로 시작하는 경우만 무료로 본다
// ('성인 3,000원 … 한시적 무료' 같은 안내 문구는 제외)
export function isFree(exhibition) {
  const price = exhibition.price?.trim() || ''

  return /^무료/.test(price) || /^0원/.test(price)
}

export function matchesWords(exhibition, words, extraText = '') {
  const texts = [
    exhibition.title,
    exhibition.institution,
    exhibition.region,
    exhibition.sigungu,
    extraText,
  ].map((value) => (value || '').toLowerCase())

  return words.every((word) => {
    if (texts.some((text) => text.includes(word))) return true
    if (word === FREE_WORD) return isFree(exhibition)

    const region = toRegion(word)

    return region !== '' && region === toRegion(exhibition.region || '')
  })
}

// 지난 전시 API는 제목만 검색하므로 '무료'와 지역 이름은 빼고 보낸 뒤,
// 지역은 받은 결과에서 거른다. 남는 단어가 없으면 지역 이름을 제목에서 찾는다
export function getPastSearch(keyword) {
  const words = getSearchWords(keyword)
  const wordsWithoutFree = words.filter((word) => word !== FREE_WORD)
  const titleWords = wordsWithoutFree.filter((word) => !toRegion(word))

  if (titleWords.length > 0) {
    return {
      query: titleWords.join(' '),
      region: wordsWithoutFree.filter((word) => toRegion(word)).join(' '),
    }
  }

  return { query: (wordsWithoutFree.length ? wordsWithoutFree : words).join(' '), region: '' }
}
