import { useEffect } from 'react'
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { getExhibitionStatus } from '../utils/getExhibitionStatus'
import { getPriceLabel } from '../utils/exhibitionFilters'

// 데이터가 없을 때 보여줄 기본 위치 (대한민국 전체)
const KOREA_CENTER = [36.3, 127.8]

function getPosition(exhibition) {
  // API의 gpsX는 경도, gpsY는 위도
  const lat = Number.parseFloat(exhibition.gpsY)
  const lng = Number.parseFloat(exhibition.gpsX)

  // 좌표가 비어 있거나 국내 범위를 벗어나면 지도에 올리지 않는다
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (lat < 32 || lat > 39 || lng < 124 || lng > 132) return null

  return [lat, lng]
}

// 같은 장소에서 여러 전시가 열리면 마커가 겹치므로 좌표별로 묶는다
function groupByVenue(exhibitions) {
  const venues = new Map()
  let missingCount = 0

  exhibitions.forEach((exhibition) => {
    const position = getPosition(exhibition)

    if (!position) {
      missingCount += 1
      return
    }

    const key = position.join(',')

    if (!venues.has(key)) {
      venues.set(key, {
        key,
        position,
        name: exhibition.institution,
        exhibitions: [],
      })
    }

    venues.get(key).exhibitions.push(exhibition)
  })

  return { venues: [...venues.values()], missingCount }
}

function createVenueIcon(count, hasFavorite) {
  return L.divIcon({
    className: '',
    html: `<span class="map-marker${hasFavorite ? ' is-favorite' : ''}">${count}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -14],
  })
}

// 필터 결과가 바뀌면 보이는 마커가 모두 들어오도록 화면을 맞춘다
function FitBounds({ positions }) {
  const map = useMap()
  const signature = positions.map((position) => position.join(',')).join('|')

  useEffect(() => {
    if (positions.length === 0) return

    if (positions.length === 1) {
      map.setView(positions[0], 14)
    } else {
      map.fitBounds(positions, { padding: [40, 40], maxZoom: 14 })
    }
    // 좌표 목록이 실제로 바뀔 때만 다시 맞춘다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, signature])

  return null
}

function ExhibitionMap({ exhibitions, favoriteIds, recordMap, location }) {
  const { venues, missingCount } = groupByVenue(exhibitions)
  // 좁은 화면에서도 팝업이 지도 밖으로 나가지 않게 폭을 맞춘다
  const popupWidth = Math.min(280, window.innerWidth - 120)

  const positions = venues.map((venue) => venue.position)
  if (location) positions.push([location.lat, location.lng])

  return (
    <div className="exhibition-map">
      <MapContainer
        center={KOREA_CENTER}
        zoom={7}
        scrollWheelZoom={false}
        className="exhibition-map-canvas"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <FitBounds positions={positions} />

        {location && (
          <CircleMarker
            center={[location.lat, location.lng]}
            radius={8}
            pathOptions={{
              color: '#ffffff',
              weight: 3,
              fillColor: '#315f9c',
              fillOpacity: 1,
            }}
          >
            <Popup>현재 위치</Popup>
          </CircleMarker>
        )}

        {venues.map((venue) => (
          <Marker
            key={venue.key}
            position={venue.position}
            icon={createVenueIcon(
              venue.exhibitions.length,
              venue.exhibitions.some((item) => favoriteIds.has(item.id))
            )}
            title={venue.name}
          >
            <Popup maxWidth={popupWidth} minWidth={popupWidth} autoPanPaddingTopLeft={[16, 64]}>
              <div className="map-popup">
                <p className="map-popup-venue">
                  {venue.name}
                  <span>{venue.exhibitions.length}개 전시</span>
                </p>

                <ul>
                  {venue.exhibitions.map((exhibition) => {
                    const status = getExhibitionStatus(
                      exhibition.startDate,
                      exhibition.endDate
                    )
                    const priceLabel = getPriceLabel(exhibition)
                    const isFreeExhibition = priceLabel === '무료'
                    const record = recordMap.get(exhibition.id)
                    const linkUrl =
                      `/api/culture-link?seq=${encodeURIComponent(exhibition.id)}` +
                      `&title=${encodeURIComponent(exhibition.title)}`

                    return (
                      <li key={exhibition.id}>
                        <a href={linkUrl} target="_blank" rel="noopener noreferrer">
                          {favoriteIds.has(exhibition.id) && (
                            <span className="map-popup-heart" aria-label="찜한 전시">♥</span>
                          )}
                          {exhibition.title}
                        </a>
                        <span className="map-popup-meta">
                          <span className={`status-badge status-badge-${status.key}`}>
                            {status.label}
                          </span>
                          {isFreeExhibition && (
                            <span className="status-badge status-badge-free">무료</span>
                          )}
                          {record && (
                            <span className="map-popup-visited">
                              다녀옴{record.rating > 0 && ` ★${record.rating}`}
                            </span>
                          )}
                          <span>
                            {exhibition.startDate} – {exhibition.endDate}
                            {priceLabel && !isFreeExhibition && ` · ${priceLabel}`}
                          </span>
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {missingCount > 0 && (
        <p className="exhibition-map-note">
          위치 정보가 없는 전시 {missingCount}개는 지도에 표시되지 않아요.
        </p>
      )}
    </div>
  )
}

export default ExhibitionMap
