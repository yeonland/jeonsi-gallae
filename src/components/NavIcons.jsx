// 헤더 메뉴 아이콘 (선 굵기·크기를 맞춘 24px 아이콘)
function Icon({ children }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

export function SearchIcon() {
  return (
    <Icon>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </Icon>
  )
}

export function HeartIcon() {
  return (
    <Icon>
      <path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z" />
    </Icon>
  )
}

// 관람 기록: 다녀온 전시의 입장권
export function TicketIcon() {
  return (
    <Icon>
      <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
      <path d="M14 5v2M14 11v2M14 17v2" />
    </Icon>
  )
}

// 로고 마크: 파비콘(public/favicon.svg)과 같은 그림. 한 길이 두 갈래로 나뉘는 모양
export function LogoMark() {
  return (
    <svg
      className="logo-mark"
      width="28"
      height="28"
      viewBox="0 0 64 64"
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="14" fill="#C9452D" />
      <path
        d="M14 32H30M30 32L46 16M30 32L46 48M40 16H46V22M40 48H46V42"
        fill="none"
        stroke="#F7F4EE"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
