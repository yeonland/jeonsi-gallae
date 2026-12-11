import { useState } from 'react'
import ExhibitionCard from './ExhibitionCard'

const PAGE_SIZE = 12

function matchesRecord(record, keyword) {
  const { exhibition } = record

  return [
    exhibition.title,
    exhibition.institution,
    exhibition.region,
    exhibition.sigungu,
    record.memo,
  ].some((value) => (value || '').toLowerCase().includes(keyword))
}

// 검색했을 때 지금 볼 수 있는 전시 아래에 붙는 두 묶음:
// 내 관람 기록에서 찾은 전시, 2014년 이후 지난 전시
function SearchExtras({
  keyword,
  records,
  pastSearch,
  favoriteIds,
  onToggleFavorite,
  recordMap,
  onRecord,
  onAddManual,
}) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [shownKeyword, setShownKeyword] = useState(keyword)

  if (keyword !== shownKeyword) {
    setShownKeyword(keyword)
    setVisibleCount(PAGE_SIZE)
  }

  const normalized = keyword.trim().toLowerCase()
  const matchedRecords = records
    .filter((record) => matchesRecord(record, normalized))
    .sort((a, b) => b.visitDate.localeCompare(a.visitDate))

  const { exhibitions: pastExhibitions, status, hasMore } = pastSearch
  const visiblePast = pastExhibitions.slice(0, visibleCount)
  const canShowMore = visibleCount < pastExhibitions.length || hasMore

  function showMore() {
    if (visibleCount >= pastExhibitions.length) pastSearch.loadMore()
    setVisibleCount((count) => count + PAGE_SIZE)
  }

  const renderCard = (exhibition) => (
    <ExhibitionCard
      key={exhibition.id}
      exhibition={exhibition}
      isFavorite={favoriteIds.has(exhibition.id)}
      onToggleFavorite={onToggleFavorite}
      record={recordMap.get(exhibition.id) || null}
      onRecord={onRecord}
    />
  )

  return (
    <>
      {matchedRecords.length > 0 && (
        <section
          id="search-records"
          className="search-extra"
          aria-labelledby="search-records-title"
        >
          <h3 id="search-records-title">
            내가 다녀온 전시
            <span>{matchedRecords.length}</span>
          </h3>

          <div className="exhibition-grid">
            {matchedRecords.map((record) => renderCard(record.exhibition))}
          </div>
        </section>
      )}

      <section
        id="search-past"
        className="search-extra"
        aria-labelledby="search-past-title"
      >
        <h3 id="search-past-title">
          지난 전시
          {status === 'done' && <span>{pastExhibitions.length}{hasMore && '+'}</span>}
        </h3>
        <p>
          2014년부터 어제까지 끝난 전시 중 <strong>제목</strong>에 ‘{keyword.trim()}’이(가)
          들어간 전시예요. 최근에 끝난 전시부터 보여줘요.
        </p>

        {status === 'loading' && pastExhibitions.length === 0 && (
          <p className="exhibition-empty">지난 전시를 찾는 중입니다.</p>
        )}

        {status === 'error' && (
          <p className="exhibition-empty">지난 전시를 검색하지 못했습니다. 잠시 뒤 다시 시도해 주세요.</p>
        )}

        {status === 'done' && pastExhibitions.length === 0 && (
          <p className="exhibition-empty">제목에 ‘{keyword.trim()}’이(가) 들어간 지난 전시가 없어요.</p>
        )}

        {visiblePast.length > 0 && (
          <div className="exhibition-grid is-past">
            {visiblePast.map(renderCard)}
          </div>
        )}

        {pastExhibitions.length > 0 && canShowMore && (
          <button
            type="button"
            className="load-more-button"
            disabled={status === 'loading'}
            onClick={showMore}
          >
            {status === 'loading' ? '찾는 중…' : '지난 전시 더보기'}
          </button>
        )}

        {(status === 'done' || status === 'error') && (
          <div className="search-more-help">
            <p>
              <strong>찾는 전시가 없나요?</strong> 공공 데이터에는 2014년 이전
              전시가 거의 없고, 제목으로만 찾을 수 있어요.{' '}
              <a
                href={
                  'https://search.naver.com/search.naver?query=' +
                  encodeURIComponent(`${keyword.trim()} 전시`)
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                네이버에서 ‘{keyword.trim()} 전시’ 찾아보기
              </a>
            </p>
            <button
              type="button"
              className="record-add"
              onClick={() => onAddManual(keyword.trim())}
            >
              다녀온 전시 직접 기록하기
            </button>
          </div>
        )}
      </section>
    </>
  )
}

export default SearchExtras
