# ProcessMap Frontend

기존 prototype의 구성요소와 SVG 편집 기능을 운영 프런트엔드의 기준으로 전환한 프로젝트입니다. 기존 화면과 상호작용을 우선 재사용하고, 실제 API 연동과 운영 요구사항을 이 코드 위에 확장합니다.

## Run Locally

**Prerequisites:** Node.js 20 이상


1. 의존성을 설치합니다: `npm install`
2. 개발 서버를 실행합니다: `npm run dev`
3. 타입을 검사합니다: `npm run typecheck`
4. 코드 규칙을 검사합니다: `npm run lint`
5. 단위 테스트를 실행합니다: `npm run test`
6. 프로덕션 빌드를 확인합니다: `npm run build`

저장소 루트의 `start-frontend.cmd`를 실행해도 로컬 개발 서버를 시작할 수 있습니다.
전역 npm을 사용할 수 없는 환경에서는 저장소 루트의 `check-frontend.cmd`로 타입 검사, ESLint, 단위 테스트 및 빌드를 한 번에 실행할 수 있습니다.
