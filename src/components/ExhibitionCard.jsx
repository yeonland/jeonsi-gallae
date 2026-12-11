import { useState } from 'react'
import { getExhibitionStatus } from '../utils/getExhibitionStatus'
import { getDaysLeft, getPriceLabel } from '../utils/exhibitionFilters'

function formatDistance(km) {
  if (km < 1) return `${Math.round(km * 1000)}m`

  return `${km < 10 ? km.toFixed(1) : Math.round(km)}km`
}

function ExhibitionCard({
  exhibition,
  isFavorite,
  onToggleFavorite,
  record = null,
  onRecord,
  distance = null,
}) {
  const status = getExhibitionStatus(
    exhibition.startDate,
    exhibition.endDate
  )

  // 오래된 전시는 포스터 주소가 깨진 경우가 있어, 실패하면 제목으로 대신한다
  const [isPosterBroken, setIsPosterBroken] = useState(false)

  const daysLeft = getDaysLeft(exhibition.endDate)
  const priceLabel = getPriceLabel(exhibition)
  // 무료는 위쪽 뱃지로 강조하고, 금액 안내는 아래 정보 줄에 둔다
  const isFreeExhibition = priceLabel === '무료'

  const linkUrl =
    `/api/culture-link?seq=${encodeURIComponent(exhibition.id)}` +
    `&title=${encodeURIComponent(exhibition.title)}`

  return (
    <article className="exhibition-card">
      <a
        className="exhibition-card-poster"
        href={linkUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${exhibition.title} 상세 페이지 열기 (새 창)`}
      >
        {exhibition.thumbnail && !isPosterBroken ? (
          <img
            src={exhibition.thumbnail}
            alt=""
            loading="lazy"
            onError={() => setIsPosterBroken(true)}
          />
        ) : (
          <strong>{exhibition.title}</strong>
        )}
      </a>

      <div className="exhibition-card-content">
        <div className="exhibition-card-top">
          <div className="exhibition-card-badges">
            <span className={`status-badge status-badge-${status.key}`}>
              {status.label}
            </span>

            {status.key === 'ongoing' && daysLeft <= 14 && (
              <span className="status-badge status-badge-closing">
                {daysLeft === 0 ? '오늘 종료' : `D-${daysLeft}`}
              </span>
            )}

            {isFreeExhibition && (
              <span className="status-badge status-badge-free">무료</span>
            )}

          </div>

          <div className="exhibition-card-actions">
            {status.key !== 'upcoming' && (
              <button
                type="button"
                className={`record-button${record ? ' is-active' : ''}`}
                aria-label={`${exhibition.title} ${record ? '관람 기록 수정' : '관람 기록 남기기'}`}
                onClick={() => onRecord(exhibition)}
              >
                {/* 기록한 전시는 버튼이 '다녀옴 ★4'로 바뀌어 뱃지 역할도 한다 */}
                {record
                  ? `다녀옴${record.rating > 0 ? ` ★${record.rating}` : ''}`
                  : '기록'}
              </button>
            )}

            <button
              type="button"
              className={`favorite-button${isFavorite ? ' is-active' : ''}`}
              aria-label={`${exhibition.title} ${isFavorite ? '찜 해제' : '찜하기'}`}
              aria-pressed={isFavorite}
              onClick={() => onToggleFavorite(exhibition)}
            >
              {isFavorite ? '♥' : '♡'}
            </button>
          </div>
        </div>

        <h3>
          <a href={linkUrl} target="_blank" rel="noopener noreferrer">
            {exhibition.title}
          </a>
        </h3>

        <p className="exhibition-card-institution">
          {exhibition.institution}
        </p>

        <p className="exhibition-card-date">
          {exhibition.startDate} – {exhibition.endDate}
        </p>

        <div className="exhibition-card-info">
          {distance !== null && (
            <span className="distance">{formatDistance(distance)}</span>
          )}
          <span>{exhibition.region}</span>
          {exhibition.sigungu && <span>{exhibition.sigungu}</span>}
          {priceLabel && !isFreeExhibition && (
            <span title={exhibition.price || undefined}>{priceLabel}</span>
          )}
        </div>
      </div>
    </article>
  )
}

export default ExhibitionCard
