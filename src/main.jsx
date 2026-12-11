import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// 본문 글꼴: 화면에 쓰인 글자 범위의 조각 파일만 내려받는 Pretendard 가변 글꼴
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
