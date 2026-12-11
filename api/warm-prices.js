// 매일 새벽 Vercel Cron이 호출해, 방문자가 오기 전에 관람료 페이지를 미리 받아
// CDN 캐시를 채운다. 각 페이지는 별도 함수 호출로 처리되고 결과가 캐시된다.
const CONCURRENCY = 3
const TIME_LIMIT_MS = 55 * 1000

export default async function handler(request, response) {
  // CRON_SECRET이 설정되어 있으면 Vercel Cron 요청만 받는다
  const secret = process.env.CRON_SECRET

  if (secret && request.headers.authorization !== `Bearer ${secret}`) {
    return response.status(401).json({ message: '허용되지 않은 요청입니다.' })
  }

  const origin = `https://${request.headers.host}`
  const fetchPage = (page) =>
    fetch(`${origin}/api/culture-prices?page=${page}`).then((res) => res.json())

  const startedAt = Date.now()
  const first = await fetchPage(0)
  const totalPages = first.totalPages || 0
  const results = [{ page: 0, isComplete: first.isComplete }]
  let nextPage = 1

  async function worker() {
    while (nextPage < totalPages && Date.now() - startedAt < TIME_LIMIT_MS) {
      const page = nextPage
      nextPage += 1

      try {
        const data = await fetchPage(page)
        results.push({ page, isComplete: data.isComplete })
      } catch (error) {
        results.push({ page, error: error.message })
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))

  return response.status(200).json({
    totalPages,
    warmed: results.filter((result) => result.isComplete).length,
    results,
  })
}
