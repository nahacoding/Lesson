# 파이썬 데이터 분석 수업 · 웹 슬라이드 설정 안내

학생은 GitHub Pages 주소로 로그인 없이 들어오고, 선생님은 [교사] 버튼에서 Google로 로그인해 블록 잠금을 켜고 끄거나 슬라이드 글자를 고칩니다. 잠금 상태와 편집 내용은 무료 Firebase 실시간 데이터베이스에 저장되어 학생 화면에 바로 반영됩니다.

처음 한 번만 아래 순서대로 설정하면 됩니다. 약 20~30분 걸립니다.

## 폴더 구성

| 파일 | 하는 일 |
|---|---|
| `index.html` | 차시 목록(홈). 학생에게 이 주소를 알려 줍니다. |
| `s1.html` ~ `s9.html` | 1~9차시 웹 슬라이드 |
| `assets/lesson.css` | 2~9차시 공용 디자인 |
| `ipynb·Colab/` | 차시별 실습 노트북 + 포트폴리오 노트북 |
| `data/` | 4~9차시 연습용 가상 데이터 CSV 4개 |
| `assets/config.js` | 수업 이름과 Firebase 연결 값 (4단계에서 채움) |
| `assets/classroom.js`, `assets/classroom.css` | 잠금 · 교사 메뉴 · 편집 기능 (모든 차시 공용) |
| `database.rules.json` | Firebase 보안 규칙 (2단계, 5단계에서 붙여 넣음) |

## 1. GitHub Pages에 올리기

1. github.com에 로그인 → 오른쪽 위 **+ → New repository**
2. 이름 예: `python-class`, **Public** 선택 → **Create repository**
3. **uploading an existing file** 링크 → 이 폴더 안의 파일과 `assets` 폴더를 통째로 끌어다 놓기 → **Commit changes**
4. 저장소 **Settings → Pages** → Source: **Deploy from a branch**, Branch: **main / (root)** → **Save**
5. 1~2분 뒤 `https://내아이디.github.io/python-class/` 가 열리면 성공입니다.

이 단계까지만 해도 페이지는 열립니다. 다만 아직은 **미리보기 모드**(잠금 없음)입니다.

## 2. Firebase 프로젝트와 데이터베이스 만들기

1. console.firebase.google.com → 선생님 Google 계정으로 로그인 → **프로젝트 만들기** (이름 예: `python-class`, Google 애널리틱스는 꺼도 됩니다)
2. 왼쪽 **빌드 → Realtime Database → 데이터베이스 만들기**
   - 위치: **싱가포르(asia-southeast1)** 권장
   - 보안 규칙: **잠금 모드로 시작**
3. **규칙** 탭 → 내용을 모두 지우고 `database.rules.json` 내용을 붙여 넣기 → **게시**
   (TEACHER_UID는 5단계에서 바꿉니다. 그 전까지는 아무도 쓸 수 없어 안전합니다.)

## 3. Google 로그인 켜기

1. **빌드 → Authentication → 시작하기 → 로그인 방법 → Google → 사용 설정** → 지원 이메일 선택 → 저장
2. **Authentication → 설정 → 승인된 도메인 → 도메인 추가** → `내아이디.github.io` 입력 → 추가

## 4. 연결 값 붙여 넣기

1. 왼쪽 위 톱니바퀴 **프로젝트 설정 → 일반 → 내 앱 → 웹(</>)** → 앱 이름 입력 → 앱 등록
2. 화면에 나오는 `firebaseConfig`의 값 중 `apiKey`, `authDomain`, `databaseURL`, `projectId`, `appId`를 복사
   - `databaseURL`이 안 보이면 2단계 데이터베이스를 만든 뒤 이 화면을 새로 고침합니다.
3. GitHub 저장소에서 `assets/config.js` → 연필(편집) 아이콘 → 따옴표 안에 값을 붙여 넣기 → **Commit changes**

```js
firebase: {
  apiKey: "AIza....",
  authDomain: "python-class-xxxx.firebaseapp.com",
  databaseURL: "https://python-class-xxxx-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "python-class-xxxx",
  appId: "1:1234:web:abcd"
}
```

이 값들은 웹페이지에 공개되어도 괜찮은 값입니다. 누가 쓸 수 있는지는 2단계의 보안 규칙이 지킵니다.

## 5. 선생님 계정을 교사로 등록하기

1. 1~2분 뒤 `s1.html`을 열고 아래 막대의 **[교사] → Google로 로그인**
2. "아직 교사로 등록되지 않았습니다"와 함께 **UID**(긴 영문·숫자)가 보입니다. 복사합니다.
3. Firebase **Realtime Database → 규칙**에서 `TEACHER_UID`를 복사한 UID로 바꾸고 **게시**
4. 페이지를 새로 고침 → [교사]를 누르면 잠금 스위치와 편집 메뉴가 나옵니다.

다른 선생님도 함께 쓰려면 규칙을 이렇게 바꿉니다.
`"auth != null && (auth.uid === 'UID1' || auth.uid === 'UID2')"`

## 수업할 때

| 할 일 | 방법 |
|---|---|
| 수업 시작 전 | [교사] → **모두 잠그기** → 도입 스위치만 켜기 |
| 블록 진행 | 그 블록 스위치를 켜면 학생 화면의 잠금이 바로 풀립니다. |
| 지금까지 한 번에 열기 | 지금 보고 있는 블록에서 **지금 블록까지 열기** |
| 다음 반 수업 | 다시 **모두 잠그기** |
| 글자 고치기 | **편집 모드** 켜기 → 점선 상자 안 글자 고치기 → **저장** (학생 화면에 바로 반영) |
| 편집을 파일에 영구 반영 | **편집본 HTML 내려받기** → GitHub의 같은 파일(예: `s1.html`)에 덮어쓰기 → 반영된 뒤 **모든 편집 지우기** |

- 학생은 블록이 잠겨 있으면 잠금 화면을 보고, 선생님이 열면 화면이 저절로 바뀝니다. 새로 고침하지 않아도 됩니다.
- 학생 정보는 저장하지 않습니다. 저장되는 것은 블록 잠금 상태와 선생님이 고친 글자뿐입니다.
- Firebase 무료 플랜은 동시 접속 100명까지입니다. 한 반 수업에는 충분합니다.
- 학교 인터넷에서 `gstatic.com`이나 `firebasedatabase.app`가 막혀 있으면 잠금 서버에 연결하지 못합니다. 이때는 수업이 멈추지 않도록 모든 블록이 열린 채로 보이고, 화면에 '잠금 서버 연결 안 됨'이 표시됩니다. 첫 수업 전에 학교 PC로 한 번 확인해 주세요.
- 잠금은 진도를 맞추는 장치입니다. 개발자 도구로 페이지 소스를 보면 내용이 보이므로, 시험 문제처럼 숨겨야 하는 내용은 넣지 않습니다.

## 차시 열기 · 잠그기 (홈 화면)

`index.html` 오른쪽 위 **[교사]** → Google 로그인 → 차시마다 스위치를 켜면 학생 목록에서 그 차시가 열립니다.

- 처음에는 **모든 차시가 잠김**입니다. 수업 전에 그날 차시를 켜 주세요.
- 차시를 잠그면 학생이 주소를 직접 입력해 들어와도 표지만 보이고 나머지 장은 잠깁니다.
- 차시를 연 뒤에도 그 안의 **블록 잠금은 따로**입니다. 수업 페이지의 [교사] 메뉴 맨 위에서도 이 차시를 열고 닫을 수 있습니다.
- 교사로 로그인하면 잠긴 차시도 점선 카드로 보여 미리 들어가 볼 수 있습니다.

## 실습 노트북 Colab 버튼

2~9차시 표지의 **Colab에서 열기** 버튼은 GitHub Pages 주소를 보고 저장소의 `ipynb·Colab/` 폴더 노트북 주소를 스스로 만듭니다. (기본 브랜치 `main` 기준)
폴더 이름이나 브랜치가 다르면 `assets/config.js`에 한 줄을 넣습니다.

```js
window.CLASS_CONFIG = {
  courseId: "python-2026",
  colabBase: "https://colab.research.google.com/github/아이디/저장소/blob/main/폴더/ipynb%C2%B7Colab/",
  firebase: { ... }
};
```

## 실습 데이터 (data 폴더)

| 파일 | 내용 | 쓰는 차시 |
|---|---|---|
| `D1_incheon_pm_monthly_practice.csv` | 인천 5개 구 월별 PM10 · PM2.5 (2023-01~2024-12, 빈칸 포함) | 4, 5, 6, 7, 9 |
| `D2_incheon_population_practice.csv` | 인천 10개 군구 연도별 인구 (쉼표 문자열) | 5, 9 |
| `D3_youth_survey_practice.csv` | 청소년 생활 설문 300명 (학년, 성별, 수면, 스마트폰, 아침, 스트레스) | 4, 6, 7, 8 |
| `D4_incheon_weather_daily_practice.csv` | 인천 2024년 일별 기온 · 습도 · 강수량 | 5, 6, 7, 8 |

모두 **연습용 가상 데이터**입니다. 노트북은 `https://raw.githubusercontent.com/nahacoding/Lesson/main/python-DataAnalysis_261223/data/` 에서 바로 불러오므로 학생이 파일을 올릴 필요가 없습니다.
실제 공공데이터(에어코리아, KOSIS, 기상자료개방포털)로 바꾸려면 **같은 파일 이름 · 같은 열 이름**으로 저장해 덮어쓰면 노트북을 고치지 않아도 됩니다. 열 이름이 다르면 노트북의 해당 열 이름도 함께 바꿉니다.

## 다음 차시를 추가할 때

`s2.html` 같은 새 파일을 만들고 맨 아래 `Classroom.start({ session: "s2", ... })`만 바꿉니다. 잠금 상태는 차시마다 따로 저장됩니다. `index.html`의 목록에 `u:'s2.html'`을 넣으면 '열림'으로 바뀝니다.
