import React, { useState } from 'react';
import FileUpload from './components/FileUpload';
import DubbingStudio from './components/DubbingStudio';
import { ProjectFile } from './types';
import { Sparkles } from 'lucide-react';

function App() {
  const [currentFile, setCurrentFile] = useState<ProjectFile | null>(null);

  return (
    <div className="min-h-screen bg-slate-950 text-white selection:bg-indigo-500/30">
      {!currentFile ? (
        // Landing / Upload Screen
        <div className="container mx-auto px-4 h-screen flex flex-col">
          <header className="h-20 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <span className="font-bold text-xl tracking-tight">Gemini Studio</span>
            </div>
            <a href="#" className="text-sm text-slate-400 hover:text-white transition-colors">Documentation</a>
          </header>

          <main className="flex-1 flex flex-col items-center justify-center max-w-4xl mx-auto w-full pb-20">
            <div className="text-center mb-12 space-y-4">
              <h1 className="text-5xl md:text-6xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white via-slate-200 to-slate-500 pb-2">
                AI Dubbing & Localization
              </h1>
              <p className="text-lg text-slate-400 max-w-2xl mx-auto">
                Translate and dub your video content across 29+ languages instantly using the power of Google Gemini 2.5. Preserve emotion, timing, and tone.
              </p>
            </div>

            <div className="w-full max-w-2xl">
              <FileUpload onFileSelect={setCurrentFile} />
            </div>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-8 text-center">
               <div className="p-4 rounded-2xl bg-slate-900/50 border border-slate-800">
                  <div className="text-indigo-400 font-bold mb-2">29 Languages</div>
                  <div className="text-sm text-slate-500">Instant translation with cultural nuance preservation.</div>
               </div>
               <div className="p-4 rounded-2xl bg-slate-900/50 border border-slate-800">
                  <div className="text-purple-400 font-bold mb-2">Multi-Speaker</div>
                  <div className="text-sm text-slate-500">Detects and assigns distinct voices to different speakers.</div>
               </div>
               <div className="p-4 rounded-2xl bg-slate-900/50 border border-slate-800">
                  <div className="text-blue-400 font-bold mb-2">Editor Studio</div>
                  <div className="text-sm text-slate-500">Fine-tune scripts and timing in a professional timeline.</div>
               </div>
            </div>
          </main>
        </div>
      ) : (
        // Studio Screen
        <DubbingStudio 
          file={currentFile} 
          onBack={() => setCurrentFile(null)} 
        />
      )}
    </div>
  );
}

export default App;