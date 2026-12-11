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

function RecordList({ records, onEdit, onAddManual }) {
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
