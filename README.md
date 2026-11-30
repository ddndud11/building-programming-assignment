# 건축프로그래밍 과제 — BUILDING TECH (건축설비 스마트 계산기)

건축기계설비공학 분야의 주요 공학 계산(덕트 풍량, 덕트 단면적, 실내 환기량, 펌프 양정)을 별도의 백엔드나 데이터베이스 없이 웹 브라우저에서 즉시 수행할 수 있는 반응형 프론트엔드 웹 애플리케이션입니다.

- **배포 사이트 바로가기**: https://ddndud11.github.io/building-programming-assignment/
- **계산 검증 테스트 페이지**: https://ddndud11.github.io/building-programming-assignment/tests/verify.html

## 프로젝트 폴더 구조

```text
building-tech-calculator/
├── index.html          # 메인 대시보드 및 4대 계산기·이력 화면 HTML5 구조
├── css/
│   └── style.css       # 네이비 블루 & 화이트 반응형 스타일시트 (인쇄 CSS 포함)
├── js/
│   ├── calculators.js  # 4대 공학 계산 공식, 단위 환산, 입력값 검증 순수 함수 엔진
│   ├── storage.js      # LocalStorage 기반 계산 이력 저장/삭제/자동저장 관리 모듈
│   ├── chart-helper.js # Chart.js 연동 및 오프라인 SVG/프로그레스 바 시각화 헬퍼
│   └── app.js          # 화면 전환, 폼 검증 UI, 결과 출력, 복사/인쇄 컨트롤러
├── tests/
│   ├── verify.html     # 브라우저 기반 계산 검증 테스트 페이지
│   └── verify.js       # 4대 검증 사례 및 오류 차단(음수/공백/비숫자/0 나누기) 테스트
└── README.md           # 프로젝트 안내 및 실행 가이드
```

## 핵심 구현 기능

1. **덕트 풍량 계산기**: 풍속(m/s) 및 사각 덕트 가로·세로(mm) 입력 → `m` 단위 환산 후 단면적(m²) 및 풍량(m³/h) 산출
2. **원형 및 사각 덕트 단면적 계산기**: 원형(`A = πD²/4`) 또는 사각형(`A = W×H`) 선택 계산 및 단면 SVG 미리보기
3. **환기량 계산기**: 실내 크기(가로×세로×높이, m)와 시간당 환기 횟수(회/h) 기반 실내 체적(m³) 및 필요 환기량(m³/h) 산출
4. **펌프 양정 계산기**: 정수두 + 마찰 손실 수두 + 국부 손실 수두 + 압력수두 합산 및 항목별 비율 프로그레스 바/차트 시각화
5. **공통 및 편의 기능**: 입력값 초기화, 단계별 계산 과정 및 공식 표시, 상태 배지/프로그레스 바, LocalStorage 이력 저장·복원·개별/전체 삭제, 결과 클립보드 복사, 인쇄 최적화, 반응형 레이아웃

## 실행 방법 (Windows / 터미널)

별도의 패키지 설치(`npm install` 등) 없이 아래 방법 중 하나로 즉시 실행할 수 있습니다.

### 방법 1: 기본 브라우저로 바로 실행 (권장, 서버 불필요)
```powershell
cd building-tech-calculator
Start-Process .\index.html
```

### 방법 2: PowerShell 로컬 웹 서버로 실행 (Windows 기본 내장)
```powershell
cd building-tech-calculator
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:8080/")
$listener.Start()
Start-Process "http://localhost:8080/index.html"
while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $p = $ctx.Request.Url.AbsolutePath.TrimStart('/')
  if ([string]::IsNullOrEmpty($p)) { $p = "index.html" }
  $file = Join-Path (Get-Location) $p
  if (Test-Path $file -PathType Leaf) {
    $ext = [System.IO.Path]::GetExtension($file)
    $ctx.Response.ContentType = switch ($ext) { ".html"{"text/html; charset=utf-8"} ".css"{"text/css; charset=utf-8"} ".js"{"application/javascript; charset=utf-8"} default{"application/octet-stream"} }
    $bytes = [System.IO.File]::ReadAllBytes($file)
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
  } else { $ctx.Response.StatusCode = 404 }
  $ctx.Response.Close()
}
```

### 계산 검증 테스트 확인
브라우저에서 `tests/verify.html` 파일을 열거나, 메인 화면 하단 푸터의 **[계산 검증 테스트 실행 →]** 링크를 클릭하면 9개 자동 검증 항목을 확인할 수 있습니다.
