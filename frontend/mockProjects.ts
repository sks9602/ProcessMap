import { MOCK_INITIAL_DATA } from './constants';
import type { DiagramData, ProjectInfo } from './types';

export interface MockProjectRecord {
  project: ProjectInfo;
  diagrams: DiagramData[];
}

const MOCK_PROJECT_RECORDS: MockProjectRecord[] = [
  {
    project: { id: 'project-order', name: '주문 처리 혁신', customer: '한빛유통', startDate: '2026-01-01', endDate: '2026-06-30' },
    diagrams: [
      { ...MOCK_INITIAL_DATA, ID: 'order-main', NAME: '주문 접수 프로세스', DESCRIPTION: '고객 주문 접수부터 승인까지의 업무 흐름입니다.', NODES: [], LINKS: [], ROLES: MOCK_INITIAL_DATA.ROLES.map((role) => ({ ...role })) },
      { ...MOCK_INITIAL_DATA, ID: 'order-shipping', NAME: '출고 프로세스', DESCRIPTION: '승인된 주문의 피킹, 포장 및 출고 흐름입니다.', NODES: [], LINKS: [], ROLES: MOCK_INITIAL_DATA.ROLES.map((role) => ({ ...role })) },
    ],
  },
  {
    project: { id: 'project-support', name: '고객 지원 표준화', customer: '누리서비스', startDate: '2026-02-01', endDate: '2026-09-30' },
    diagrams: [
      { ...MOCK_INITIAL_DATA, ID: 'support-main', NAME: '문의 접수 프로세스', DESCRIPTION: '고객 문의의 접수와 담당자 배정 흐름입니다.', NODES: [], LINKS: [], ROLES: MOCK_INITIAL_DATA.ROLES.map((role) => ({ ...role })) },
      { ...MOCK_INITIAL_DATA, ID: 'support-escalation', NAME: '이슈 에스컬레이션', DESCRIPTION: '중요 이슈의 상위 담당자 이관과 처리 흐름입니다.', NODES: [], LINKS: [], ROLES: MOCK_INITIAL_DATA.ROLES.map((role) => ({ ...role })) },
    ],
  },
  {
    project: { id: 'project-onboarding', name: '신규 입사자 온보딩', customer: 'ProcessMap 내부', startDate: '2026-03-01', endDate: '2026-12-31' },
    diagrams: [
      { ...MOCK_INITIAL_DATA, ID: 'onboarding-main', NAME: '입사 준비 프로세스', DESCRIPTION: '입사 전 계정과 장비 준비 흐름입니다.', NODES: [], LINKS: [], ROLES: MOCK_INITIAL_DATA.ROLES.map((role) => ({ ...role })) },
      { ...MOCK_INITIAL_DATA, ID: 'onboarding-training', NAME: '교육 이수 프로세스', DESCRIPTION: '필수 교육 배정과 이수 확인 흐름입니다.', NODES: [], LINKS: [], ROLES: MOCK_INITIAL_DATA.ROLES.map((role) => ({ ...role })) },
    ],
  },
];

/** Returns independent mock project metadata for backend-free development. */
export function getMockProjects(): ProjectInfo[] {
  return MOCK_PROJECT_RECORDS.map(({ project }) => ({ ...project }));
}

/** Returns independent mock project data for the requested project identifier. */
export function getMockProjectData(projectId: string): MockProjectRecord | null {
  const record = MOCK_PROJECT_RECORDS.find(({ project }) => project.id === projectId);
  return record ? structuredClone(record) : null;
}
