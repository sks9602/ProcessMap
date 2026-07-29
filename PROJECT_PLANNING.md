# Process Map Studio 기획·기능 정의서

> 문서 기준일: 2026-07-22
> 기준 소스: `frontend/`, `backend/`, `backend/src/main/resources/db/migration/`의 현재 작업본
> 문서 목적: 지금까지 개발된 기능을 기준으로 제품 목표, 사용자 흐름, 기능 요구사항, 권한, 데이터 및 향후 개발 범위를 하나의 기준 문서로 정리한다.

## 1. 제품 개요

### 1.1 제품명

**Process Map Studio**

### 1.2 제품 목적

Process Map Studio는 여러 사용자가 프로젝트 단위로 업무 프로세스를 설계하고 공유하는 웹 기반 SVG 편집기다. 사용자는 역할(Role)과 단계(Phase)를 기준으로 프로세스 페이지를 구성하고, 업무 객체와 연결선을 배치해 업무 흐름을 시각화할 수 있다.

제품은 다음 문제를 해결하는 것을 목표로 한다.

- 분산된 문서나 이미지로 관리하던 업무 절차를 구조화된 Process Map으로 통합한다.
- 프로젝트 참여자가 동일한 프로세스 정의를 조회하고 변경 이력을 인지할 수 있게 한다.
- 페이지 단위 잠금으로 동시 편집 충돌을 방지한다.
- 이미지, SVG, JSON 형태로 결과물을 내보내 재사용할 수 있게 한다.
- 역할 기반 권한과 참여 승인 절차를 통해 프로젝트 접근을 통제한다.

### 1.3 핵심 사용자 가치

1. **빠른 설계**: 드래그, 리사이즈, 정렬, 연결선 도구로 프로세스를 직관적으로 작성한다.
2. **안전한 협업**: Process Map 페이지 단위 Lock과 낙관적 버전 검증으로 충돌을 방지한다.
3. **변경 인지**: 다른 참여자의 저장을 프로젝트 단위로 알리고 필요한 페이지만 다시 불러온다.
4. **권한 통제**: OWNER, EDITOR, VIEWER 권한에 따라 관리·편집·조회 기능을 분리한다.
5. **결과 활용**: PNG, SVG, JSON 다운로드를 지원한다.

## 2. 범위와 상태 정의

### 2.1 현재 제품 범위

- 이메일 회원가입 및 로그인
- Google OAuth 로그인
- 프로젝트 생성, 수정, 목록 조회, 마지막 조회 프로젝트 복원
- 고정 Project Share Code를 이용한 참여 신청
- 참여자 직접 추가, 신청 승인·반려, 권한 변경, 참여자 제거
- 프로젝트별 다중 Process Map 페이지 관리
- SVG 기반 Process Map 편집
- Process Map 페이지 단위 Lock/Unlock 및 저장
- WebSocket 기반 프로젝트 이벤트 전달
- 변경 페이지 알림 및 선택적 새로고침
- PNG, SVG, JSON 내보내기 및 JSON 가져오기

### 2.2 상태 표기

| 상태 | 의미 |
|---|---|
| 구현 | 프런트엔드와 백엔드 또는 로컬 편집 기능이 연결되어 동작함 |
| 부분 구현 | 핵심 기능은 있으나 운영 정책·UI 또는 예외 처리가 추가로 필요함 |
| Mock | 화면 체험용이며 실제 외부 서비스 또는 서버 데이터와 연동되지 않음 |
| 추후 | 현재 소스 범위에 구현되지 않은 계획 항목 |

## 3. 대상 사용자와 권한

### 3.1 사용자 유형

| 사용자 | 설명 |
|---|---|
| 비회원 | 로그인 화면만 접근 가능하며 편집 화면은 사용할 수 없음 |
| OWNER | 프로젝트 생성자. 프로젝트 및 참여자 관리, 편집, 강제 Unlock 가능 |
| EDITOR | 승인된 편집 참여자. Process Map Lock 획득 후 편집·저장 가능 |
| VIEWER | 승인된 조회 참여자. 프로젝트 및 Process Map 조회만 가능 |
| Demo 사용자 | Naver/Kakao Mock OAuth로 생성되는 로컬 체험 사용자 |

### 3.2 권한 매트릭스

| 기능 | OWNER | EDITOR | VIEWER |
|---|:---:|:---:|:---:|
| 프로젝트 목록/상세 조회 | O | O | O |
| 프로젝트 생성 | O | O | O |
| 프로젝트 정보 수정·삭제 | O | X | X |
| 참여자 및 참여 신청 조회 | O | 제한 | 제한 |
| 참여자 직접 추가 | O | X | X |
| 참여 신청 승인·반려 | O | X | X |
| 참여자 권한 변경·제거 | O | X | X |
| Process Map 조회 | O | O | O |
| Process Map 생성·삭제·순서 변경 | O | O | X |
| Lock & Edit 획득 | O | O | X |
| 객체·Role·Phase 편집 | Lock 보유 시 | Lock 보유 시 | X |
| 서버 저장 | Lock 보유 시 | Lock 보유 시 | X |
| 타 사용자 Lock 강제 해제 | O, 사유 필수 | X | X |
| PNG/SVG 다운로드 | O | O | O |

> 현재 권한 코드는 `OWNER`, `EDITOR`, `VIEWER` 세 종류다. `ADMIN` 권한은 현재 모델과 API에 포함되어 있지 않다.

## 4. 주요 용어

| 용어 | 정의 |
|---|---|
| Project | 여러 Process Map과 참여자, 공유 코드를 포함하는 최상위 협업 단위 |
| Process Map | 프로젝트 안의 한 페이지. 독립적인 잠금·버전·객체 집합을 가짐 |
| Role | 화면의 세로 업무 주체 영역. 계층 구조를 가질 수 있음 |
| Phase | 화면의 가로 업무 단계 영역. 계층 구조를 가질 수 있음 |
| Object/Node | Unit Process, Group, Decision, Start, End, Help 등 캔버스 객체 |
| Connector/Link | 두 객체를 연결하는 직선 또는 꺾은선 |
| Project Share Code | 다른 프로젝트에 참여 신청할 때 사용하는 프로젝트별 고정 코드 |
| Lock | 특정 Process Map 페이지에 대한 배타적 편집 임대 |
| Stale Page | 다른 세션에서 저장되어 현재 화면보다 새 버전이 존재하는 페이지 |

## 5. 시스템 구성

```mermaid
flowchart LR
    U["Browser User"] --> FE["React + TypeScript SPA"]
    FE -->|"REST / JWT"| BE["Spring Boot API"]
    FE -->|"STOMP over WebSocket"| WS["Project Realtime Room"]
    WS --> BE
    BE --> MY["MyBatis Mapper"]
    MY --> DB["MariaDB / PRCM_* Tables"]
    BE --> OA["Google OAuth 2.0"]
    BE --> OB["Outbox / Project Event"]
    OB --> WS
```

### 5.1 프런트엔드

- React 19, TypeScript, Vite
- SVG 기반 캔버스
- Axios 기반 REST 통신
- STOMP 프레임을 사용하는 WebSocket 클라이언트
- Vitest, Testing Library 기반 테스트

### 5.2 백엔드

- Java 21
- Spring Boot 3.5
- Spring Security, OAuth2 Client
- MyBatis
- JWT Access Token + HttpOnly Refresh Cookie
- Spring WebSocket
- Flyway 마이그레이션
- p6spy SQL 로깅

### 5.3 데이터베이스

- MariaDB
- 모든 업무 테이블은 `PRCM_` Prefix 사용
- 프로젝트, 회원, 인증 세션, Process Map Aggregate, 잠금, 이벤트를 정규화해 저장

## 6. 화면 정보 구조

### 6.1 로그인 게이트

- 최초 접근 시 로그인 창만 활성화한다.
- 배경은 Process Map 이미지가 보이는 불투명 오버레이 형태로 처리한다.
- 이메일 로그인과 Sign Up 전환을 제공한다.
- OAuth 버튼은 Google, Naver, Kakao를 표시한다.
- 로그인 성공 후 편집 화면을 열고 우측 상단에 사용자명, 이메일, 프로필 수정, Logout을 표시한다.

### 6.2 상단 도구 모음

| 영역 | 주요 기능 |
|---|---|
| PROJECT | New Project, Edit Project Info, Load Project, Manage Participants |
| PROCESS | New Map, Manage Actors/Roles, Manage Phases |
| OBJECT | Unit Process, Group Process, Division, Decision, Text, Start, End, Help |
| LINE | Straight Line, Elbow Connector |
| STYLE | 선 종류, 굵기, 화살표, 채움/테두리/텍스트 색상 |
| ALIGN | 좌·중앙·우, 상·중앙·하 정렬 |
| LIST | 프로젝트 Process Object 목록 전환 |
| DATA | JSON Import/Export, Download Image, Download SVG |
| SAVE | Save to Server, `Ctrl+S` |
| VIEW | 확대/축소, 배율, 용지 설정 |

### 6.3 협업 상태 바

- 현재 프로젝트 권한을 표시한다.
- 현재 페이지의 Lock & Edit 또는 Unlock 버튼을 표시한다.
- WebSocket 연결 상태와 Lock 보유 상태를 표시한다.
- 다른 사용자가 잠근 경우 잠금 보유자 정보를 표시한다.

### 6.4 좌측 Process Overview

- 프로젝트 내 Process Map을 Page 번호 순서로 표시한다.
- 각 카드에 미니맵, 페이지명, 설명, Process ID 숨김 옵션을 표시한다.
- 드래그 또는 키보드로 페이지 순서를 변경한다.
- 잠긴 페이지명 앞에 Lock 아이콘을 표시한다.
- 외부 변경이 발생한 페이지에는 새로고침 버튼을 표시한다.
- 상단 추가 버튼으로 New Map과 동일한 생성 흐름을 실행한다.

### 6.5 중앙 Canvas

- 상단·좌측 눈금자와 용지 영역을 표시한다.
- Role과 Phase를 기준으로 객체와 연결선을 SVG로 렌더링한다.
- 페이지명 왼쪽에 외부 변경 새로고침 버튼을 표시한다.
- 확대 200%, 축소 50% 범위에서 5% 단위로 변경한다.
- 기본 용지는 가로 방향 A4이며 A3, A4, B3, B4를 지원한다.

### 6.6 우측 패널

- 선택 대상의 Process Info/Object 상세 속성을 표시한다.
- 객체명, 설명, URL, 색상, 모양, 위치, 크기, 생성·수정일을 편집 또는 조회한다.
- Help Description은 제한된 Rich Text Editor로 입력한다.
- Object Library에서 프로젝트 전체 프로세스 객체를 검색·필터링하고 페이지로 이동한다.
- 읽기 전용 상태에서도 검색과 스크롤은 허용하며 입력·삭제·Drag만 제한한다.

## 7. 상세 기능 요구사항

### 7.1 회원가입과 로그인

#### 회원가입

- 입력값: ID(이메일), 이름, 패스워드, 패스워드 확인
- 이메일은 최대 320자의 유효한 ASCII 이메일 형식이어야 한다.
- 이름은 1~100자다.
- 패스워드는 8~100자이며 영문, 숫자, 특수문자를 각각 하나 이상 포함해야 한다.
- 프런트엔드와 백엔드에서 동일한 정책을 검증한다.
- 가입 성공 시 Access Token과 Refresh Cookie를 발급한다.
- 최초 가입자에게 개인용 프로젝트와 기본 Process Map 1개를 생성한다.
- 생성된 개인 프로젝트를 마지막 조회 프로젝트로 설정한다.

#### 이메일 로그인

- 이메일과 패스워드가 유효하면 로그인한다.
- Access Token은 브라우저 메모리에 보관한다.
- Refresh Token은 `PRCM_REFRESH` HttpOnly Cookie로 관리한다.
- Access Token 만료 시 한 번의 Refresh 요청으로 동시 재요청을 묶고 원 요청을 재시도한다.
- Logout 시 서버 세션과 Refresh Token을 폐기한다.

#### OAuth

| 제공자 | 현재 상태 | 동작 |
|---|---|---|
| Google | 구현 | Google 인증 완료 후 로컬 계정 연결, Refresh Cookie 발급, SPA 복귀 |
| Naver | Mock | Demo 사용자 프로필로 로컬 체험 |
| Kakao | Mock | Demo 사용자 프로필로 로컬 체험 |

### 7.2 프로젝트 관리

- 프로젝트 속성: 프로젝트명, 고객사, 시작일, 종료일, Project Share Code, 버전
- 프로젝트 생성자는 OWNER가 된다.
- Project Share Code는 프로젝트 생성 시 발급하고 수정 시에도 동일한 값을 유지한다.
- 프로젝트 수정은 `If-Match` 버전을 이용해 동시 수정 충돌을 검증한다.
- 프로젝트 삭제는 OWNER만 가능하며 논리 삭제한다.
- 프로젝트 목록은 현재 사용자가 승인된 참여자인 프로젝트만 반환한다.
- 목록에 프로젝트명, 기간, 내 권한, 참여자 수, 최초 OWNER 이름·이메일을 표시한다.
- 로그인 시 서버에 저장된 마지막 조회 프로젝트를 복원한다.
- 마지막 프로젝트 접근 권한이 사라졌다면 접근 가능한 첫 프로젝트를 대체 대상으로 사용한다.
- 편집 중 프로젝트 변경 시 미저장 경고를 먼저 표시한다.
- 현재 프로젝트를 다시 선택하면 재조회 없이 선택 창만 닫는다.

### 7.3 참여 신청과 참여자 관리

#### Project Share Code 참여 신청

1. 사용자가 `Join Project`에서 다른 프로젝트의 고정 Share Code를 입력한다.
2. 서버는 Share Code에 해당하는 프로젝트를 찾는다.
3. 기존 승인 참여자면 중복 신청을 거부한다.
4. 기존 신청이 PENDING이면 기존 신청을 반환한다.
5. 신규 또는 재신청은 VIEWER 권한의 PENDING 상태로 저장한다.
6. OWNER가 승인하면 프로젝트 목록에 나타나고, 반려하면 접근 권한을 부여하지 않는다.

#### OWNER 참여자 관리

- 등록된 이메일을 검색해 EDITOR 또는 VIEWER로 직접 추가한다.
- PENDING 신청자를 승인 또는 반려한다.
- 기존 참여자의 EDITOR/VIEWER 권한을 변경한다.
- OWNER를 직접 추가하거나 일반 권한으로 변경할 수 없다.
- OWNER 탈퇴와 OWNER 권한 양도는 현재 제공하지 않는다.
- 타 사용자 Lock 강제 해제 시 사유를 필수 입력하고 감사 이력을 남긴다.

### 7.4 Process Map 페이지 관리

- 프로젝트는 최소 1개의 Process Map을 유지한다.
- New Map 생성 시 기본 Role/Phase와 편집 가능한 빈 캔버스를 제공한다.
- 페이지명, 설명, 용지 크기, Process ID 표시 여부, Phase 구분선 표시 여부를 관리한다.
- 페이지는 드래그와 `Alt + 방향키`로 순서를 바꿀 수 있다.
- 서버는 전체 페이지 키의 정확한 순열인지 검증한 후 순서를 저장한다.
- 활성 Lock이 있는 페이지는 삭제할 수 없다.
- 마지막 1개 페이지는 삭제할 수 없다.
- Process Map과 Object의 생성일·최종수정일을 상세 및 List에서 조회한다.

### 7.5 Role과 Phase

- Role은 세로 영역, Phase는 가로 영역으로 관리한다.
- 신규 Role/Phase 또는 사용자가 크기를 조절하지 않은 항목은 용지 최대 크기를 개수로 균등 분할한다.
- 사용자가 조절한 크기는 명시적 크기로 유지한다.
- 경계 리사이즈 시 다음 영역과 반비례로 크기를 조절하고 용지 범위를 넘지 않게 제한한다.
- Role/Phase는 순서를 변경할 수 있고 계층형 부모 ID를 가질 수 있다.
- 편집 Lock이 없거나 VIEWER인 경우 Role/Phase 관리 기능을 비활성화한다.

### 7.6 Process Object

지원 객체는 다음과 같다.

| 객체 | 주요 속성/동작 |
|---|---|
| Unit Process (ID) | Process ID와 Name 영역, ID 표시/숨김, 프로젝트 Object Library 기준 객체 |
| Unit Process (No ID) | Process ID 없는 단위 프로세스 |
| Group Process | 하위 프로세스 그룹 표현 |
| Division | 구획/분할 표현 |
| Decision | 분기 판단 객체 |
| Text Input | 텍스트 입력 표현 |
| Text Output | 텍스트 출력 표현 |
| Start | 시작 객체, 상·하·좌·우 중앙에만 연결 |
| End | 종료 객체, 상·하·좌·우 중앙에만 연결 |
| Help | 도움말 아이콘 또는 Rich Text 설명 박스 |

공통 기능은 다음과 같다.

- 생성, 선택, 다중 선택, 이동, 크기 변경, 삭제
- 채움색, 투명도, 테두리색, 테두리 스타일/굵기, 텍스트색 설정
- 객체명, 설명, URL, 위치와 크기 편집
- URL은 절대 `http://` 또는 `https://`만 링크로 허용
- Help Rich Text는 Bold, Italic, Underline, 목록 등 허용된 형식만 보존하고 실행 가능한 HTML/SVG는 제거
- Help Text 표시 해제 시 아이콘 기본 크기로 복원하고, 다시 표시하면 이전 확장 크기 또는 최초 기본 확장 크기로 복원

### 7.7 연결선

- 직선과 직각 꺾은선을 지원한다.
- 실선, 파선, 점선과 1~5px 굵기를 지원한다.
- 시작·종료 Marker는 화살표, 채운 삼각형, 빈 삼각형, 원형, 없음 중 선택한다.
- 조건 Label과 설명을 관리한다.
- Start/End Object는 사각 경계의 상·하·좌·우 중앙에만 연결한다.
- Unit Process (ID)는 좌우 변의 Process ID 영역 중앙을 연결 후보로 제공한다.
- 연결선 Hover 시 시작·종료 Object를 선택된 형태로 강조한다.
- 연결점 Drag 시 유효한 Anchor 위치에 안내 아이콘을 표시한다.
- 직선 또는 꺾은선이 다른 연결선과 교차·중복하면 겹치는 구간에 곡선 Bridge를 표시한다.
- 객체 경계, 연결 방향, 꺾은점과 Bridge의 안정성을 좌표 계산 유틸리티에서 관리한다.

### 7.8 Object Library와 List

- 현재 페이지가 아니라 프로젝트 전체 Process Object를 조회한다.
- Process ID가 있으면 Process ID로 논리 객체를 식별한다.
- Process ID가 없으면 객체 Type과 정규화된 Name으로 식별한다.
- 동일 논리 Process Object를 한 Process Map 안에 중복 추가하지 않는다.
- 이름/ID, Object Type, Process Overview 페이지로 검색·필터링한다.
- 객체별 Created/Updated를 한 줄로 표시한다.
- 사용 중인 Process Map 목록을 ComboBox로 표시하고 `Go To`로 해당 페이지로 이동한다.
- Drag 아이콘은 Lock을 보유한 편집 상태에서만 활성화한다.
- 활성 페이지에 이미 같은 객체가 있으면 Drag를 비활성화한다.

### 7.9 저장과 미저장 보호

- 서버 프로젝트는 현재 활성 Process Map 한 페이지만 저장한다.
- 저장 조건은 OWNER/EDITOR 권한, 활성 페이지 Lock 보유, WebSocket 연결 상태다.
- 저장 요청은 `If-Match` 버전과 `X-Lock-Token`을 함께 전송한다.
- 서버는 권한, Lock 소유자·세션·브라우저 인스턴스·토큰, 버전, 그래프 유효성을 검증한다.
- 저장 성공 시 화면 우측 하단 Toast를 표시한다.
- `Ctrl+S`는 영문 대소문자와 무관하게 저장을 실행한다.
- 변경 후 브라우저를 닫거나 새로고침하면 브라우저 기본 미저장 경고를 표시한다.
- 변경 후 다른 프로젝트를 선택하면 앱 내부 확인 창을 표시한다.

### 7.10 실시간 협업과 Lock

- WebSocket 구독 단위는 Project다.
- 서버는 구독 시작과 이벤트 전달 직전에 프로젝트 참여 권한을 다시 확인한다.
- Lock은 Project 전체나 사용자 전체가 아니라 **Process Map 페이지 단위**다.
- VIEWER는 Lock을 획득할 수 없다.
- Lock 임대 시간은 90초이며 클라이언트는 30초 주기로 갱신한다.
- Lock 소유 검증 요소는 사용자, 인증 세션, 브라우저 Client Instance ID, Lock Token이다.
- 브라우저 Refresh 후 서버 상태와 저장된 Lock Proof를 대조해 본인 Lock을 복원한다.
- 페이지 이동 후에도 각 페이지의 Lock 상태를 독립적으로 유지한다.
- 다른 사용자가 잠근 페이지는 편집 도구와 입력·삭제 기능을 비활성화한다.
- 조회 패널의 스크롤, Object Library 검색, 페이지 이동은 Lock 여부와 관계없이 허용한다.
- Lock 획득, 갱신, 해제, 강제 해제는 감사 이력으로 저장한다.

### 7.11 외부 변경 알림과 새로고침

1. 사용자가 Process Map을 저장하면 프로젝트 이벤트를 기록하고 프로젝트 참여자에게 Broadcast한다.
2. 다른 세션에서 해당 프로젝트 룸에 연결된 모든 참여자는 변경된 페이지명을 포함한 Toast를 받는다.
3. Toast의 `다시 불러오기`를 선택하면 변경된 페이지만 서버에서 다시 조회한다.
4. 다시 불러오지 않은 변경 페이지는 Stale 상태로 유지한다.
5. 좌측 카드의 Drag 아이콘 왼쪽과 중앙 페이지명 왼쪽에 새로고침 버튼을 표시한다.
6. 어느 새로고침 버튼을 눌러도 해당 페이지만 교체하고 그 페이지의 모든 새로고침 표시는 제거한다.
7. 동일 이벤트 ID는 중복 처리하지 않는다.

### 7.12 가져오기와 내보내기

| 기능 | 요구사항 |
|---|---|
| Import JSON | 편집 가능한 상태에서 Process Map JSON을 가져옴 |
| Export JSON | 프로젝트/Process Map 데이터를 JSON으로 다운로드 |
| Download Image | 활성 페이지를 용지 크기의 PNG로 렌더링해 다운로드 |
| Download SVG | 활성 페이지를 해상도 독립 SVG로 다운로드 |

- PNG/SVG 출력에는 선택 Resizer, 편집 핸들 등 편집 전용 UI가 포함되지 않는다.
- 다운로드 파일명은 활성 Process Map 이름을 기준으로 생성한다.

## 8. 핵심 사용자 흐름

### 8.1 신규 사용자 시작

```mermaid
sequenceDiagram
    actor U as User
    participant F as Frontend
    participant B as Backend
    participant D as MariaDB
    U->>F: Sign Up 정보 입력
    F->>B: POST /api/auth/signup
    B->>D: 사용자·세션·개인 프로젝트·기본 Map 생성
    B-->>F: 사용자 + Access Token, Refresh Cookie
    F->>B: 마지막 조회 프로젝트 요청
    B-->>F: 개인 프로젝트
    F-->>U: Process Map 편집 화면 표시
```

### 8.2 프로젝트 참여 신청

```mermaid
sequenceDiagram
    actor A as Applicant
    actor O as Owner
    participant B as Backend
    A->>B: Project Share Code 제출
    B-->>A: PENDING 참여 신청
    B-->>O: 프로젝트 이벤트 알림
    O->>B: 신청 승인 또는 반려
    alt 승인
        B-->>A: VIEWER 참여 권한 활성화
    else 반려
        B-->>A: 프로젝트 접근 미부여
    end
```

### 8.3 편집과 저장

```mermaid
sequenceDiagram
    actor E as Editor
    participant F as Frontend
    participant B as Backend
    participant W as Project WebSocket Room
    E->>F: Lock & Edit
    F->>B: 페이지 Lock 획득
    B-->>F: Lock Token + 만료 시간
    E->>F: 객체 편집
    E->>F: Ctrl+S
    F->>B: If-Match + X-Lock-Token + 페이지 Aggregate
    B->>B: 권한·Lock·Version·Graph 검증
    B-->>F: 새 Version
    B->>W: 저장 페이지 변경 이벤트
    W-->>F: 프로젝트 참여 세션 알림
```

## 9. 데이터 모델 개요

모든 테이블명은 기존 시스템과의 충돌 방지를 위해 `PRCM_` Prefix를 사용한다.

| 테이블 | 목적 |
|---|---|
| `PRCM_USER` | 이메일 계정, 이름, 패스워드 Hash, 마지막 조회 프로젝트 |
| `PRCM_USER_OAUTH_IDENTITY` | Google 등 OAuth Provider Subject와 로컬 사용자 연결 |
| `PRCM_AUTH_SESSION` | 로그인 세션 및 폐기 상태 |
| `PRCM_REFRESH_TOKEN` | 회전형 Refresh Token Family 관리 |
| `PRCM_PROJECT` | 프로젝트 정보, 상태, 고정 Project Share Code, 버전 |
| `PRCM_PROJECT_MEMBER` | 프로젝트 사용자, 역할, 승인/신청/탈퇴 상태 |
| `PRCM_PROJECT_SHARE_CODE` | 역할별 초대 코드 Hash, 만료일, 사용 횟수, 활성 상태 |
| `PRCM_PROCESS_MAP` | Process Map 페이지 메타데이터와 버전·표시 순서 |
| `PRCM_PROCESS_ROLE` | Role 계층, 순서, 높이, 색상 |
| `PRCM_PROCESS_PHASE` | Phase 계층, 순서, 너비·높이, 설명 |
| `PRCM_PROCESS_NODE` | Object 종류, 위치, 크기, 스타일, 설명, 감사 일자 |
| `PRCM_PROCESS_LINK` | 연결 대상, 스타일, Marker, Anchor, 설명 |
| `PRCM_LINK_CONTROL_POINT` | 꺾은선 제어점 순서와 좌표 |
| `PRCM_PROCESS_MAP_LOCK` | 페이지별 현재 Lock 소유자, Token Hash, 만료 시간 |
| `PRCM_PROCESS_MAP_LOCK_AUDIT` | Lock 획득·복원·해제·강제 해제 감사 로그 |
| `PRCM_PROJECT_EVENT` | 프로젝트 실시간 이벤트 원장 |
| `PRCM_EVENT_OUTBOX` | 트랜잭션 완료 후 WebSocket 전달을 위한 Outbox |
| `PRCM_FLYWAY_SCHEMA_HISTORY` | Flyway 마이그레이션 이력 |

### 9.1 주요 관계

```mermaid
erDiagram
    PRCM_USER ||--o{ PRCM_AUTH_SESSION : owns
    PRCM_USER ||--o{ PRCM_USER_OAUTH_IDENTITY : links
    PRCM_USER ||--o{ PRCM_PROJECT_MEMBER : participates
    PRCM_PROJECT ||--o{ PRCM_PROJECT_MEMBER : has
    PRCM_PROJECT ||--o{ PRCM_PROJECT_SHARE_CODE : issues
    PRCM_PROJECT ||--o{ PRCM_PROCESS_MAP : contains
    PRCM_PROCESS_MAP ||--o{ PRCM_PROCESS_ROLE : has
    PRCM_PROCESS_MAP ||--o{ PRCM_PROCESS_PHASE : has
    PRCM_PROCESS_MAP ||--o{ PRCM_PROCESS_NODE : has
    PRCM_PROCESS_MAP ||--o{ PRCM_PROCESS_LINK : has
    PRCM_PROCESS_LINK ||--o{ PRCM_LINK_CONTROL_POINT : has
    PRCM_PROCESS_MAP ||--o| PRCM_PROCESS_MAP_LOCK : locked_by
    PRCM_PROJECT ||--o{ PRCM_PROJECT_EVENT : records
```

## 10. API 개요

### 10.1 인증 API

| Method | Endpoint | 설명 |
|---|---|---|
| POST | `/api/auth/signup` | 이메일 회원가입 및 세션 발급 |
| POST | `/api/auth/login` | 이메일 로그인 |
| POST | `/api/auth/refresh` | Refresh Cookie 회전 및 Access Token 재발급 |
| POST | `/api/auth/logout` | 세션 폐기 및 Cookie 제거 |
| GET | `/api/auth/me` | 현재 사용자 조회 |
| PUT | `/api/auth/user` | 이름 및 선택적 패스워드 변경 |
| GET | `/oauth2/authorization/google` | Google OAuth 시작 |

### 10.2 프로젝트·참여자 API

| Method | Endpoint | 설명 |
|---|---|---|
| GET/POST | `/api/projects` | 승인 프로젝트 목록 / 프로젝트 생성 |
| GET/PUT/DELETE | `/api/projects/{projectId}` | 프로젝트 조회 / 수정 / 삭제 |
| GET | `/api/projects/last-viewed` | 마지막 조회 프로젝트 |
| PUT | `/api/projects/{projectId}/last-viewed` | 마지막 조회 프로젝트 기록 |
| GET/POST | `/api/projects/{projectId}/members` | 참여자 목록 / 직접 추가 |
| PATCH/DELETE | `/api/projects/{projectId}/members/{userId}` | 권한 변경 / 제거 |
| GET | `/api/projects/{projectId}/membership-applications` | 참여 신청 목록 |
| POST | `/api/projects/{projectId}/membership-applications/{id}/approve` | 신청 승인 |
| POST | `/api/projects/{projectId}/membership-applications/{id}/reject` | 신청 반려 |
| POST | `/api/project-memberships/join` | 고정 Project Share Code 참여 신청 |
| GET/POST | `/api/projects/{projectId}/share-codes` | 역할별 초대 코드 목록 / 생성 |
| DELETE | `/api/projects/{projectId}/share-codes/{id}` | 역할별 초대 코드 폐기 |

### 10.3 Process Map·Lock API

| Method | Endpoint | 설명 |
|---|---|---|
| GET/POST | `/api/projects/{projectId}/process-maps` | 페이지 목록 / 페이지 생성 |
| GET/PUT/DELETE | `/api/projects/{projectId}/process-maps/{mapId}` | 페이지 조회 / 저장 / 삭제 |
| PUT | `/api/projects/{projectId}/process-maps/order` | 페이지 순서 저장 |
| GET/POST/DELETE | `/api/projects/{projectId}/process-maps/{mapId}/lock` | Lock 조회 / 획득 / 해제 |
| PUT | `/api/projects/{projectId}/process-maps/{mapId}/lock/renew` | Lock 갱신 |
| DELETE | `/api/projects/{projectId}/process-maps/{mapId}/lock/force` | OWNER 강제 해제 |

## 11. 비기능 요구사항

### 11.1 보안

- 패스워드는 단방향 Hash로 저장하고 응답·로그에 노출하지 않는다.
- Access Token은 단기 JWT, Refresh Token은 HttpOnly Cookie로 분리한다.
- Refresh Token은 회전하며 Token Family 재사용을 감지·폐기한다.
- 모든 보호 API에서 서버 권한을 다시 검증한다.
- 사용자 입력은 Bean Validation과 프런트엔드 검증을 모두 적용한다.
- MyBatis는 `#{...}` 바인딩을 사용하고 사용자 입력을 SQL 식별자로 직접 치환하지 않는다.
- Rich Text와 URL은 Allowlist 기반으로 정제한다.
- 오류 응답에 Stack Trace와 내부 예외를 노출하지 않는다.
- p6spy 로그에서 인증 정보와 민감 정보를 마스킹한다.

### 11.2 동시성·일관성

- 프로젝트와 Process Map 수정은 버전 기반 낙관적 잠금을 적용한다.
- Process Map 저장은 유효한 페이지 Lock을 추가로 요구한다.
- 페이지 순서 변경, 참여 승인, Share Code 처리는 트랜잭션과 행 잠금을 사용한다.
- 이벤트는 Outbox를 통해 DB 변경과 전달 상태를 분리한다.
- 동일 이벤트 ID는 클라이언트에서 중복 처리하지 않는다.

### 11.3 사용성·접근성

- 주요 아이콘 버튼에는 Tooltip 또는 접근 가능한 이름을 제공한다.
- 페이지 순서 변경은 포인터와 키보드를 모두 지원한다.
- 읽기 전용 상태를 색상 외 텍스트와 Lock 아이콘으로도 표현한다.
- 저장, 오류, 외부 변경은 우측 하단 Toast로 알린다.
- 대용량 캔버스에서도 도메인 좌표와 화면 확대 비율을 분리한다.

### 11.4 호환성과 운영

- 권장 브라우저: 최신 Chrome 또는 Chromium 기반 브라우저
- 프런트엔드 개발 환경: Node.js 20 이상
- 백엔드 실행 환경: Java 21
- DB: MariaDB
- 기본 개발 포트: Frontend 5173, Backend 8080 또는 환경 변수 지정 포트
- 환경 비밀값은 `backend/.env`에서 읽고 저장소에 Commit하지 않는다.

## 12. 완료 기준

### 12.1 인증

- 유효한 이메일과 정책을 충족하는 패스워드로 가입·로그인이 가능하다.
- 가입 직후 개인 프로젝트와 기본 페이지가 열린다.
- 브라우저 새로고침 후 Refresh Cookie로 세션을 복원한다.
- Google OAuth 성공 시 동일한 애플리케이션 세션을 발급한다.

### 12.2 권한과 협업

- VIEWER는 모든 편집 입력, 삭제, Drag, Lock 기능을 사용할 수 없다.
- OWNER/EDITOR는 원하는 한 페이지에 Lock을 획득하고 다른 페이지와 독립적으로 유지한다.
- 다른 사용자는 Lock 보유자와 잠긴 페이지를 확인할 수 있다.
- 외부 저장 이벤트는 동일 프로젝트 참여자 모두에게 페이지명과 함께 전달된다.
- 새로고침은 변경 페이지 하나만 교체한다.

### 12.3 편집

- 지원 Object를 생성·이동·리사이즈·스타일 변경할 수 있다.
- Start/End와 Unit Process 연결 Anchor 규칙이 유지된다.
- 직선과 꺾은선 교차·중복 시 Bridge가 표시된다.
- 자동 Role/Phase 분할이 용지 범위를 넘지 않는다.
- 동일 Process Object는 같은 페이지에 중복 추가되지 않는다.

### 12.4 저장과 출력

- Lock 보유자가 `Ctrl+S`로 활성 페이지만 저장할 수 있다.
- 미저장 상태에서 종료 또는 프로젝트 변경 시 경고한다.
- PNG와 SVG에 편집 Resizer가 포함되지 않는다.
- SVG는 용지 크기와 벡터 품질을 유지한다.

## 13. 현재 구현 상태와 잔여 과제

### 13.1 구현 완료 또는 연결 완료

- 이메일 인증, JWT/Refresh Cookie 세션
- Google OAuth 계정 연결
- 가입 시 개인 프로젝트 및 기본 Process Map 생성
- 프로젝트 CRUD, 고정 Project Share Code, 마지막 프로젝트 복원
- OWNER/EDITOR/VIEWER 권한과 참여 승인 흐름
- Process Map Aggregate 저장 및 페이지별 Lock
- 프로젝트 WebSocket 이벤트와 변경 페이지 새로고침
- 핵심 SVG 편집, 연결선 Anchor와 교차 Bridge
- Object Library 검색·중복 방지·페이지 이동
- PNG/SVG/JSON 출력

### 13.2 부분 구현·정책 확정 필요

- 생성 시 평문이 한 번만 노출되는 역할별 Share Code API와 고정 Project Share Code가 함께 존재한다. 사용자 화면에서는 고정 코드를 참여 신청 기준으로 사용하므로, 역할별 초대 코드의 운영 노출 여부를 결정해야 한다.
- 프로젝트 생성 권한은 현재 모든 인증 사용자에게 열려 있다. 조직 정책이 필요하면 생성 권한 또는 수량 제한을 추가해야 한다.
- OWNER 권한 양도 기능은 없다.
- 프로젝트·객체의 감사 일자는 조회되지만 사용자 친화적 변경 이력 화면은 없다.
- 이벤트 원장은 존재하지만 프로젝트 활동 로그 UI는 없다.
- 대규모 프로젝트에 대한 목록 Pagination과 Canvas 성능 목표값은 아직 명시되지 않았다.

### 13.3 Mock 또는 추후 개발

- Naver OAuth 실제 연동
- Kakao OAuth 실제 연동
- ADMIN 권한 도입 여부
- 댓글, 채팅 메시지, 커서 Presence 등 실시간 공동작업 기능
- 버전 History 비교 및 이전 버전 복원
- OWNER 양도 및 조직/팀 단위 권한
- 템플릿 갤러리와 프로젝트 복제
- PDF 출력
- 운영 모니터링 Dashboard와 관리자 기능

## 14. 권장 개발 로드맵

### P0. 운영 안정화

- 전체 E2E 시나리오: 가입 → 개인 프로젝트 → Lock → 편집 → 저장 → 타 세션 새로고침
- MariaDB 실제 환경 Flyway 마이그레이션 자동화 정책 확정
- WebSocket 재연결, Token 회전, Lock 만료 부하 테스트
- 브라우저별 PNG/SVG 출력 검증
- 운영 환경 CORS, Secure Cookie, HTTPS 설정 검증

### P1. 협업 완성도

- 참여자 관리 UI의 권한별 노출 기준 정리
- 프로젝트 활동 로그와 Lock 감사 이력 조회
- 페이지/객체 버전 History와 복원
- OWNER 권한 양도 절차

### P2. 외부 연동과 확장

- Naver/Kakao OAuth 실제 연동
- PDF 및 고해상도 출력 옵션
- 템플릿, 복제, 검색, Pagination
- 조직 단위 프로젝트와 관리 권한 검토

## 15. 테스트 및 품질 기준

현재 프런트엔드는 다음 영역의 자동 테스트를 포함한다.

- 인증 입력 검증과 OAuth UI
- 프로젝트 생성·선택·미저장 경고·마지막 프로젝트 복원
- 페이지 단위 Lock 유지
- WebSocket 인증, Token 갱신, 이벤트 중복 제거
- 외부 변경 페이지 선택적 새로고침
- Role/Phase 자동 분할과 리사이즈
- 연결 Anchor, 꺾은선, 직선/꺾은선 Bridge
- Help Rich Text 정제와 크기 복원
- Object Library 검색·중복 방지·Drag 조건
- SVG Export 정제

문서 작성 시점의 프런트엔드 기준 검증 결과는 다음과 같다.

- TypeScript Type Check: 통과
- Unit/Component Test: 107개 통과
- Production Build: 통과
- ESLint: 오류 0건, 기존 경고 26건

백엔드는 인증, 권한, Mapper XML, WebSocket, Lock Refresh 복원, 보안 검증을 위한 테스트 코드를 포함하며, 운영 DB 연동 검증은 배포 환경의 MariaDB와 환경 변수 설정을 기준으로 별도 수행한다.

## 16. 기획 결정이 필요한 질문

1. 역할별 별도 Share Code 기능을 사용자에게 공개할 것인가, 고정 Project Share Code만 유지할 것인가?
2. 프로젝트를 모든 사용자가 무제한 생성할 수 있게 할 것인가?
3. OWNER 양도와 프로젝트 복구 정책을 어떤 절차로 제공할 것인가?
4. Naver/Kakao OAuth의 개발 우선순위와 운영 Callback URL은 무엇인가?
5. ADMIN을 추가할 경우 프로젝트 내부 권한인가, 전체 서비스 운영 권한인가?
6. 버전 History의 보관 기간과 복원 단위를 페이지 전체로 할 것인가, 객체 변경 단위로 할 것인가?
7. 프로젝트별 최대 페이지 수, 객체 수, 참여자 수에 운영 제한을 둘 것인가?

---

이 문서는 현재 구현을 제품 기준선으로 삼는다. 이후 API, 권한, DB 스키마 또는 주요 사용자 흐름이 변경되면 관련 코드와 함께 본 문서의 상태·완료 기준·잔여 과제를 갱신한다.
