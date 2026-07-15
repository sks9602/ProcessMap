import React, { useState, useEffect } from 'react';
import { X, Palette } from 'lucide-react';
import { ColorPicker } from './ColorPicker';
import { User } from '../types';

// User Edit Modal
interface UserEditModalProps {
    isOpen: boolean;
    onClose: () => void;
    user: User | null;
    onSave: (name: string, password?: string) => void;
}

export const UserEditModal: React.FC<UserEditModalProps> = ({ isOpen, onClose, user, onSave }) => {
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (user) {
            setName(user.name);
            setPassword(''); // Don't show existing password
            setConfirmPassword('');
            setError(null);
        }
    }, [user, isOpen]);

    if (!isOpen) return null;

    const handleSave = () => {
        setError(null);
        if (password && password !== confirmPassword) {
            setError("Passwords do not match");
            return;
        }
        onSave(name, password || undefined);
        onClose();
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999]">
            <div className="bg-white rounded-lg p-6 w-80 shadow-xl">
                 <div className="flex justify-between items-center mb-4 border-b pb-2">
                    <h3 className="text-lg font-bold text-gray-800">Edit User Info</h3>
                    <button onClick={onClose} className="text-gray-500 hover:text-gray-700"><X size={20} /></button>
                 </div>
                 
                 {error && (
                    <div className="mb-4 bg-red-50 text-red-600 p-2 rounded text-xs border border-red-200">
                        {error}
                    </div>
                 )}

                 <div className="mb-4 space-y-3">
                     <div>
                         <label className="block text-xs font-bold text-gray-700 mb-1">Name</label>
                         <input 
                            type="text" 
                            value={name} 
                            onChange={e => setName(e.target.value)} 
                            className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                         />
                     </div>
                     <div>
                         <label className="block text-xs font-bold text-gray-700 mb-1">New Password (Optional)</label>
                         <input 
                            type="password" 
                            value={password} 
                            onChange={e => setPassword(e.target.value)} 
                            placeholder="Leave blank to keep current"
                            className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                         />
                     </div>
                     <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">Confirm New Password</label>
                        <input 
                            type="password" 
                            value={confirmPassword} 
                            onChange={e => setConfirmPassword(e.target.value)} 
                            disabled={!password}
                            placeholder={!password ? "Enter new password first" : "Re-enter new password"}
                            className={`w-full border border-gray-300 rounded px-2 py-1.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none ${!password ? 'bg-gray-100 text-gray-400' : ''}`}
                        />
                    </div>
                 </div>
                 <div className="flex justify-end space-x-2">
                     <button onClick={onClose} className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded border">Cancel</button>
                     <button onClick={handleSave} className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700">Save</button>
                 </div>
            </div>
        </div>
    );
};

// Color Picker Modal
interface ColorPickerModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialColor?: string;
    onSelect: (color: string) => void;
    title?: string;
}

export const ColorPickerModal: React.FC<ColorPickerModalProps> = ({ isOpen, onClose, initialColor, onSelect, title }) => {
    const [color, setColor] = useState(initialColor || '#000000');

    useEffect(() => {
        setColor(initialColor || '#000000');
    }, [initialColor, isOpen]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999]">
            <div className="bg-white rounded-lg p-4 w-72 shadow-xl">
                 <div className="flex justify-between items-center mb-4 border-b pb-2">
                    <h3 className="text-sm font-bold flex items-center text-gray-800"><Palette size={16} className="mr-2"/> {title || 'Select Color'}</h3>
                    <button onClick={onClose} className="text-gray-500 hover:text-gray-700"><X size={16} /></button>
                 </div>
                 <div className="mb-6">
                     <ColorPicker color={color} onChange={setColor} />
                 </div>
                 <div className="flex justify-end space-x-2">
                     <button onClick={onClose} className="px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100 rounded border">Cancel</button>
                     <button onClick={() => { onSelect(color); onClose(); }} className="px-3 py-1.5 text-xs bg-blue-600 text-white rounded hover:bg-blue-700">Apply</button>
                 </div>
            </div>
        </div>
    );
};