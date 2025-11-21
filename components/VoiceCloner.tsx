
import React, { useState } from 'react';
import { Mic, Upload, X, Check, Loader2 } from 'lucide-react';
import { CustomVoice } from '../types';

interface VoiceClonerProps {
  onClose: () => void;
  onVoiceCreated: (voice: CustomVoice) => void;
}

const VoiceCloner: React.FC<VoiceClonerProps> = ({ onClose, onVoiceCreated }) => {
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !name.trim()) return;

    setIsProcessing(true);

    // Convert file to base64
    const reader = new FileReader();
    reader.onload = async (event) => {
      const result = event.target?.result as string;
      const base64Data = result.split(',')[1];
      
      // In a real app, you might send this to a backend to train a model.
      // Here, we store the reference audio to use as a multimodal prompt.
      
      // Simulate "Processing/Training" time for UX
      await new Promise(resolve => setTimeout(resolve, 1500));

      const newVoice: CustomVoice = {
        id: `custom-${Date.now()}`,
        name: name.trim(),
        base64Audio: base64Data,
        mimeType: file.type
      };

      onVoiceCreated(newVoice);
      setIsProcessing(false);
      onClose();
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-6 shadow-2xl relative">
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-500 hover:text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold text-white flex items-center gap-2 mb-6">
          <Mic className="w-6 h-6 text-purple-500" />
          Create Custom Voice
        </h2>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-slate-400 mb-2">Voice Name</label>
            <input 
              type="text" 
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Narrator John"
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-400 mb-2">Reference Audio (15-30s recommended)</label>
            <div className="relative group cursor-pointer">
              <input 
                type="file" 
                accept="audio/*"
                onChange={handleFileChange}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                required
              />
              <div className={`border-2 border-dashed rounded-lg p-6 flex flex-col items-center justify-center transition-all ${file ? 'border-purple-500 bg-purple-500/10' : 'border-slate-700 hover:border-purple-500 hover:bg-slate-800'}`}>
                {file ? (
                  <>
                    <Check className="w-8 h-8 text-purple-500 mb-2" />
                    <p className="text-sm text-white font-medium truncate max-w-[200px]">{file.name}</p>
                    <p className="text-xs text-purple-400 mt-1">Ready to clone</p>
                  </>
                ) : (
                  <>
                    <Upload className="w-8 h-8 text-slate-500 group-hover:text-purple-400 mb-2" />
                    <p className="text-sm text-slate-300">Click to upload audio sample</p>
                    <p className="text-xs text-slate-500 mt-1">MP3, WAV supported</p>
                  </>
                )}
              </div>
            </div>
          </div>

          <button 
            type="submit"
            disabled={isProcessing || !file || !name}
            className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold py-3 rounded-lg flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Cloning Voice Model...
              </>
            ) : (
              <>
                <Mic className="w-5 h-5" />
                Generate Voice Model
              </>
            )}
          </button>
        </form>

        <p className="text-xs text-slate-500 mt-4 text-center">
          This creates a multimodal reference. The AI will mimic the tone and style of the uploaded sample.
        </p>
      </div>
    </div>
  );
};

export default VoiceCloner;
