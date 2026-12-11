// 제목 비교용: 띄어쓰기·괄호·기호를 지우고 소문자로
function normalizeTitle(title) {
  return title
    .toLowerCase()
    .replace(/[\s《》〈〉<>「」『』[\]()'"“”‘’·:,.!?~\-_]/g, '')
}

// 공공문화정보 전시와 박물관 전시를 합친다.
// 같은 기관에서 제목이 같고 시작일이 같은 전시는 하나만 남긴다
// (공공문화정보 쪽을 남겨 관람료·공식 링크를 그대로 쓰고, 비어 있는 포스터만 채운다)
export function mergeExhibitions(cultureList, museumList) {
  const keyOf = (exhibition) =>
    `${normalizeTitle(exhibition.title)}|${exhibition.startDate}`

  const byKey = new Map(cultureList.map((exhibition) => [keyOf(exhibition), exhibition]))
  const merged = [...cultureList]

  museumList.forEach((museumExhibition) => {
    const duplicate = byKey.get(keyOf(museumExhibition))

    if (duplicate) {
      if (!duplicate.thumbnail && museumExhibition.thumbnail) {
        merged[merged.indexOf(duplicate)] = {
          ...duplicate,
          thumbnail: museumExhibition.thumbnail,
        }
      }

      return
    }

    byKey.set(keyOf(museumExhibition), museumExhibition)
    merged.push(museumExhibition)
  })

  return merged
}

// 공식 페이지 주소: 박물관 전시는 받은 주소, 공공문화정보 전시는 상세 API로 찾는다
export function getExhibitionLink(exhibition) {
  if (exhibition.link) return exhibition.link

  return (
    `/api/culture-link?seq=${encodeURIComponent(exhibition.id)}` +
    `&title=${encodeURIComponent(exhibition.title)}`
  )
}
