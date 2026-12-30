import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import ExhibitionCard from './components/ExhibitionCard'
import {
  getCultureExhibitions,
  getExhibitionPrices,
  getMuseumExhibitions,
} from './api/cultureApi'
import { mergeExhibitions } from './utils/mergeExhibitions'
import { useFavorites } from './hooks/useFavorites'
import { useRecords } from './hooks/useRecords'
import RecordDialog from './components/RecordDialog'
import RecordList from './components/RecordList'
import { HeartIcon, LogoMark, SearchIcon, TicketIcon } from './components/NavIcons'
import ExhibitionCalendar from './components/ExhibitionCalendar'
import SearchExtras from './components/SearchExtras'
import { usePastSearch } from './hooks/usePastSearch'
import {
  getSavedVisibleCount,
  useScreenPosition,
} from './hooks/useScreenPosition'
import {
  SORT_OPTIONS,
  QUICK_FILTERS,
  filterExhibitions,
  getDaysLeft,
  getExhibitionDistance,
  getQuickFilterConditions,
  getRegions,
  getTodayString,
} from './utils/exhibitionFilters'
import { hasFreeWord, removeFreeWord } from './utils/searchWords'

// 지도 라이브러리는 지도 보기를 처음 열 때만 불러온다
const ExhibitionMap = lazy(() => import('./components/ExhibitionMap'))

const DISPLAY_OPTIONS = [
  { key: 'list', label: '목록' },
  { key: 'calendar', label: '달력' },
  { key: 'map', label: '지도' },
]

const PAGE_SIZE = 12

// 지난 전시 탭은 최근 이 기간 안에 끝난 전시를 보여준다 (api/_lib/culture.js와 같은 값)
const PAST_DAYS = 90

const INITIAL_FILTERS = {
  keyword: '',
  quick: 'all',
  region: 'all',
  visitDate: '',
  sort: 'recommended',
}

// 주소(쿼리스트링) ↔ 화면 상태. 새로고침·링크 공유 때 같은 화면을 보여준다
const URL_KEYS = {
  keyword: 'q',
  quick: 'quick',
  region: 'region',
  visitDate: 'date',
  sort: 'sort',
}

const VIEWS = ['all', 'favorites', 'records', 'past']
const DISPLAYS = ['list', 'calendar', 'map']

function readUrlState() {
  const params = new URLSearchParams(window.location.search)
  const filters = { ...INITIAL_FILTERS }

  const keyword = params.get(URL_KEYS.keyword)
  if (keyword) filters.keyword = keyword.slice(0, 100)

  const quick = params.get(URL_KEYS.quick)
  if (QUICK_FILTERS.some((option) => option.key === quick)) filters.quick = quick

  const region = params.get(URL_KEYS.region)
  if (region) filters.region = region

  const visitDate = params.get(URL_KEYS.visitDate)
  if (/^\d{4}-\d{2}-\d{2}$/.test(visitDate || '')) filters.visitDate = visitDate

  // 가까운 순은 위치 권한이 필요해 주소로는 복원하지 않는다
  const sort = params.get(URL_KEYS.sort)
  if (sort !== 'distance' && SORT_OPTIONS.some((option) => option.key === sort)) {
    filters.sort = sort
  }

  const view = params.get('view')
  const display = params.get('display')

  return {
    filters,
    view: VIEWS.includes(view) ? view : 'all',
    display: DISPLAYS.includes(display) ? display : 'list',
  }
}

// 탭·보기 방식을 옮기면(isMove) 방문 기록을 남겨 뒤로가기로 돌아올 수 있게 하고,
// 검색어·필터는 바뀔 때마다 쌓이지 않도록 지금 주소만 고친다
function writeUrlState({ filters, view, display }, isMove) {
  const params = new URLSearchParams()

  Object.entries(URL_KEYS).forEach(([name, key]) => {
    if (filters[name] !== INITIAL_FILTERS[name] && filters[name] !== 'distance') {
      params.set(key, filters[name])
    }
  })

  if (view !== 'all') params.set('view', view)
  if (display !== 'list') params.set('display', display)

  const query = params.toString()
  const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`

  if (nextUrl !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
    if (isMove) window.history.pushState(null, '', nextUrl)
    else window.history.replaceState(window.history.state, '', nextUrl)
  }
}

const initialUrlState = readUrlState()

function formatMonthDay(dateString) {
  const [, month, day] = dateString.split('-').map(Number)

  return `${month}월 ${day}일`
}

function App() {
  const [cultureExhibitions, setCultureExhibitions] = useState([])
  const [museumExhibitions, setMuseumExhibitions] = useState([])
  const [isMuseumFailed, setIsMuseumFailed] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [prices, setPrices] = useState({})
  const [priceProgress, setPriceProgress] = useState(null)
  const [filters, setFilters] = useState(initialUrlState.filters)
  const [view, setView] = useState(initialUrlState.view)
  const [display, setDisplay] = useState(initialUrlState.display)
  const [visibleCount, setVisibleCount] = useState(() =>
    getSavedVisibleCount(PAGE_SIZE)
  )
  const { savePosition, restorePosition } = useScreenPosition(visibleCount)
  const [location, setLocation] = useState(null)
  const [locationStatus, setLocationStatus] = useState('idle')
  const { favorites, favoriteIds, toggleFavorite } = useFavorites()
  const { records, recordMap, saveRecord, removeRecord, importRecords } =
    useRecords()
  // 좁은 화면에서만 쓰는 상태: 관람일·지역·정렬을 '필터' 버튼으로 접어 둔다
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const [recordTarget, setRecordTarget] = useState(null)
  const shownScreen = useRef({ view, display })
  const isRecordOpen = useRef(false)
  const isRecordEdited = useRef(false)
  const [pastExhibitions, setPastExhibitions] = useState([])
  const [pastStatus, setPastStatus] = useState('idle')
  // 전체 전시 탭에서 검색하면 지난 전시도 함께 찾는다
  const pastSearch = usePastSearch(filters.keyword, view === 'all')

  function loadExhibitions() {
    return getCultureExhibitions()
      .then(setCultureExhibitions)
      .catch((error) => {
        console.error(error)
        setError('전시 정보를 불러오지 못했습니다.')
      })
      .finally(() => setIsLoading(false))
  }

  function retryExhibitions() {
    setIsLoading(true)
    setError('')
    loadExhibitions()
  }

  useEffect(() => {
    // 기존 전시 목록을 먼저 보여준다
    loadExhibitions()

    // 박물관 전시는 뒤에서 따로 받아 합친다. 실패하거나 늦어도 목록은 그대로 쓸 수 있다
    getMuseumExhibitions()
      .then(setMuseumExhibitions)
      .catch((error) => {
        console.error(error)
        setIsMuseumFailed(true)
      })
  }, [])

  const exhibitions = useMemo(
    () => mergeExhibitions(cultureExhibitions, museumExhibitions),
    [cultureExhibitions, museumExhibitions]
  )

  // 주소에 view=past가 있으면 첫 화면에서 바로 지난 전시를 불러온다
  useEffect(() => {
    if (initialUrlState.view === 'past') loadPastExhibitions()
  }, [])

  useEffect(() => {
    const isMove =
      shownScreen.current.view !== view ||
      shownScreen.current.display !== display

    shownScreen.current = { view, display }
    writeUrlState({ filters, view, display }, isMove)
  }, [filters, view, display])

  // 뒤로가기·앞으로가기: 기록 창이 열려 있으면 창만 닫고, 아니면 주소에 맞는 화면으로
  useEffect(() => {
    function handlePopState() {
      if (isRecordOpen.current) {
        if (
          isRecordEdited.current &&
          !window.confirm('저장하지 않은 내용이 있어요. 기록 창을 닫을까요?')
        ) {
          window.history.pushState({ isRecordOpen: true }, '')
          return
        }

        isRecordOpen.current = false
        setRecordTarget(null)
        return
      }

      const next = readUrlState()

      setFilters((current) => ({
        ...next.filters,
        // 가까운 순은 주소에 남지 않으므로 고른 상태를 유지한다
        sort: current.sort === 'distance' ? 'distance' : next.filters.sort,
      }))
      setDisplay(next.display)

      if (next.view !== view) changeView(next.view)

      // 주소 안에서 이동한 경우(#…)에는 저장된 위치가 없어 그대로 둔다
      if (window.history.state?.visibleCount) {
        setVisibleCount(getSavedVisibleCount(PAGE_SIZE))
        restorePosition()
      }
    }

    window.addEventListener('popstate', handlePopState)

    return () => window.removeEventListener('popstate', handlePopState)
  })

  // 목록을 먼저 보여주고, 관람료는 뒤에서 이어서 받아 합친다
  useEffect(() => {
    const controller = new AbortController()

    getExhibitionPrices((pagePrices, progress) => {
      setPrices((current) => ({ ...current, ...pagePrices }))
      setPriceProgress(progress)
    }, controller.signal).catch((error) => {
      if (error.name !== 'AbortError') {
        console.error(error)
        setPriceProgress({ failed: true })
      }
    })

    return () => controller.abort()
  }, [])

  const isPriceLoading =
    !priceProgress ||
    (!priceProgress.failed &&
      priceProgress.page < priceProgress.totalPages)

  function updateFilter(name, value) {
    setFilters((current) => ({ ...current, [name]: value }))
    setVisibleCount(PAGE_SIZE)
  }

  // 가까운 순을 고를 때만 위치 권한을 요청한다
  function requestLocation() {
    if (location) return

    if (!navigator.geolocation) {
      setLocationStatus('unsupported')
      return
    }

    setLocationStatus('loading')

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        })
        setLocationStatus('ready')
      },
      () => setLocationStatus('denied'),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
    )
  }

  function changeSort(nextSort) {
    updateFilter('sort', nextSort)

    if (nextSort === 'distance') requestLocation()
  }

  function resetFilters() {
    setFilters(INITIAL_FILTERS)
    setVisibleCount(PAGE_SIZE)
  }

  // 기록 창을 열 때 방문 기록을 하나 남겨, 뒤로가기로 창만 닫히게 한다
  function openRecord(exhibition) {
    savePosition()
    window.history.pushState({ isRecordOpen: true }, '')
    isRecordOpen.current = true
    isRecordEdited.current = false
    setRecordTarget(exhibition)
  }

  function closeRecord() {
    if (!isRecordOpen.current) return

    isRecordOpen.current = false
    setRecordTarget(null)
    window.history.back()
  }

  // 목록에 없는 전시를 관람 기록으로 직접 남긴다 (제목은 검색어로 미리 채울 수 있다)
  function openManualRecord(title = '') {
    openRecord({
      id: `manual-${Date.now()}`,
      isManual: true,
      title,
      institution: '',
      region: '',
      sigungu: '',
      category: '전시',
      startDate: '',
      endDate: '',
      thumbnail: '',
      gpsX: '',
      gpsY: '',
    })
  }

  // 지난 전시는 탭을 처음 열 때만 불러온다
  async function loadPastExhibitions() {
    setPastStatus('loading')

    try {
      const today = getTodayString()
      const data = await getCultureExhibitions('past')

      // 기간 안에 시작해 아직 진행 중인 전시도 섞여 오므로 끝난 전시만 남긴다
      setPastExhibitions(
        data.filter((exhibition) => exhibition.endDate && exhibition.endDate < today)
      )
      setPastStatus('done')
    } catch (error) {
      console.error(error)
      setPastStatus('error')
    }
  }

  // 옮기기 전에 보던 위치를 남겨, 뒤로가기로 돌아올 때 쓴다
  function showView(nextView) {
    savePosition()
    changeView(nextView)
  }

  function changeView(nextView) {
    setView(nextView)
    setVisibleCount(PAGE_SIZE)

    if (nextView === 'past' && (pastStatus === 'idle' || pastStatus === 'error')) {
      loadPastExhibitions()
    }
  }

  // 헤더 메뉴: 주소 이동 대신 탭을 바꾸고 목록으로 내려간다
  function goToView(event, nextView) {
    event.preventDefault()
    showView(nextView)
    document.getElementById('exhibitions')?.scrollIntoView()
  }

  const isPast = view === 'past'

  const regions = getRegions(isPast ? pastExhibitions : exhibitions)

  const listLoading = isPast
    ? pastStatus === 'idle' || pastStatus === 'loading'
    : isLoading
  const listError = isPast
    ? pastStatus === 'error' && '지난 전시 정보를 불러오지 못했습니다.'
    : error

  const withPrice = (exhibition) =>
    exhibition.id in prices
      ? { ...exhibition, price: prices[exhibition.id] }
      : exhibition

  const isRecords = view === 'records'

  // 별점 4점 이상 준 전시도 찜한 전시처럼 추천 취향에 반영한다
  const tasteExhibitions = [
    ...favorites,
    ...records
      .filter((record) => record.rating >= 4)
      .map((record) => record.exhibition),
  ]

  const sourceList = {
    favorites,
    past: pastExhibitions,
  }[view] || exhibitions

  const baseList = sourceList.map(withPrice)

  // 찜 목록은 종료된 전시도 남겨 두고, 나머지 조건만 적용
  const quickConditions = getQuickFilterConditions(filters.quick)

  const filterOptions = {
    ...filters,
    ...quickConditions,
    status:
      view === 'favorites' && quickConditions.status === 'all'
        ? 'any'
        : quickConditions.status,
    favorites: tasteExhibitions,
    location,
    // 지난 전시는 관람 상태·날짜 조건 없이 최근 종료순으로만 본다
    ...(isPast && {
      status: 'any',
      weekendOnly: false,
      freeOnly: false,
      visitDate: '',
      sort: 'ended',
    }),
  }

  const filteredExhibitions = filterExhibitions(baseList, filterOptions)

  // 접어 둔 필터에 적용된 조건 수 (지난 전시 탭은 지역만 쓴다)
  const detailFilterCount = [
    filters.region !== INITIAL_FILTERS.region,
    !isPast && filters.visitDate !== INITIAL_FILTERS.visitDate,
    !isPast && filters.sort !== INITIAL_FILTERS.sort,
  ].filter(Boolean).length

  // '무료' 칩을 골랐거나 검색어에 '무료'를 적은 경우
  const isFreeOnly =
    !isPast && (filters.quick === 'free' || hasFreeWord(filters.keyword))

  // 무료 전시를 찾을 때 관람료를 받지 못해 빠진 전시 수
  const unknownPriceCount =
    isFreeOnly && !isPriceLoading
      ? filterExhibitions(baseList, {
          ...filterOptions,
          freeOnly: false,
          keyword: removeFreeWord(filters.keyword),
        }).filter((exhibition) => exhibition.price === undefined).length
      : 0

  const isDistanceSort = filters.sort === 'distance' && Boolean(location)
  // 지난 전시에는 달력이 없으므로 목록으로 보여준다
  const currentDisplay = isPast && display === 'calendar' ? 'list' : display
  const isMap = currentDisplay === 'map'
  const isCalendar = currentDisplay === 'calendar'

  // 달력의 날짜별 개수는 관람일을 뺀 나머지 조건으로 센다
  const calendarExhibitions = isCalendar
    ? filterExhibitions(baseList, { ...filterOptions, visitDate: '' })
    : []

  // 달력에서 날짜를 고르기 전에는 아래 목록을 비워 둔다
  const showGrid =
    !isMap && !(isCalendar && !filters.visitDate && !listLoading && !listError)

  const locationMessage = {
    loading: '현재 위치를 확인하는 중이에요',
    denied: '위치 권한이 없어 거리순으로 정렬할 수 없어요. 브라우저에서 위치 권한을 허용해 주세요',
    unsupported: '이 브라우저는 위치 정보를 지원하지 않아요',
  }[locationStatus]

  // 찜한 전시 탭에서는 끝난 전시를 아래 '지난 전시' 구역으로 따로 모은다
  const isFavoritesView = view === 'favorites'
  const isEnded = (exhibition) => getDaysLeft(exhibition.endDate) < 0

  const listExhibitions = isFavoritesView
    ? filteredExhibitions.filter((exhibition) => !isEnded(exhibition))
    : filteredExhibitions

  const endedFavorites =
    isFavoritesView && currentDisplay === 'list'
      ? filteredExhibitions
          .filter(isEnded)
          .sort((a, b) => b.endDate.localeCompare(a.endDate))
      : []

  const visibleExhibitions = listExhibitions.slice(0, visibleCount)

  const isFiltered =
    JSON.stringify(filters) !== JSON.stringify(INITIAL_FILTERS)

  const hasKeyword = filters.keyword.trim() !== ''
  const showSearchExtras =
    view === 'all' && hasKeyword && currentDisplay === 'list' && !listLoading

  let emptyMessage = '조건에 맞는 전시가 없습니다. 필터를 바꿔 보세요.'

  if (view === 'favorites' && favorites.length === 0) {
    emptyMessage = '아직 찜한 전시가 없습니다. 마음에 드는 전시의 ♡를 눌러 보세요.'
  } else if (endedFavorites.length > 0) {
    emptyMessage = '지금 볼 수 있는 찜한 전시가 없어요. 끝난 전시는 아래 지난 전시에 있어요.'
  } else if (isPast && pastExhibitions.length === 0) {
    emptyMessage = '최근에 끝난 전시 정보가 없습니다.'
  } else if (showSearchExtras) {
    emptyMessage = '지금 볼 수 있는 전시 중에는 찾는 전시가 없어요. 아래 지난 전시도 확인해 보세요.'
  } else if (view === 'all' && exhibitions.length === 0) {
    emptyMessage = '지금 볼 수 있는 전시 정보가 없습니다.'
  }

  return (
    <div className="app" id="top">
      <header className="header">
        <a href="#top" className="logo" onClick={savePosition}>
          <LogoMark />
          전시갈래
        </a>

        <nav className="nav" aria-label="주요 메뉴">
          <a
            href="#exhibitions"
            className={view === 'all' ? 'is-active' : ''}
            aria-label="전시 찾기"
            title="전시 찾기"
            onClick={(event) => goToView(event, 'all')}
          >
            <SearchIcon />
          </a>
          <a
            href="#exhibitions"
            className={view === 'favorites' ? 'is-active' : ''}
            aria-label={`찜한 전시 ${favorites.length}개`}
            title="찜한 전시"
            onClick={(event) => goToView(event, 'favorites')}
          >
            <HeartIcon />
            {favorites.length > 0 && (
              <span className="nav-count">{favorites.length}</span>
            )}
          </a>
          <a
            href="#exhibitions"
            className={isRecords ? 'is-active' : ''}
            aria-label={`관람 기록 ${records.length}개`}
            title="관람 기록"
            onClick={(event) => goToView(event, 'records')}
          >
            <TicketIcon />
            {records.length > 0 && (
              <span className="nav-count">{records.length}</span>
            )}
          </a>
        </nav>
      </header>

      <main>
        <section className="hero">
          <p className="hero-eyebrow">이번 주말, 어디 갈래?</p>

          <h1>가려던 전시, 여기서 바로 찾아보세요.</h1>

          <form
            className="search-box"
            role="search"
            onSubmit={(event) => {
              // 검색은 입력하는 대로 바로 반영되므로, 버튼은 결과 목록으로 이동시킨다
              event.preventDefault()
              showView('all')
              document
                .getElementById('exhibitions')
                ?.scrollIntoView({ behavior: 'smooth' })
            }}
          >
            <label htmlFor="search" className="sr-only">
              전시명, 미술관, 지역 검색
            </label>

            <input
              id="search"
              type="search"
              placeholder="전시명, 미술관, 지역으로 검색"
              value={filters.keyword}
              onChange={(event) =>
                updateFilter('keyword', event.target.value)
              }
            />

            <button type="submit">검색</button>
          </form>
        </section>

        <section
          id="exhibitions"
          className="exhibition-section"
        >
          {/* 탭과 보기 방식(목록·달력·지도)을 한 줄에 둔다 */}
          <div className="view-header">
            <div className="view-tabs" role="tablist" aria-label="전시 목록 보기">
              <button
                type="button"
                role="tab"
                aria-selected={view === 'all'}
                className={view === 'all' ? 'is-active' : ''}
                onClick={() => showView('all')}
              >
                전체 전시
                {!isLoading && !error && <span>{exhibitions.length}</span>}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={view === 'favorites'}
                className={view === 'favorites' ? 'is-active' : ''}
                onClick={() => showView('favorites')}
              >
                찜한 전시
                <span>{favorites.length}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={isRecords}
                className={isRecords ? 'is-active' : ''}
                onClick={() => showView('records')}
              >
                관람 기록
                <span>{records.length}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={isPast}
                className={isPast ? 'is-active' : ''}
                onClick={() => showView('past')}
              >
                지난 전시
                {pastStatus === 'done' && <span>{pastExhibitions.length}</span>}
              </button>
            </div>

            {!isRecords && (
              <button
                type="button"
                className={`filter-toggle${isFilterOpen ? ' is-open' : ''}`}
                aria-expanded={isFilterOpen}
                aria-controls="filter-selects"
                onClick={() => setIsFilterOpen(!isFilterOpen)}
              >
                필터
                {detailFilterCount > 0 && (
                  <span className="nav-count">
                    {detailFilterCount}
                    <span className="sr-only">개 적용됨</span>
                  </span>
                )}
              </button>
            )}

            {!isRecords && (
              <span
                className="display-toggle"
                role="radiogroup"
                aria-label="보기 방식"
              >
                {DISPLAY_OPTIONS.filter(
                  (option) => !(isPast && option.key === 'calendar')
                ).map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    role="radio"
                    aria-checked={currentDisplay === option.key}
                    className={currentDisplay === option.key ? 'is-active' : ''}
                    onClick={() => {
                      savePosition()
                      setDisplay(option.key)
                    }}
                  >
                    {option.label}
                  </button>
                ))}
              </span>
            )}
          </div>

          {isRecords && (
            <RecordList
              records={records}
              onEdit={openRecord}
              onAddManual={openManualRecord}
              onImport={importRecords}
            />
          )}

          {!isRecords && (
          <>

            <div className="filter-bar">
              {!isPast && (
              <div
                className="filter-chips"
                role="radiogroup"
                aria-label="빠른 필터"
              >
                {QUICK_FILTERS.map((option) => {
                  const isActive = filters.quick === option.key

                  return (
                    <button
                      key={option.key}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      className={isActive ? 'is-active' : ''}
                      // 선택된 칩을 다시 누르면 전체로 돌아간다
                      onClick={() =>
                        updateFilter('quick', isActive ? 'all' : option.key)
                      }
                    >
                      {option.label}
                      {option.key === 'free' && isPriceLoading && (
                        <span className="chip-note">
                          {priceProgress
                            ? `확인 중 ${priceProgress.page}/${priceProgress.totalPages}`
                            : '확인 중'}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
              )}

              <div
                id="filter-selects"
                className={`filter-selects${isFilterOpen ? ' is-open' : ''}`}
              >
                {!isPast && (
                <div className="date-field">
                  <label htmlFor="visit-date">관람일</label>
                  <input
                    id="visit-date"
                    type="date"
                    min={getTodayString()}
                    value={filters.visitDate}
                    onChange={(event) =>
                      updateFilter('visitDate', event.target.value)
                    }
                  />
                  {filters.visitDate && (
                    <button
                      type="button"
                      className="date-clear"
                      aria-label="관람일 선택 해제"
                      onClick={() => updateFilter('visitDate', '')}
                    >
                      ×
                    </button>
                  )}
                </div>
                )}

                <label className="sr-only" htmlFor="region">지역</label>
                <select
                  id="region"
                  value={filters.region}
                  onChange={(event) =>
                    updateFilter('region', event.target.value)
                  }
                >
                  <option value="all">전체 지역</option>
                  {regions.map((region) => (
                    <option key={region} value={region}>
                      {region}
                    </option>
                  ))}
                </select>

                {!isPast && (
                <>
                <label className="sr-only" htmlFor="sort">정렬</label>
                <select
                  id="sort"
                  value={filters.sort}
                  onChange={(event) =>
                    changeSort(event.target.value)
                  }
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.label}
                    </option>
                  ))}
                </select>
                </>
                )}
              </div>
            </div>

            {!listLoading && !listError && (
              <p className="result-summary" aria-live="polite">
                <strong>{filteredExhibitions.length}</strong>개의 전시
                {isPast && (
                  <span className="result-note">
                    최근 {PAST_DAYS}일 안에 끝난 전시를 최근 종료순으로 보여줘요
                  </span>
                )}
                {isFreeOnly && isPriceLoading && (
                  <span className="result-note">
                    관람료를 확인하는 중이라 결과가 늘어날 수 있어요
                  </span>
                )}
                {unknownPriceCount > 0 && (
                  <span className="result-note">
                    관람료를 확인하지 못한 전시 {unknownPriceCount}개는 빠져 있어요
                  </span>
                )}
                {showSearchExtras &&
                  pastSearch.status === 'done' &&
                  pastSearch.exhibitions.length > 0 && (
                    <a
                      className="result-jump"
                      href="#search-past"
                      onClick={savePosition}
                    >
                      지난 전시 {pastSearch.exhibitions.length}
                      {pastSearch.hasMore && '+'}개도 찾았어요 ↓
                    </a>
                  )}
                {view === 'all' && isMuseumFailed && (
                  <span className="result-note">
                    국립지방박물관 전시는 잠시 불러오지 못했어요
                  </span>
                )}
                {filters.sort === 'distance' && locationMessage && (
                  <span className="result-note">{locationMessage}</span>
                )}
                {isFiltered && (
                  <button type="button" onClick={resetFilters}>
                    필터 초기화
                  </button>
                )}
              </p>
            )}

            {!listLoading && !listError && isMap && (
              <Suspense
                fallback={
                  <p className="exhibition-empty">지도를 불러오는 중입니다.</p>
                }
              >
                <ExhibitionMap
                  exhibitions={filteredExhibitions}
                  favoriteIds={favoriteIds}
                  recordMap={recordMap}
                  location={location}
                />
              </Suspense>
            )}

            {!listLoading && !listError && isCalendar && (
              <>
                <ExhibitionCalendar
                  exhibitions={calendarExhibitions}
                  favoriteIds={favoriteIds}
                  selectedDate={filters.visitDate}
                  onSelectDate={(date) => updateFilter('visitDate', date)}
                />

                <p className="calendar-selection" aria-live="polite">
                  {filters.visitDate
                    ? `${formatMonthDay(filters.visitDate)}에 볼 수 있는 전시 ${filteredExhibitions.length}개`
                    : '날짜를 누르면 그날 볼 수 있는 전시가 아래에 나와요.'}
                </p>
              </>
            )}

            {showGrid && (
            <div className="exhibition-grid">
              {listLoading && (
                <p className="exhibition-empty">
                  {isPast ? '지난 전시를' : '전시 정보를'} 불러오는 중입니다.
                </p>
              )}

              {listError && (
                <div className="exhibition-empty" role="alert">
                  <p>{listError}</p>
                  <button
                    type="button"
                    className="retry-button"
                    onClick={isPast ? loadPastExhibitions : retryExhibitions}
                  >
                    다시 시도
                  </button>
                </div>
              )}

              {!listLoading &&
                !listError &&
                listExhibitions.length === 0 && (
                  <p className="exhibition-empty">{emptyMessage}</p>
                )}

              {!listLoading &&
                !listError &&
                visibleExhibitions.map((exhibition) => (
                  <ExhibitionCard
                    key={exhibition.id}
                    exhibition={exhibition}
                    isFavorite={favoriteIds.has(exhibition.id)}
                    onToggleFavorite={toggleFavorite}
                    record={recordMap.get(exhibition.id) || null}
                    onRecord={openRecord}
                    distance={
                      isDistanceSort
                        ? getExhibitionDistance(exhibition, location)
                        : null
                    }
                  />
                ))}
            </div>
            )}

            {!listLoading &&
              !listError &&
              showGrid &&
              visibleCount < listExhibitions.length && (
                <button
                  type="button"
                  className="load-more-button"
                  onClick={() =>
                    setVisibleCount((count) => count + PAGE_SIZE)
                  }
                >
                  더보기
                  <span>
                    {visibleCount} / {listExhibitions.length}
                  </span>
                </button>
              )}

            {showSearchExtras && (
              <SearchExtras
                keyword={filters.keyword}
                records={records}
                pastSearch={pastSearch}
                favoriteIds={favoriteIds}
                onToggleFavorite={toggleFavorite}
                recordMap={recordMap}
                onRecord={openRecord}
                onAddManual={openManualRecord}
              />
            )}

            {!listLoading && endedFavorites.length > 0 && (
              <section className="past-favorites" aria-labelledby="past-favorites-title">
                <h3 id="past-favorites-title">
                  지난 전시
                  <span>{endedFavorites.length}</span>
                </h3>
                <p>
                  찜해 두었던 전시 중 끝난 전시예요. 다녀왔다면 ‘기록’을 눌러
                  관람 기록으로 남겨 보세요.
                </p>

                <div className="exhibition-grid is-past">
                  {endedFavorites.map((exhibition) => (
                    <ExhibitionCard
                      key={exhibition.id}
                      exhibition={exhibition}
                      isFavorite
                      onToggleFavorite={toggleFavorite}
                      record={recordMap.get(exhibition.id) || null}
                      onRecord={openRecord}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
          )}
        </section>

        {recordTarget && (
          <RecordDialog
            key={recordTarget.id}
            exhibition={recordTarget}
            record={recordMap.get(recordTarget.id) || null}
            onSave={saveRecord}
            onRemove={removeRecord}
            onClose={closeRecord}
            onEdit={() => {
              isRecordEdited.current = true
            }}
          />
        )}
      </main>
    </div>
  )
}

export default App
