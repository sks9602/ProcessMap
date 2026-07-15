
import React, { useState, useEffect } from 'react';
import { ProjectInfo } from '../types';
import { X, Save, FolderOpen } from 'lucide-react';

interface ProjectFormProps {
  initialData?: ProjectInfo | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: ProjectInfo) => void;
  title: string;
}

export const ProjectFormModal: React.FC<ProjectFormProps> = ({ initialData, isOpen, onClose, onSave, title }) => {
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
      <div className="bg-white rounded-lg p-6 w-96 shadow-xl">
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
}

export const ProjectListModal: React.FC<ProjectListProps> = ({ isOpen, onClose, projects, onSelect }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999]">
      <div className="bg-white rounded-lg p-6 w-[500px] shadow-xl max-h-[80vh] flex flex-col">
        <div className="flex justify-between items-center mb-4 border-b pb-2 flex-shrink-0">
          <h3 className="text-lg font-bold text-gray-800">Load Project</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-800">
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 border border-gray-200 rounded">
          {projects.length === 0 ? (
            <div className="text-center py-8 text-gray-500 text-sm">No projects found.</div>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 text-gray-600 font-bold border-b">
                <tr>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Customer</th>
                  <th className="px-3 py-2">Period</th>
                  <th className="px-3 py-2 text-center">Action</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((proj, idx) => (
                  <tr key={idx} className="border-b hover:bg-blue-50">
                    <td className="px-3 py-2 font-medium">{proj.name}</td>
                    <td className="px-3 py-2 text-gray-600">{proj.customer}</td>
                    <td className="px-3 py-2 text-gray-500 text-xs">
                      {proj.startDate} <br/> {proj.endDate}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <button
                        onClick={() => onSelect(proj)}
                        className="bg-blue-100 text-blue-700 p-1.5 rounded hover:bg-blue-200"
                        title="Load Project"
                      >
                        <FolderOpen size={16} />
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
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
