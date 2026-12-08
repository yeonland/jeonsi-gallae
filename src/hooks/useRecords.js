import { useEffect, useState } from 'react'

const STORAGE_KEY = 'jeonsi-gallae:records'

function readRecords() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))

    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

// 관람 기록: { exhibition, visitDate, rating, memo, updatedAt }
// 전시가 끝나 API 목록에서 빠져도 기록이 남도록 전시 정보째 저장한다
export function useRecords() {
  const [records, setRecords] = useState(readRecords)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
    } catch {
      // 저장소를 쓸 수 없는 환경에서는 새로고침 전까지만 유지
    }
  }, [records])

  const recordMap = new Map(
    records.map((record) => [record.exhibition.id, record])
  )

  function saveRecord(record) {
    setRecords((current) => [
      { ...record, updatedAt: new Date().toISOString() },
      ...current.filter(
        (item) => item.exhibition.id !== record.exhibition.id
      ),
    ])
  }

  function removeRecord(exhibitionId) {
    setRecords((current) =>
      current.filter((item) => item.exhibition.id !== exhibitionId)
    )
  }

  return { records, recordMap, saveRecord, removeRecord }
}
