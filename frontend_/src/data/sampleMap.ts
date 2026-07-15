import type { ProcessMap, ProjectInfo } from '../types/processMap';

export const SAMPLE_PROJECT: ProjectInfo = {
  id: 'PROJECT-001',
  name: '프로젝트 미선택',
  description: '업무 프로세스 맵 프로젝트',
  customer: 'Demo Customer',
  startDate: '2026-01-01',
  endDate: '2026-12-31',
};

export const SAMPLE_PROCESS_MAPS: ProcessMap[] = [
  {
    id: 'MAP-MAIN', name: 'Main Process Map', description: 'Overview of the core business logic.', version: 1,
    phases: [
      { id: 'PHASE-01', name: '접수', width: 325, color: '#FFFFFF' },
      { id: 'PHASE-02', name: '검토', width: 325, color: '#FFFFFF' },
      { id: 'PHASE-03', name: '처리 및 완료', width: 385, color: '#FFFFFF' },
    ],
    roles: [
      { id: 'ROLE-01', name: 'User', height: 200, color: '#F8FAFC' },
      { id: 'ROLE-02', name: 'System', height: 200, color: '#FFFFFF' },
      { id: 'ROLE-03', parentId: 'ROLE-02', name: 'Administrator', height: 200, color: '#F8FAFC' },
    ],
    nodes: [
      { id: 'NODE-01', type: 'UNIT_PROCESS', label: 'New Process', description: '', processId: 'P-001', x: 290, y: 82, width: 145, height: 42, fill: '#FFFFFF', stroke: '#64748B', textColor: '#1F2937' },
      { id: 'NODE-02', type: 'UNIT_PROCESS_NO_ID', label: 'New Process', description: '', x: 530, y: 108, width: 145, height: 42, fill: '#FFFFFF', stroke: '#64748B', textColor: '#1F2937' },
      { id: 'NODE-03', type: 'DECISION', label: '승인?', description: '', x: 775, y: 285, width: 90, height: 70, fill: '#FFF7ED', stroke: '#C2410C', textColor: '#7C2D12' },
    ],
    edges: [
      { id: 'EDGE-01', sourceId: 'NODE-01', targetId: 'NODE-02', label: '', linkType: 'ELBOW', lineStyle: 'SOLID', startMarker: 'NONE', endMarker: 'ARROW', color: '#64748B' },
    ],
  },
  {
    id: 'MAP-SUPPORT', name: 'Support Process Map', description: '고객 지원 프로세스', version: 1,
    phases: [{ id: 'PHASE-S1', name: '지원 처리', width: 1035, color: '#FFFFFF' }],
    roles: [{ id: 'ROLE-S1', name: 'Support', height: 738, color: '#F8FAFC' }],
    nodes: [], edges: [],
  },
];

export const SAMPLE_PROCESS_MAP: ProcessMap = SAMPLE_PROCESS_MAPS[0]!;
