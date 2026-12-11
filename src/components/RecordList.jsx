import { useRef, useState } from 'react'

function formatVisitDate(dateString) {
  const [year, month, day] = dateString.split('-')

  return `${year}. ${Number(month)}. ${Number(day)}.`
}

function getTopItem(values) {
  const counts = new Map()

  values.filter(Boolean).forEach((value) => {
    counts.set(value, (counts.get(value) || 0) + 1)
  })

  const [top] = [...counts.entries()].sort((a, b) => b[1] - a[1])

  return top && top[1] > 1 ? top[0] : ''
}

function RecordSummary({ records }) {
  const thisYear = String(new Date().getFullYear())
  const yearCount = records.filter((record) =>
    record.visitDate.startsWith(thisYear)
  ).length
  const rated = records.filter((record) => record.rating > 0)
  const average = rated.length
    ? (rated.reduce((sum, record) => sum + record.rating, 0) / rated.length).toFixed(1)
    : ''
  const topRegion = getTopItem(records.map((record) => record.exhibition.region))
  const topInstitution = getTopItem(
    records.map((record) => record.exhibition.institution)
  )

  return (
    <dl className="record-summary">
      <div>
        <dt>전체 관람</dt>
        <dd>{records.length}개</dd>
      </div>
      <div>
        <dt>{thisYear}년</dt>
        <dd>{yearCount}개</dd>
      </div>
      {average && (
        <div>
          <dt>평균 별점</dt>
          <dd>★ {average}</dd>
        </div>
      )}
      {(topInstitution || topRegion) && (
        <div>
          <dt>자주 간 곳</dt>
          <dd>{topInstitution || topRegion}</dd>
        </div>
      )}
    </dl>
  )
}

function downloadBackup(records) {
  const blob = new Blob(
    [JSON.stringify({ app: 'jeonsi-gallae', version: 1, records }, null, 2)],
    { type: 'application/json' }
  )
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = `jeonsi-gallae-records-${new Date().toISOString().slice(0, 10)}.json`
  // 링크가 문서에 붙어 있어야 지정한 파일 이름으로 저장된다
  document.body.append(link)
  link.click()
  link.remove()
  // 일부 브라우저(사파리)는 바로 해제하면 저장이 취소되어 잠시 뒤에 해제한다
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// 기록은 브라우저에만 저장되므로, 파일로 내보내고 다시 불러올 수 있게 한다
function RecordBackup({ records, onImport }) {
  const inputRef = useRef(null)
  const [message, setMessage] = useState('')

  async function handleFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''

    if (!file) return

    try {
      const data = JSON.parse(await file.text())
      const list = Array.isArray(data) ? data : data.records

      if (!Array.isArray(list)) throw new Error('형식 오류')

      const count = onImport(list)

      setMessage(
        count > 0
          ? `기록 ${count}개를 불러왔어요.`
          : '불러올 수 있는 기록이 없었어요.'
      )
    } catch {
      setMessage('전시갈래 백업 파일이 아니에요. 파일을 확인해 주세요.')
    }
  }

  return (
    <div className="record-backup">
      <button
        type="button"
        disabled={records.length === 0}
        onClick={() => downloadBackup(records)}
      >
        백업 파일 저장
      </button>
      <button type="button" onClick={() => inputRef.current?.click()}>
        백업 불러오기
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={handleFile}
      />
      <span className="record-backup-note" role="status">
        {message || '기록은 이 브라우저에만 저장돼요. 기기를 바꾸기 전에 백업해 두세요.'}
      </span>
    </div>
  )
}

function RecordList({ records, onEdit, onImport, onAddManual }) {
  const addButton = (
    <div className="record-list-header">
      <button type="button" className="record-add" onClick={() => onAddManual()}>
        + 목록에 없는 전시 기록하기
      </button>
    </div>
  )

  if (records.length === 0) {
    return (
      <>
        {addButton}
        <p className="exhibition-empty">
          아직 관람 기록이 없습니다. 다녀온 전시 카드의 ‘기록’을 눌러 남기거나,
          목록에 없는 전시는 직접 기록해 보세요.
        </p>
        <RecordBackup records={records} onImport={onImport} />
      </>
    )
  }

  const sorted = [...records].sort(
    (a, b) =>
      b.visitDate.localeCompare(a.visitDate) ||
      b.updatedAt.localeCompare(a.updatedAt)
  )

  return (
    <>
      {addButton}
      <RecordSummary records={records} />
      <RecordBackup records={records} onImport={onImport} />

      <ol className="record-list">
        {sorted.map((record) => {
          const { exhibition } = record

          return (
            <li key={exhibition.id} className="record-item">
              <div className="record-item-poster">
                {exhibition.thumbnail ? (
                  <img src={exhibition.thumbnail} alt="" loading="lazy" />
                ) : (
                  <span>{exhibition.title}</span>
                )}
              </div>

              <div className="record-item-content">
                <p className="record-item-date">
                  <time dateTime={record.visitDate}>
                    {formatVisitDate(record.visitDate)}
                  </time>
                  {record.rating > 0 && (
                    <span
                      className="record-item-rating"
                      aria-label={`별점 ${record.rating}점`}
                    >
                      {'★'.repeat(record.rating)}
                      <span aria-hidden="true">
                        {'★'.repeat(5 - record.rating)}
                      </span>
                    </span>
                  )}
                </p>
                <h3>{exhibition.title}</h3>
                <p className="record-item-institution">
                  {exhibition.institution}
                  {exhibition.region && ` · ${exhibition.region}`}
                </p>
                {record.memo && (
                  <p className="record-item-memo">{record.memo}</p>
                )}
              </div>

              <button
                type="button"
                className="record-item-edit"
                onClick={() => onEdit(exhibition)}
                aria-label={`${exhibition.title} 기록 수정`}
              >
                수정
              </button>
            </li>
          )
        })}
      </ol>
    </>
  )
}

export default RecordList
