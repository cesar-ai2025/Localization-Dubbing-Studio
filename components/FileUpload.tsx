import React, { useCallback } from 'react';
import { Upload, FileVideo, Music } from 'lucide-react';
import { ProjectFile } from '../types';

interface FileUploadProps {
  onFileSelect: (file: ProjectFile) => void;
}

const FileUpload: React.FC<FileUploadProps> = ({ onFileSelect }) => {
  const handleFileChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      processFile(file);
    }
  }, [onFileSelect]);

  const processFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      // Extract base64 data (remove data:video/mp4;base64, prefix)
      const base64Data = result.split(',')[1];
      
      onFileSelect({
        name: file.name,
        type: file.type.startsWith('audio') ? 'audio' : 'video',
        url: URL.createObjectURL(file),
        data: base64Data,
        mimeType: file.type
      });
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  return (
    <div 
      className="border-2 border-dashed border-slate-700 rounded-xl p-12 flex flex-col items-center justify-center text-center cursor-pointer hover:border-indigo-500 hover:bg-slate-800/50 transition-all group"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      onClick={() => document.getElementById('fileInput')?.click()}
    >
      <input 
        type="file" 
        id="fileInput" 
        className="hidden" 
        accept="video/*,audio/*"
        onChange={handleFileChange}
      />
      <div className="w-16 h-16 bg-slate-800 rounded-full flex items-center justify-center mb-4 group-hover:bg-indigo-500/20 transition-colors">
        <Upload className="w-8 h-8 text-indigo-400" />
      </div>
      <h3 className="text-xl font-semibold text-white mb-2">Upload Video or Audio</h3>
      <p className="text-slate-400 mb-6 max-w-sm">
        Drag and drop your media file here, or click to browse. Supports MP4, MOV, MP3, WAV.
      </p>
      <div className="flex gap-4 text-sm text-slate-500">
        <span className="flex items-center gap-1"><FileVideo className="w-4 h-4" /> Video</span>
        <span className="flex items-center gap-1"><Music className="w-4 h-4" /> Audio</span>
      </div>
    </div>
  );
};

export default FileUpload;