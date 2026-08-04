
import React, { useState, useEffect } from 'react';
import { ProjectInfo } from '../types';
import { X, Save, FolderOpen, Loader2, RefreshCw, KeyRound } from 'lucide-react';

interface ProjectFormProps {
  initialData?: ProjectInfo | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: ProjectInfo) => void;
  title: string;
}

/** Renders project metadata editing with read-only access to issued share codes. */
export const ProjectFormModal: React.FC<ProjectFormProps> = ({
  initialData,
  isOpen,
  onClose,
  onSave,
  title,
}) => {
  const [formData, setFormData] = useState<ProjectInfo>({
    name: '',
    startDate: '',
    endDate: '',
    customer: ''
  });

  useEffect(() => {
    if (isOpen && initialData) {
      setFormData(initialData);
    } else if (isOpen && !initialData) {
      setFormData({ name: '', startDate: '', endDate: '', customer: '' });
    }
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999]">
      <div className="bg-white rounded-lg p-6 w-[480px] max-w-[calc(100vw-2rem)] shadow-xl">
        <div className="flex justify-between items-center mb-4 border-b pb-2">
          <h3 className="text-lg font-bold text-gray-800">{title}</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-800">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Project Name</label>
            <input
              type="text"
              className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Customer</label>
            <input
              type="text"
              className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
              value={formData.customer}
              onChange={(e) => setFormData({ ...formData, customer: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Start Date</label>
              <input
                type="date"
                className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                value={formData.startDate}
                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">End Date</label>
              <input
                type="date"
                className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                value={formData.endDate}
                onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
              />
            </div>
          </div>
          <section aria-labelledby="project-share-codes-title" className="rounded border border-gray-200 bg-gray-50 p-3">
            <div className="mb-2 flex items-center justify-between">
              <h4 id="project-share-codes-title" className="flex items-center gap-1.5 text-xs font-bold text-gray-700"><KeyRound size={14} /> Project Share Code</h4>
            </div>
            {!initialData?.id ? (
              <p className="text-xs text-gray-500">The permanent share code is generated when this project is created.</p>
            ) : initialData.shareCode ? (
              <div className="flex items-center gap-2 rounded bg-white px-2 py-2 text-xs">
                <code className="min-w-0 flex-1 select-text truncate font-bold text-blue-700">{initialData.shareCode}</code>
                <button type="button" onClick={() => void navigator.clipboard.writeText(initialData.shareCode || '')} className="font-bold text-blue-700">Copy</button>
              </div>
            ) : (
              <p className="text-xs text-gray-500">Only the project owner can view the share code.</p>
            )}
          </section>
        </div>

        <div className="flex justify-end space-x-2 mt-6 border-t pt-4">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded border border-gray-300"
          >
            Cancel
          </button>
          <button
            onClick={() => onSave(formData)}
            className="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 flex items-center"
          >
            <Save size={14} className="mr-1" /> Save
          </button>
        </div>
      </div>
    </div>
  );
};

interface ProjectListProps {
  isOpen: boolean;
  onClose: () => void;
  projects: ProjectInfo[];
  onSelect: (project: ProjectInfo) => void;
  isLoading: boolean;
  loadingProjectId: string | null;
  error: string | null;
  onRetry: () => void;
}

/** Renders the registered-project selector with loading, error, and selection states. */
export const ProjectListModal: React.FC<ProjectListProps> = ({ isOpen, onClose, projects, onSelect, isLoading, loadingProjectId, error, onRetry }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999]">
      <div className="flex max-h-[80vh] w-[980px] max-w-[calc(100vw-2rem)] flex-col rounded-lg bg-white p-6 shadow-xl">
        <div className="flex justify-between items-center mb-4 border-b pb-2 flex-shrink-0">
          <div>
            <h3 className="text-lg font-bold text-gray-800">프로젝트 열기</h3>
            <p className="text-xs text-gray-500 mt-1">프로젝트를 선택하면 해당 Process Map 목록을 불러옵니다.</p>
          </div>
          <button type="button" onClick={onClose} className="text-gray-500 hover:text-gray-800" aria-label="프로젝트 목록 닫기">
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-auto rounded border border-gray-200">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-12 text-gray-500 text-sm"><Loader2 size={24} className="animate-spin mb-3 text-blue-600"/>프로젝트 목록을 불러오는 중입니다.</div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center py-10 px-4 text-center"><p className="text-sm text-red-600 mb-3">{error}</p><button type="button" onClick={onRetry} className="inline-flex items-center px-3 py-2 text-xs font-bold text-blue-700 bg-blue-50 rounded hover:bg-blue-100"><RefreshCw size={14} className="mr-1.5"/>다시 시도</button></div>
          ) : projects.length === 0 ? (
            <div className="text-center py-8 text-gray-500 text-sm">등록된 프로젝트가 없습니다.</div>
          ) : (
            <table className="w-full min-w-[900px] table-auto text-left text-sm">
              <thead className="bg-gray-50 text-gray-600 font-bold border-b">
                <tr>
                  <th className="whitespace-nowrap px-3 py-2">프로젝트명</th>
                  <th className="whitespace-nowrap px-3 py-2">고객사</th>
                  <th className="whitespace-nowrap px-3 py-2">기간</th>
                  <th className="whitespace-nowrap px-3 py-2 text-center">참여자</th>
                  <th className="whitespace-nowrap px-3 py-2">최초 OWNER</th>
                  <th className="whitespace-nowrap px-3 py-2 text-center">권한</th>
                  <th className="whitespace-nowrap px-3 py-2 text-center">선택</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((proj) => (
                  <tr key={proj.id ?? `${proj.name}-${proj.customer}`} className="border-b hover:bg-blue-50">
                    <td className="max-w-[220px] whitespace-nowrap px-3 py-2 font-medium" title={proj.name}>{proj.name}</td>
                    <td className="max-w-[150px] whitespace-nowrap px-3 py-2 text-gray-600" title={proj.customer}>{proj.customer || '-'}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-gray-500">
                      {proj.startDate} ~ {proj.endDate}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-center font-medium text-gray-700">
                      {proj.participantCount ?? 0}명
                    </td>
                    <td className="px-3 py-2">
                      <div className="whitespace-nowrap text-xs font-medium text-gray-700">{proj.ownerName || '-'}</div>
                      <div className="whitespace-nowrap text-[11px] text-gray-500">{proj.ownerEmail || '-'}</div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-center text-xs font-bold text-slate-600">
                      {proj.myRole || '-'}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => onSelect(proj)}
                        disabled={loadingProjectId !== null}
                        className="bg-blue-100 text-blue-700 p-1.5 rounded hover:bg-blue-200 disabled:opacity-50 disabled:cursor-wait"
                        title="프로젝트 열기"
                        aria-label={`${proj.name} 프로젝트 열기`}
                      >
                        {loadingProjectId === proj.id ? <Loader2 size={16} className="animate-spin"/> : <FolderOpen size={16} />}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex justify-end mt-4 pt-2 border-t">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded border border-gray-300"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};
