import React, { useState, useEffect } from 'react';

interface ColorPickerProps {
    label?: string;
    color: string;
    onChange: (color: string) => void;
    inputPlaceholder?: string;
}

export const ColorPicker: React.FC<ColorPickerProps> = ({ label, color, onChange, inputPlaceholder = '#RRGGBB' }) => {
    const [textValue, setTextValue] = useState(color);

    useEffect(() => {
        setTextValue(color);
    }, [color]);

    const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        setTextValue(val);
        // Valid Hex (with or without #)
        if (/^#[0-9A-F]{6}$/i.test(val)) {
            onChange(val);
        } else if (/^[0-9A-F]{6}$/i.test(val)) {
             onChange('#' + val);
        }
    };

    const handleBlur = () => {
        if (!/^#?[0-9A-F]{6}$/i.test(textValue)) {
            setTextValue(color);
        } else {
             let val = textValue;
             if (!val.startsWith('#')) val = '#' + val;
             if (val !== color) onChange(val);
             setTextValue(val);
        }
    };

    return (
        <div className="flex flex-col w-full">
            {label && <span className="text-[10px] text-gray-500 block mb-0.5">{label}</span>}
            <div className="flex items-center space-x-1 border border-gray-300 rounded p-1 bg-white">
                <input 
                    type="color" 
                    aria-label={label ? `${label} picker` : 'Color picker'}
                    value={color.length === 7 ? color : '#000000'} 
                    onChange={e => {
                        const val = e.target.value;
                        setTextValue(val);
                        onChange(val);
                    }} 
                    className="w-6 h-6 border rounded cursor-pointer p-0 bg-transparent flex-shrink-0" 
                />
                <input 
                    type="text" 
                    aria-label={label ? `${label} hex` : 'Color hex'}
                    value={textValue} 
                    onChange={handleTextChange} 
                    onBlur={handleBlur}
                    className="flex-1 min-w-0 text-xs border-none outline-none uppercase font-mono h-6 text-gray-700 bg-transparent"
                    placeholder={inputPlaceholder}
                    maxLength={7}
                />
            </div>
        </div>
    );
};
