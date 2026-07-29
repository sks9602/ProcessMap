# ProcessMap 프로젝트 개발 지침


## 프로젝트 목적

여러 업무 프로세스에서 공통으로 사용할 수 있는 SVG 기반 Process Map 웹 애플리케이션을 개발한다.

- 사용자는 프로세스 단계와 연결 관계를 조회하고 편집할 수 있어야 한다.
- 프런트엔드와 백엔드는 분리하고 REST API로 통신한다.
- 특정 업무에 종속되지 않도록 재사용성과 확장성을 우선한다.
- 프런트엔드는 React와 TypeScript, 백엔드는 Java와 Spring Boot를 사용한다.

## 현재 저장소 상태

- `frontend/`는 기존 prototype을 운영 프런트엔드 기준 코드로 전환한 React 19, TypeScript, Vite 프로젝트다.
- 신규 프런트엔드 기능은 `frontend/`의 기존 구성요소, 화면 구조, SVG 동작 및 상태 모델을 우선 재사용하고 필요한 부분을 확장한다.
- mock 데이터와 임시 API 동작은 실제 백엔드 계약으로 교체하되, 기존 UI와 사용자 상호작용을 불필요하게 재구현하지 않는다.
- `frontend/components/Canvas.tsx`는 SVG 캔버스 구현의 기준이다.
- `frontend/utils/geometry.ts`는 좌표 및 연결선 계산의 기준이다.
- `frontend/types.ts`는 다이어그램, 노드, 연결선, 역할 및 단계 타입의 출발점이다.
- `frontend_/`는 이전에 별도로 재구성했던 프런트엔드 보존본이다. 명시적인 비교·이관 요청이 없는 한 개발하거나 운영 소스로 사용하지 않는다.
- `backend/`는 Spring Boot 백엔드를 개발할 경로다. 아직 애플리케이션이 초기화되지 않았다.
- `.agents/skills/`에는 프로젝트 전용 개발 스킬이 있다.

## 권장 디렉터리 구조

```text
ProcessMap/
├── frontend/
│   ├── components/
│   ├── utils/
│   ├── App.tsx
│   ├── api.ts
│   └── types.ts
├── frontend_/
│   └── 이전 재구성 프런트엔드 보존본
├── backend/
│   └── src/
│       ├── main/java/.../processmap/
│       │   ├── controller/
│       │   ├── service/
│       │   │   └── impl/
│       │   ├── mapper/
│       │   ├── domain/
│       │   ├── dto/
│       │   ├── exception/
│       │   └── config/
│       └── main/resources/mapper/
└── AGENTS.md
```

## 핵심 도메인 모델

- **ProcessMap**: 하나의 전체 업무 프로세스 맵
- **Node**: 시작, 종료, 작업, 의사결정 등 프로세스 단계
- **Edge**: 두 노드의 연결과 진행 방향
- **Group/Lane**: 부서, 담당자 또는 업무 영역을 구분하는 그룹
- **Viewport**: 확대/축소 비율과 화면 이동 위치

모든 영속 도메인 객체는 서버에서 관리하는 고유 ID를 가져야 한다. 프런트엔드에서 신규 객체를 임시 생성할 때에는 서버 ID와 충돌하지 않는 임시 ID를 사용한다.

## 공통 작업 원칙

1. 기존 사용자 변경을 보존하고 관련 없는 코드를 수정하지 않는다.
2. 기존 코드 스타일과 구조를 우선적으로 따른다.
3. 기능 단위로 작고 명확한 변경을 만든다.
4. API DTO, 도메인 모델, DB 모델 및 화면 전용 상태를 구분한다.
5. 새 라이브러리를 추가하기 전에 기존 의존성으로 해결 가능한지 확인한다.
6. 새 의존성을 추가하면 목적과 선택 이유를 기록한다.
7. 요구사항이 모호하고 데이터 모델이나 API 계약이 달라질 수 있으면 확정 전에 확인한다.
8. 작업 완료 시 변경 파일, 주요 설계 결정, 실행한 검증 및 미실행 검증을 요약한다.

## Frontend 기술 및 개발 규칙

- React 함수형 컴포넌트와 React Hooks를 사용한다.
- 모든 함수, React 컴포넌트, 커스텀 Hook, 이벤트 핸들러 및 재사용 유틸리티 상단에 목적을 설명하는 `/** ... */` 블록 주석을 추가한다.
- 함수 내부 라인 주석은 복잡하거나 비자명한 로직의 이유, 불변조건 또는 처리 단계를 설명할 때만 사용한다.
- 단순 대입, 조건, 반환 또는 JSX를 그대로 설명하는 라인 주석은 작성하지 않는다.
- 모든 신규 코드는 TypeScript로 작성하고 `any` 사용을 피한다.
- 서버 상태와 UI 상태를 구분해 관리한다.
- API 응답 타입, 도메인 타입 및 화면 전용 타입을 구분한다.
- 컴포넌트는 한 가지 책임만 가지도록 작게 유지한다.
- 비즈니스 로직과 좌표 계산은 순수 함수 또는 커스텀 Hook으로 분리한다.
- 서버 데이터 요청에는 로딩, 성공, 빈 결과 및 오류 상태를 모두 처리한다.
- 사용자 입력은 클라이언트에서 검증하되 서버 검증을 대체하지 않는다.
- 스타일은 프로젝트에서 선택한 한 가지 방식을 일관되게 사용한다.
- 핵심 좌표 계산, 노드 이동, 크기 변경 및 연결 관계 로직에는 단위 테스트를 작성한다.
- 프런트엔드 구현에는 `.agents/skills/build-react-frontend/SKILL.md`를 적용한다.

## SVG 구현 원칙

- SVG 좌표와 화면 좌표의 변환 로직을 UI 컴포넌트에서 분리한다.
- 노드, 연결선, 마커, 레이블, 레인 및 단계는 재사용 가능한 컴포넌트로 구현한다.
- 연결선 방향은 SVG `marker`를 활용해 식별할 수 있게 한다.
- 확대/축소와 이동은 SVG `viewBox` 또는 일관된 좌표 변환 계층으로 처리한다.
- 노드 드래그, 연결선 생성, 선택 및 다중 선택 상태를 명시적으로 모델링한다.
- 화면 크기나 확대 비율이 변해도 도메인 좌표는 변하지 않아야 한다.
- SVG 요소에 키보드 조작과 스크린 리더를 고려한 접근성 속성을 제공한다.
- 대량의 노드와 연결선에서도 불필요한 전체 렌더링을 피하도록 상태 범위와 메모이제이션을 관리한다.

## Backend 기술 및 계층 규칙

- Java 21과 Spring Boot를 사용한다.
- 모든 class와 method 상단에 목적과 책임을 설명하는 `/** ... */` 블록/Javadoc 주석을 추가한다.
- method를 구현할 때 내부에 `//` 라인 주석으로 검증, 조회, 처리, 저장, 반환 등 의사코드 단계를 먼저 표현하고 각 단계 아래에 로직을 작성한다.
- 모든 Mapper 호출 바로 위에 호출 목적을 설명하는 `//` 라인 주석을 추가한다.
- Gradle Wrapper 또는 Maven Wrapper를 포함해 전역 빌드 도구에 의존하지 않는다.
- 백엔드 호출은 `Controller → Service → ServiceImpl → Mapper → Mapper XML SQL` 순서를 반드시 따른다.
- Controller는 Service 인터페이스만 호출하며 ServiceImpl이나 Mapper를 직접 호출하지 않는다.
- Service 인터페이스는 유스케이스 단위 메서드를 선언한다.
- ServiceImpl은 비즈니스 로직, DTO 변환 및 트랜잭션을 담당하고 Mapper를 호출한다.
- Mapper 인터페이스 메서드명과 Mapper XML statement ID를 일치시킨다.
- SQL은 Mapper XML에 작성하고 SQL 애너테이션이나 Java 문자열 SQL을 사용하지 않는다.
- API 요청/응답 DTO와 데이터베이스 모델을 분리하고 DB 모델을 API로 직접 노출하지 않는다.
- 입력값은 Bean Validation으로 검증한다.
- 예외는 공통 예외 처리기를 통해 일관된 오류 응답으로 변환한다.
- HTTP 메서드와 상태 코드를 의미에 맞게 사용한다.
- 노드나 연결 관계 변경 시 존재 여부, 순환 허용 여부 등 도메인 규칙을 서버에서 검증한다.
- 동시 수정 가능성이 있으면 버전 필드를 이용한 낙관적 잠금을 고려한다.
- Controller, ServiceImpl 및 Mapper의 책임에 맞는 테스트를 작성한다.
- 백엔드 구현에는 `.agents/skills/build-mybatis-backend/SKILL.md`를 적용한다.

## 공통 품질 검수

- React 렌더는 순수하게 유지하고 props/state/context를 직접 변경하지 않는다.
- 중복·모순·파생 상태를 저장하지 않고 각 상태의 단일 원천을 유지한다.
- 프런트엔드 인터랙션에는 키보드 접근, 포커스 표시 및 접근 가능한 이름을 제공한다.
- 모든 API 입력은 타입, 길이, 범위, 형식 및 허용값을 서버에서 검증한다.
- 인증·인가, 오류 응답, 민감정보 로그, 동시성, 페이지네이션 및 대량 처리 영향을 확인한다.
- 작업 완료 전 `.agents/skills/review-fullstack-quality/SKILL.md`를 적용한다.

## MariaDB 및 MyBatis SQL 규칙

- **비 `PRCM_` 테이블 변경 제한**: 테이블명이 `PRCM_`으로 시작하지 않는 기존 테이블은 신규 컬럼 `ADD`만 허용한다.
- `PRCM_`으로 시작하지 않는 테이블에는 컬럼 `DROP`, `RENAME`, `MODIFY`를 실행하거나 이를 포함한 마이그레이션을 작성하지 않는다.
- 비 `PRCM_` 테이블에 컬럼을 추가할 때도 아래 ALTER 전 백업 원칙을 동일하게 적용한다.
- **테이블 ALTER 전 백업 필수**: 모든 `ALTER TABLE` 실행 전 반드시 원본 테이블의 구조와 전체 데이터를 백업한다.
- 백업 테이블명은 `원본테이블명_YYYYMMDDHHMMSS` 형식을 사용한다. 타임스탬프는 백업 실행 시각의 연·월·일·시·분·초 14자리로 생성한다. 예: `PRCM_PROCESS_MAP_20260728153045`.
- 백업은 아래 순서처럼 원본 구조를 복제한 후 전체 데이터를 복사해야 한다.

```sql
CREATE TABLE PRCM_PROCESS_MAP_20260728153045 LIKE PRCM_PROCESS_MAP;
INSERT INTO PRCM_PROCESS_MAP_20260728153045
SELECT *
  FROM PRCM_PROCESS_MAP;
```

- 백업 생성 또는 데이터 복사가 실패하면 `ALTER TABLE`을 실행하지 않는다.
- 백업 완료 후 원본 테이블과 백업 테이블의 행 수가 동일한지 반드시 검증하고, 일치할 때만 `ALTER TABLE`을 실행한다.
- 하나의 변경 작업에서 여러 테이블을 ALTER하는 경우 각 테이블마다 별도의 백업 테이블을 생성하고 데이터까지 백업한다.

- DBMS는 MariaDB를 사용한다.
- 테이블, 컬럼, 기본키, 외래키, 제약조건 및 인덱스 이름은 대문자 `SNAKE_CASE`로 작성한다.
- 모든 테이블과 컬럼 생성문에 의미 있는 `COMMENT`를 반드시 추가한다.
- SQL 예약어와 함수명은 모두 대문자로 작성한다.
- 단일 테이블 조회라도 `FROM` 절의 모든 테이블에 대문자 별칭을 부여한다.
- 조회, 조인, 조건, 그룹 및 정렬 컬럼은 테이블 별칭으로 한정한다.
- 모든 `WHERE` 절은 `WHERE 1 = 1`로 시작하고 실제 조건은 다음 줄부터 `AND`로 작성한다.
- 각 Mapper XML SQL 바로 위에 `<!-- 쿼리의 역할 -->` 형식의 구체적인 XML 주석을 추가한다.
- `SELECT`, `INSERT`, `UPDATE` 바로 뒤에 정확한 `/* namespace.statementId */` 주석을 추가한다.
- 조회 컬럼은 명시적으로 나열하고 `SELECT *`를 사용하지 않는다.
- 값 바인딩에는 `#{...}`를 사용하고 사용자 입력을 `${...}`로 치환하지 않는다.
- DDL과 Mapper SQL 작성에는 `.agents/skills/write-mariadb-mybatis-sql/SKILL.md`를 적용한다.

## API 설계 원칙

기본 리소스 경로는 `/api/process-maps`로 한다.

```text
GET    /api/process-maps
POST   /api/process-maps
GET    /api/process-maps/{mapId}
PUT    /api/process-maps/{mapId}
DELETE /api/process-maps/{mapId}
POST   /api/process-maps/{mapId}/nodes
PUT    /api/process-maps/{mapId}/nodes/{nodeId}
DELETE /api/process-maps/{mapId}/nodes/{nodeId}
POST   /api/process-maps/{mapId}/edges
DELETE /api/process-maps/{mapId}/edges/{edgeId}
```

- JSON 필드명과 날짜 형식은 전체 API에서 일관되게 유지한다.
- 오류 응답에는 최소한 오류 코드, 사용자 메시지, 상세 내용 및 발생 시각을 포함한다.
- 여러 노드의 위치를 저장할 때 개별 요청을 반복하지 말고 일괄 변경 API를 고려한다.
- API 계약을 변경하면 프런트엔드 타입과 테스트도 함께 변경한다.

## 품질 및 보안 원칙

- 비밀번호, 토큰 및 접속 정보를 저장소에 커밋하지 않는다.
- 사용자 입력을 신뢰하지 않으며 XSS, 권한 우회 및 비정상 SVG 속성 주입을 방지한다.
- 외부 SVG 또는 HTML 문자열을 그대로 DOM에 삽입하지 않는다.
- 로그에 개인정보나 인증 정보를 남기지 않는다.
- 성능 최적화 전에 측정하고 복잡한 최적화에는 이유를 문서화한다.

## 실행 및 검증

운영 프런트엔드는 `frontend/`에서 다음 명령을 사용한다.

```powershell
npm install
npm run dev
npm run typecheck
npm run lint
npm run test
npm run build
```

전역 npm을 사용할 수 없는 로컬 환경에서는 저장소 루트의 `check-frontend.cmd`를 사용해 typecheck, lint, test 및 build를 순서대로 실행한다.

이전 재구성본과 비교가 필요한 경우에만 `frontend_/`에서 다음 명령을 사용한다.

```powershell
pnpm install
pnpm run dev
pnpm run lint
pnpm run typecheck
pnpm run test
pnpm run build
```

- 반복 개발 중에는 변경 범위에 맞는 가장 작은 검증을 실행한다.
- 프런트엔드 작업 완료 전 lint, test 및 build를 실행한다.
- 백엔드 작업 완료 전 빌드 Wrapper를 이용해 test 및 build를 실행한다.
- Mapper XML은 MariaDB 연동 테스트로 파라미터 바인딩과 결과 매핑을 확인한다.
- 실행할 수 없는 검증이 있으면 사유를 명시한다.
