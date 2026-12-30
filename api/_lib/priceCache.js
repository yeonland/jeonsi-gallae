import { getCache } from '@vercel/functions'

// 관람료를 전시별로 Vercel Runtime Cache에 저장한다.
// CDN 캐시와 달리 새로 배포해도 지워지지 않아, 배포 직후에도 바로 보여줄 수 있다.
// (Hobby 요금제에서는 팀의 프로젝트가 캐시를 함께 쓰므로 namespace로 구분한다)
const NAMESPACE = 'jeonsi-gallae-price'
const TTL_SECONDS = 14 * 24 * 60 * 60

// 캐시는 없어도 되는 보조 수단이라, 실패하면 저장된 값이 없는 것으로 본다
export async function readPrices(seqs) {
  const entries = await Promise.all(
    seqs.map(async (seq) => {
      try {
        const saved = await getCache({ namespace: NAMESPACE }).get(seq)

        return typeof saved?.price === 'string' ? [seq, saved] : null
      } catch (error) {
        console.error('관람료 캐시 읽기 실패', error.message)

        return null
      }
    })
  )

  return new Map(entries.filter(Boolean))
}

export async function savePrice(seq, price) {
  try {
    await getCache({ namespace: NAMESPACE }).set(
      seq,
      { price, savedAt: Date.now() },
      { ttl: TTL_SECONDS, name: 'price' }
    )
  } catch (error) {
    console.error('관람료 캐시 저장 실패', error.message)
  }
}
