import { useEffect, useRef, useState } from 'react'
import { getTodayString } from '../utils/exhibitionFilters'

// 관람일 기본값: 오늘. 이미 끝난 전시면 마지막 날
function getDefaultVisitDate(exhibition) {
  const today = getTodayString()

  return exhibition.endDate && exhibition.endDate < today
    ? exhibition.endDate
    : today
}

function RecordDialog({ exhibition, record, onSave, onRemove, onClose }) {
  const dialogRef = useRef(null)
  const [visitDate, setVisitDate] = useState(
    record?.visitDate || getDefaultVisitDate(exhibition)
  )
  const [rating, setRating] = useState(record?.rating || 0)
  const [memo, setMemo] = useState(record?.memo || '')

  // 개발 모드(StrictMode)에서 effect가 두 번 실행돼도 한 번만 연다.
  // 닫기는 컴포넌트가 사라질 때 대화상자도 함께 사라지므로 따로 하지 않는다
  useEffect(() => {
    const dialog = dialogRef.current

    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  function handleSubmit(event) {
    event.preventDefault()
    onSave({ exhibition, visitDate, rating, memo: memo.trim() })
    onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      className="record-dialog"
      aria-labelledby="record-dialog-title"
      onClose={onClose}
      // 바깥(배경)을 누르면 닫는다
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose()
      }}
    >
      <form method="dialog" onSubmit={handleSubmit}>
        <p className="record-dialog-eyebrow">
          {record ? '관람 기록 수정' : '다녀온 전시 기록하기'}
        </p>
        <h2 id="record-dialog-title">{exhibition.title}</h2>
        <p className="record-dialog-institution">{exhibition.institution}</p>

        <label className="record-field">
          <span>관람일</span>
          <input
            type="date"
            required
            max={getTodayString()}
            value={visitDate}
            onChange={(event) => setVisitDate(event.target.value)}
          />
        </label>

        <fieldset className="record-field record-rating">
          <legend>별점</legend>
          <div>
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                className={value <= rating ? 'is-active' : ''}
                aria-label={`${value}점`}
                aria-pressed={value === rating}
                // 같은 별을 다시 누르면 별점을 지운다
                onClick={() => setRating(value === rating ? 0 : value)}
              >
                ★
              </button>
            ))}
            <span className="record-rating-text">
              {rating ? `${rating}점` : '선택 안 함'}
            </span>
          </div>
        </fieldset>

        <label className="record-field">
          <span>한 줄 메모</span>
          <textarea
            rows={3}
            maxLength={300}
            placeholder="기억에 남는 작품, 함께 간 사람, 다시 가고 싶은 이유…"
            value={memo}
            onChange={(event) => setMemo(event.target.value)}
          />
        </label>

        <div className="record-dialog-actions">
          {record && (
            <button
              type="button"
              className="record-delete"
              onClick={() => {
                onRemove(exhibition.id)
                onClose()
              }}
            >
              기록 삭제
            </button>
          )}
          <button type="button" className="record-cancel" onClick={onClose}>
            취소
          </button>
          <button type="submit" className="record-save">
            저장
          </button>
        </div>
      </form>
    </dialog>
  )
}

export default RecordDialog
