import { useEffect, useRef, useState } from 'react'
import { getTodayString } from '../utils/exhibitionFilters'

// 직접 기록할 때 고르는 지역 (목록 API의 지역 표기와 같게)
const REGIONS = [
  '서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기',
  '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주',
]

// 관람일 기본값: 오늘. 이미 끝난 전시면 마지막 날
function getDefaultVisitDate(exhibition) {
  const today = getTodayString()

  return exhibition.endDate && exhibition.endDate < today
    ? exhibition.endDate
    : today
}

function RecordDialog({ exhibition, record, onSave, onRemove, onClose, onEdit }) {
  const dialogRef = useRef(null)
  const [visitDate, setVisitDate] = useState(
    record?.visitDate || getDefaultVisitDate(exhibition)
  )
  const [rating, setRating] = useState(record?.rating || 0)
  const [memo, setMemo] = useState(record?.memo || '')

  // 목록에 없는 전시는 전시 정보도 직접 입력한다
  const isManual = Boolean(exhibition.isManual)
  const [info, setInfo] = useState({
    title: exhibition.title,
    institution: exhibition.institution,
    region: exhibition.region === '기타' ? '' : exhibition.region,
    startDate: exhibition.startDate,
    endDate: exhibition.endDate,
  })

  // 새로 기록할 때 관람일을 아직 고르지 않았다면 입력한 전시 기간을 따라간다
  const [isVisitDateTouched, setIsVisitDateTouched] = useState(Boolean(record))

  const updateInfo = (name) => (event) => {
    const next = { ...info, [name]: event.target.value }
    setInfo(next)

    if (!isVisitDateTouched && (name === 'startDate' || name === 'endDate')) {
      const periodDate = next.endDate || next.startDate
      const today = getTodayString()

      setVisitDate(periodDate && periodDate < today ? periodDate : today)
    }
  }

  // 개발 모드(StrictMode)에서 effect가 두 번 실행돼도 한 번만 연다.
  // 닫기는 컴포넌트가 사라질 때 대화상자도 함께 사라지므로 따로 하지 않는다
  useEffect(() => {
    const dialog = dialogRef.current

    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  function handleSubmit(event) {
    event.preventDefault()

    // 전시 기간을 모르면 관람일로 채워 '전시 종료' 상태로 보이게 한다
    const savedExhibition = isManual
      ? {
          ...exhibition,
          title: info.title.trim(),
          institution: info.institution.trim(),
          region: info.region || '기타',
          startDate: info.startDate || info.endDate || visitDate,
          endDate: info.endDate || info.startDate || visitDate,
        }
      : exhibition

    onSave({ exhibition: savedExhibition, visitDate, rating, memo: memo.trim() })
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
      <form method="dialog" onSubmit={handleSubmit} onChange={onEdit}>
        <p className="record-dialog-eyebrow">
          {record
            ? '관람 기록 수정'
            : isManual
              ? '직접 기록'
              : '다녀온 전시 기록하기'}
        </p>

        {isManual ? (
          <>
            <h2 id="record-dialog-title">목록에 없는 전시 기록하기</h2>
            <p className="record-dialog-institution">
              오래전에 다녀온 전시도 직접 입력해 관람 기록으로 남길 수 있어요.
            </p>

            <label className="record-field">
              <span>
                전시 제목 <em className="record-required">필수</em>
              </span>
              <input
                type="text"
                required
                maxLength={100}
                placeholder="예) 모네, 빛을 그리다"
                value={info.title}
                onChange={updateInfo('title')}
              />
            </label>

            <div className="record-field-row">
              <label className="record-field">
                <span>장소</span>
                <input
                  type="text"
                  maxLength={60}
                  placeholder="예) 국립현대미술관"
                  value={info.institution}
                  onChange={updateInfo('institution')}
                />
              </label>

              <label className="record-field">
                <span>지역</span>
                <select value={info.region} onChange={updateInfo('region')}>
                  <option value="">선택</option>
                  {REGIONS.map((region) => (
                    <option key={region} value={region}>
                      {region}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <fieldset className="record-field">
              <legend>전시 기간 (모르면 비워 두세요)</legend>
              <div className="record-period">
                <input
                  type="date"
                  aria-label="전시 시작일"
                  max={info.endDate || undefined}
                  value={info.startDate}
                  onChange={updateInfo('startDate')}
                />
                <span aria-hidden="true">–</span>
                <input
                  type="date"
                  aria-label="전시 종료일"
                  min={info.startDate || undefined}
                  value={info.endDate}
                  onChange={updateInfo('endDate')}
                />
              </div>
            </fieldset>
          </>
        ) : (
          <>
            <h2 id="record-dialog-title">{exhibition.title}</h2>
            <p className="record-dialog-institution">{exhibition.institution}</p>
          </>
        )}

        <label className="record-field">
          <span>관람일</span>
          <input
            type="date"
            required
            max={getTodayString()}
            value={visitDate}
            onChange={(event) => {
              setVisitDate(event.target.value)
              setIsVisitDateTouched(true)
            }}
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
                onClick={() => {
                  setRating(value === rating ? 0 : value)
                  onEdit()
                }}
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
