import React from 'react';
import { Segment } from '../types';
import { Play, Pause, RefreshCw } from 'lucide-react';
import Waveform from './Waveform';

interface TimelineProps {
  segments: Segment[];
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
  onRegenerateAudio: (segmentId: string) => void;
  onUpdateSegment: (segmentId: string, newText: string) => void;
}

const Timeline: React.FC<TimelineProps> = ({ 
  segments, 
  currentTime, 
  duration,
  onSeek,
  onRegenerateAudio,
  onUpdateSegment
}) => {
  // Safe duration to prevent division by zero
  const safeDuration = duration || 1; 

  return (
    <div className="w-full bg-slate-900 border-t border-slate-800 p-4 h-80 overflow-y-auto flex flex-col">
      <div className="flex justify-between items-center mb-4 shrink-0">
        <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider">Timeline Editor</h3>
        <span className="text-xs text-slate-500 font-mono">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>
      </div>

      {/* Visual Track */}
      <div className="relative w-full h-12 bg-slate-800/50 rounded mb-6 cursor-pointer shrink-0 group"
           onClick={(e) => {
             const rect = e.currentTarget.getBoundingClientRect();
             const x = e.clientX - rect.left;
             const percentage = x / rect.width;
             onSeek(percentage * safeDuration);
           }}>
        {/* Playhead */}
        <div 
          className="absolute top-0 bottom-0 left-0 border-r-2 border-indigo-500 z-20 pointer-events-none transition-all duration-100 ease-linear"
          style={{ width: `${(currentTime / safeDuration) * 100}%` }}
        >
            <div className="absolute -right-1.5 -top-1 w-3 h-3 bg-indigo-500 rounded-full shadow-sm" />
        </div>
        
        {/* Segment Markers on Timeline Track */}
        {segments.map((seg) => {
           const left = (seg.startTime / safeDuration) * 100;
           const width = ((seg.endTime - seg.startTime) / safeDuration) * 100;
           const isActive = currentTime >= seg.startTime && currentTime < seg.endTime;
           return (
             <div 
                key={seg.id}
                className={`absolute top-1 bottom-1 border rounded text-[10px] flex items-center justify-center overflow-hidden px-1 transition-colors ${
                    isActive 
                    ? 'bg-indigo-600/80 border-indigo-400 text-white z-10' 
                    : 'bg-slate-700/60 border-slate-600 text-slate-400 hover:bg-slate-600'
                }`}
                style={{ left: `${left}%`, width: `${width}%` }}
                title={`${seg.speaker}: ${seg.translatedText}`}
             >
               <span className="truncate">{seg.translatedText}</span>
             </div>
           );
        })}
      </div>

      {/* Segment List */}
      <div className="space-y-2 flex-1 overflow-y-auto pr-2">
        {segments.map((seg) => {
          const isActive = currentTime >= seg.startTime && currentTime <= seg.endTime;
          return (
            <div 
              key={seg.id} 
              id={`segment-${seg.id}`}
              className={`flex flex-col gap-2 p-3 rounded-lg border transition-all ${
                isActive
                ? 'bg-indigo-900/10 border-indigo-500/50 ring-1 ring-indigo-500/20' 
                : 'bg-slate-800/30 border-slate-700/50 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center gap-3">
                <div 
                  className="w-20 text-[10px] font-mono text-slate-500 shrink-0 cursor-pointer hover:text-indigo-400 tabular-nums"
                  onClick={() => onSeek(seg.startTime)}
                >
                  {formatTime(seg.startTime)}
                  <br/>
                  {formatTime(seg.endTime)}
                </div>
                
                <div className="shrink-0">
                   <span className="text-[10px] font-bold text-indigo-300 bg-indigo-500/10 px-2 py-1 rounded uppercase tracking-wide">
                     {seg.speaker}
                   </span>
                </div>

                <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <p className="text-xs text-slate-500 italic line-clamp-2 pt-1" title={seg.originalText}>"{seg.originalText}"</p>
                  <div className="flex flex-col gap-2">
                      <textarea 
                        className="text-sm text-slate-200 bg-slate-900/50 border border-slate-700 rounded p-2 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none resize-none transition-all w-full"
                        rows={2}
                        value={seg.translatedText}
                        onChange={(e) => onUpdateSegment(seg.id, e.target.value)}
                      />
                      {/* Waveform Visualization */}
                      {seg.audioData && (
                          <div className="h-8 w-full bg-slate-900/30 rounded overflow-hidden border border-slate-800/50 flex items-center">
                              <Waveform audioData={seg.audioData} color={isActive ? '#818cf8' : '#475569'} />
                          </div>
                      )}
                  </div>
                </div>

                <div className="shrink-0 flex flex-col items-center gap-2">
                  <button 
                    onClick={() => onRegenerateAudio(seg.id)}
                    disabled={seg.isGeneratingAudio}
                    className={`p-2 rounded-full hover:bg-slate-700 transition-colors ${seg.audioData ? 'text-slate-400 hover:text-white' : 'text-amber-400 animate-pulse'}`}
                    title={seg.audioData ? "Regenerate Dub" : "Audio missing - Regenerate"}
                  >
                    {seg.isGeneratingAudio ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const formatTime = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 10);
  return `${m}:${s.toString().padStart(2, '0')}.${ms}`;
};

export default Timeline;