import { useMemo, useState } from 'react'
import { getTodayString } from '../utils/exhibitionFilters'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

// 오늘이 속한 달부터 1년 뒤까지 넘겨 볼 수 있다
const MAX_MONTHS_AHEAD = 12

// 이번 달은 지난 주를 빼고 보여주되, 월말에도 비어 보이지 않게 채우는 최소 주 수
const MIN_WEEKS = 3

const pad = (value) => String(value).padStart(2, '0')

function toDateString(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function toMonthIndex(dateString) {
  const [year, month] = dateString.split('-').map(Number)

  return year * 12 + (month - 1)
}

// 달력 한 장에 들어갈 날짜 (앞뒤 달의 날짜로 주 단위를 채운다).
// 이번 달은 오늘이 속한 주부터 시작한다
function getMonthDays(monthIndex, today) {
  const year = Math.floor(monthIndex / 12)
  const month = monthIndex % 12
  const first = new Date(year, month, 1)
  const start = new Date(year, month, 1 - first.getDay())
  const lastDate = new Date(year, month + 1, 0).getDate()
  const monthWeeks = Math.ceil((first.getDay() + lastDate) / 7)
  const isThisMonth = monthIndex === toMonthIndex(today)
  const skippedWeeks = isThisMonth
    ? Math.floor((first.getDay() + Number(today.slice(8)) - 1) / 7)
    : 0
  const weeks = isThisMonth
    ? Math.max(monthWeeks - skippedWeeks, MIN_WEEKS)
    : monthWeeks

  return Array.from({ length: weeks * 7 }, (_, index) => {
    const date = new Date(start)
    date.setDate(start.getDate() + skippedWeeks * 7 + index)

    return {
      dateString: toDateString(date),
      day: date.getDate(),
      weekday: date.getDay(),
      isCurrentMonth: date.getMonth() === month,
    }
  })
}

function formatMonthDay(dateString) {
  const [, month, day] = dateString.split('-').map(Number)

  return `${month}월 ${day}일`
}

// 날짜마다 볼 수 있는 전시 수를 세고, 찜한 전시는 마감일에만 따로 표시한다
function ExhibitionCalendar({
  exhibitions,
  favoriteIds,
  selectedDate,
  onSelectDate,
}) {
  const today = getTodayString()
  const todayMonth = toMonthIndex(today)
  const [monthIndex, setMonthIndex] = useState(() =>
    selectedDate ? toMonthIndex(selectedDate) : todayMonth
  )
  const [shownDate, setShownDate] = useState(selectedDate)

  // 관람일 입력칸에서 다른 달을 고르면 달력도 그 달로 넘긴다
  if (selectedDate !== shownDate) {
    setShownDate(selectedDate)
    if (selectedDate) setMonthIndex(toMonthIndex(selectedDate))
  }

  const days = useMemo(() => getMonthDays(monthIndex, today), [monthIndex, today])

  const { counts, deadlines } = useMemo(() => {
    const counts = new Map()
    const deadlines = new Map()
    const first = days[0].dateString
    const last = days[days.length - 1].dateString

    exhibitions.forEach((exhibition) => {
      const { startDate, endDate } = exhibition

      if (!startDate || !endDate || endDate < first || startDate > last) {
        return
      }

      days.forEach(({ dateString }) => {
        if (startDate <= dateString && endDate >= dateString) {
          counts.set(dateString, (counts.get(dateString) || 0) + 1)
        }
      })

      if (favoriteIds.has(exhibition.id) && endDate >= first && endDate <= last) {
        deadlines.set(endDate, [...(deadlines.get(endDate) || []), exhibition])
      }
    })

    return { counts, deadlines }
  }, [exhibitions, favoriteIds, days])

  const monthDeadlines = days
    .filter(
      ({ dateString, isCurrentMonth }) =>
        isCurrentMonth && dateString >= today && deadlines.has(dateString)
    )
    .flatMap(({ dateString }) =>
      deadlines.get(dateString).map((exhibition) => ({ dateString, exhibition }))
    )

  const year = Math.floor(monthIndex / 12)
  const month = (monthIndex % 12) + 1

  return (
    <div className="calendar">
      <div className="calendar-header">
        <button
          type="button"
          className="calendar-nav"
          aria-label="이전 달"
          disabled={monthIndex <= todayMonth}
          onClick={() => setMonthIndex((current) => current - 1)}
        >
          ‹
        </button>

        <h3 aria-live="polite">
          {year}년 {month}월
        </h3>

        <button
          type="button"
          className="calendar-nav"
          aria-label="다음 달"
          disabled={monthIndex >= todayMonth + MAX_MONTHS_AHEAD}
          onClick={() => setMonthIndex((current) => current + 1)}
        >
          ›
        </button>

        {monthIndex !== todayMonth && (
          <button
            type="button"
            className="calendar-today"
            onClick={() => setMonthIndex(todayMonth)}
          >
            이번 달
          </button>
        )}
      </div>

      <div className="calendar-grid" role="grid" aria-label={`${year}년 ${month}월 전시 달력`}>
        {WEEKDAYS.map((weekday, index) => (
          <span
            key={weekday}
            className={`calendar-weekday calendar-weekday-${index}`}
            role="columnheader"
          >
            {weekday}
          </span>
        ))}

        {days.map(({ dateString, day, weekday, isCurrentMonth }) => {
          const count = counts.get(dateString) || 0
          const dayDeadlines = deadlines.get(dateString) || []
          const isPast = dateString < today
          const isSelected = dateString === selectedDate

          const classNames = [
            'calendar-day',
            `calendar-day-${weekday}`,
            !isCurrentMonth && 'is-outside',
            isPast && 'is-past',
            dateString === today && 'is-today',
            isSelected && 'is-selected',
            dayDeadlines.length > 0 && !isPast && 'has-deadline',
          ]
            .filter(Boolean)
            .join(' ')

          const label = [
            formatMonthDay(dateString),
            `볼 수 있는 전시 ${count}개`,
            dayDeadlines.length > 0 &&
              `찜한 전시 ${dayDeadlines.length}개 마감`,
          ]
            .filter(Boolean)
            .join(', ')

          return (
            <button
              key={dateString}
              type="button"
              role="gridcell"
              className={classNames}
              disabled={isPast}
              aria-pressed={isSelected}
              aria-label={label}
              title={dayDeadlines.map((item) => `♥ ${item.title} 마감`).join('\n') || undefined}
              // 선택한 날짜를 다시 누르면 선택을 해제한다
              onClick={() => onSelectDate(isSelected ? '' : dateString)}
            >
              <span className="calendar-day-number">
                {/* 다음 달로 넘어가는 날은 몇 월인지 함께 보여준다 */}
                {day === 1 && !isCurrentMonth
                  ? `${Number(dateString.slice(5, 7))}/1`
                  : day}
              </span>

              {!isPast && count > 0 && (
                <span className="calendar-day-count">{count}</span>
              )}

              {!isPast && dayDeadlines.length > 0 && (
                <span className="calendar-day-deadline" aria-hidden="true">
                  ♥<span className="calendar-day-deadline-text"> 마감</span>
                  {dayDeadlines.length > 1 && ` ${dayDeadlines.length}`}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <p className="calendar-legend">
        <span>숫자는 그날 볼 수 있는 전시 수예요.</span>
        <span>
          <span className="calendar-legend-deadline">♥ 마감</span> 찜한
          전시의 마지막 날
        </span>
      </p>

      {monthDeadlines.length > 0 && (
        <div className="calendar-deadlines">
          <h4>{month}월에 끝나는 찜한 전시</h4>
          <ul>
            {monthDeadlines.map(({ dateString, exhibition }) => (
              <li key={exhibition.id}>
                <button
                  type="button"
                  onClick={() => onSelectDate(dateString)}
                >
                  <time dateTime={dateString}>{formatMonthDay(dateString)}</time>
                  <span>{exhibition.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export default ExhibitionCalendar
