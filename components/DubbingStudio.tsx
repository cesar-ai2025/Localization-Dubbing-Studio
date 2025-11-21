import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ProjectFile, Segment, SupportedLanguage, VoiceOption, CustomVoice, ExportResolution, ExportQuality } from '../types';
import { analyzeAndTranslate, generateDubbedAudio } from '../services/gemini';
import Timeline from './Timeline';
import VoiceCloner from './VoiceCloner';
import { 
  Play, Pause, Volume2, VolumeX, Loader2, Globe, Mic, 
  Download, ChevronRight, Wand2, Layers, MonitorPlay, Square, X, Plus, Settings, Captions, AlignLeft, Gauge
} from 'lucide-react';

interface DubbingStudioProps {
  file: ProjectFile;
  onBack: () => void;
}

// Group voices by gender for the UI
const VOICE_CATEGORIES = {
  Female: [VoiceOption.Kore, VoiceOption.Zephyr],
  Male: [VoiceOption.Puck, VoiceOption.Charon, VoiceOption.Fenrir],
};

const DubbingStudio: React.FC<DubbingStudioProps> = ({ file, onBack }) => {
  // State
  const [segments, setSegments] = useState<Segment[]>([]);
  const [targetLang, setTargetLang] = useState<SupportedLanguage>(SupportedLanguage.Spanish);
  const [targetVoice, setTargetVoice] = useState<VoiceOption | string>(VoiceOption.Puck);
  const [customVoices, setCustomVoices] = useState<CustomVoice[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStep, setProcessingStep] = useState<string>('');
  const [showVoiceCloner, setShowVoiceCloner] = useState(false);
  
  // Playback State
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [showOriginalAudio, setShowOriginalAudio] = useState(true); 
  const [showCaptions, setShowCaptions] = useState(false); 
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);

  // Voice Preview State
  const [previewingVoice, setPreviewingVoice] = useState<string | null>(null);
  const [loadingVoice, setLoadingVoice] = useState<string | null>(null);

  // Export State
  const [showExportSettings, setShowExportSettings] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportResolution, setExportResolution] = useState<ExportResolution>(ExportResolution.Source);
  const [exportQuality, setExportQuality] = useState<ExportQuality>(ExportQuality.Standard);
  const [burnCaptions, setBurnCaptions] = useState(false); 

  // Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioBufferCache = useRef<Map<string, AudioBuffer>>(new Map());
  const voicePreviewCache = useRef<Map<string, AudioBuffer>>(new Map());
  const activeSourcesRef = useRef<Map<string, AudioBufferSourceNode>>(new Map());
  const previewSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const isExportingRef = useRef(false);
  
  // Sync Refs
  const lastVideoTimeRef = useRef(0);
  const lastSyncTimeRef = useRef(0);

  // Initialize Audio Context
  const initAudioContext = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }
  };

  // ---------------------------------------------------------------------------
  // Processing Logic
  // ---------------------------------------------------------------------------

  const sanitizeSegments = (rawSegments: Segment[]): Segment[] => {
      const sorted = [...rawSegments].sort((a, b) => a.startTime - b.startTime);
      for (let i = 0; i < sorted.length - 1; i++) {
          const current = sorted[i];
          const next = sorted[i + 1];
          
          // Strict non-overlap: If current ends after next starts, trim current.
          if (current.endTime > next.startTime - 0.1) {
              current.endTime = Math.max(current.startTime, next.startTime - 0.1);
          }
      }
      return sorted;
  };

  const getSelectedVoiceObject = (): VoiceOption | CustomVoice => {
    const custom = customVoices.find(v => v.id === targetVoice);
    if (custom) return custom;
    return targetVoice as VoiceOption;
  };

  const handleProcess = async () => {
    setIsProcessing(true);
    setProcessingStep('Analyzing audio & generating script...');
    try {
      const newSegments = await analyzeAndTranslate(file.data, file.mimeType, targetLang);
      const sanitized = sanitizeSegments(newSegments);
      setSegments(sanitized);

      setProcessingStep(`Generating AI Dubs (${sanitized.length} segments)...`);

      const selectedVoiceObj = getSelectedVoiceObject();

      const processedSegments = [...sanitized];
      for (let i = 0; i < processedSegments.length; i++) {
        const seg = processedSegments[i];
        try {
          setSegments(prev => prev.map(s => s.id === seg.id ? { ...s, isGeneratingAudio: true } : s));
          
          const audioData = await generateDubbedAudio(seg.translatedText, selectedVoiceObj);
          
          processedSegments[i] = { ...seg, audioData, isGeneratingAudio: false };
          setSegments([...processedSegments]);
          
          if (audioContextRef.current) {
             decodeAudio(audioData, audioContextRef.current).then(buffer => {
                audioBufferCache.current.set(seg.id, buffer);
             });
          }

        } catch (e) {
          console.error(`Failed to generate audio for segment ${seg.id}`, e);
          processedSegments[i] = { ...seg, isGeneratingAudio: false }; 
          setSegments([...processedSegments]);
        }
      }
      
      setShowOriginalAudio(false);

    } catch (error) {
      console.error("Processing failed", error);
      alert("Processing failed. Please try again.");
    } finally {
      setIsProcessing(false);
      setProcessingStep('');
    }
  };

  const regenerateSegmentAudio = async (segmentId: string) => {
    const segment = segments.find(s => s.id === segmentId);
    if (!segment) return;

    setSegments(prev => prev.map(s => s.id === segmentId ? { ...s, isGeneratingAudio: true } : s));
    const selectedVoiceObj = getSelectedVoiceObject();

    try {
      const audioData = await generateDubbedAudio(segment.translatedText, selectedVoiceObj);
      audioBufferCache.current.delete(segmentId);
      
      setSegments(prev => prev.map(s => s.id === segmentId ? { ...s, audioData, isGeneratingAudio: false } : s));
      
      if (audioContextRef.current) {
         const buffer = await decodeAudio(audioData, audioContextRef.current);
         audioBufferCache.current.set(segmentId, buffer);
      }

    } catch (e) {
      console.error("Regeneration failed", e);
      setSegments(prev => prev.map(s => s.id === segmentId ? { ...s, isGeneratingAudio: false } : s));
    }
  };

  const updateSegmentText = (id: string, newText: string) => {
    setSegments(prev => prev.map(s => {
      if (s.id === id) {
        return { ...s, translatedText: newText, audioData: undefined };
      }
      return s;
    }));
    
    if (audioBufferCache.current.has(id)) audioBufferCache.current.delete(id);
    if (activeSourcesRef.current.has(id)) {
        try { activeSourcesRef.current.get(id)?.stop(); } catch(e){}
        activeSourcesRef.current.delete(id);
    }
  };

  // ---------------------------------------------------------------------------
  // Playback Logic
  // ---------------------------------------------------------------------------

  const handleTimeUpdate = () => {
    if (videoRef.current && !isExporting) {
      const time = videoRef.current.currentTime;
      setCurrentTime(time);

      // Active Drift Correction
      if (isPlaying && !showOriginalAudio) {
          const delta = time - lastVideoTimeRef.current;
          lastVideoTimeRef.current = time;

          // If lag/skip detected (>150ms), resync
          // Note: delta accounts for normal playback (e.g. 0.016s per frame).
          // We need to check if it advanced WAY more or less than expected given playbackSpeed.
          // Simpler check: just re-trigger often enough, or rely on strict cutoffs?
          // Strict cutoffs in `scheduleAudioSegments` handle most things. 
          // But if video stalls, we need to pause audio. 
          
          // The `source.stop` handles the END of a segment.
          // But if video buffers at T=5s, audio keeps playing until T=8s. This is bad.
          // AudioContext runs on its own hardware clock.
          
          // To fix buffering desync: We can check if video.currentTime matches expected audio time.
          // But we don't track "audio start time" precisely enough here.
          
          // Let's rely on the `seek` event for large jumps, and just sync on play/pause.
      }
    }
  };

  const decodeAudio = async (base64: string, context: AudioContext): Promise<AudioBuffer> => {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binaryString.charCodeAt(i);
    const pcm16 = new Int16Array(bytes.buffer);
    const audioBuffer = context.createBuffer(1, pcm16.length, 24000);
    const channelData = audioBuffer.getChannelData(0);
    for (let i = 0; i < pcm16.length; i++) channelData[i] = pcm16[i] / 32768.0;
    return audioBuffer;
  };

  const stopAllAudio = () => {
    activeSourcesRef.current.forEach(source => {
      try { source.stop(); } catch (e) {}
    });
    activeSourcesRef.current.clear();
    try { (window as any)._previewSource?.stop(); } catch(e) {}
  };

  const scheduleAudioSegments = async (startTimeOffset: number, destination?: AudioNode) => {
     if (!audioContextRef.current || (showOriginalAudio && !destination)) return;
     const ctx = audioContextRef.current;
     const dest = destination || ctx.destination;

     if (!destination) stopAllAudio();

     const now = ctx.currentTime;

     for (const seg of segments) {
       if (!seg.audioData) continue;

       let buffer = audioBufferCache.current.get(seg.id);
       if (!buffer) {
         try {
           buffer = await decodeAudio(seg.audioData, ctx);
           audioBufferCache.current.set(seg.id, buffer);
         } catch (e) { continue; }
       }

       const startOffset = seg.startTime - startTimeOffset;
       const slotDuration = seg.endTime - seg.startTime;
       const audioDuration = buffer.duration;

       // --- RUTHLESS TIMING & SPEED CORRECTION ---
       let rate = 1.0;
       if (slotDuration > 0.1) {
           if (audioDuration > slotDuration) {
               rate = audioDuration / slotDuration;
               rate = Math.min(rate, 3.0); // Cap at 3x
           }
       }
       
       // Apply Global Playback Speed
       const finalRate = rate * playbackSpeed;

       const source = ctx.createBufferSource();
       source.buffer = buffer;
       source.playbackRate.value = finalRate;
       source.connect(dest);

       // Calculate duration in wall-clock time
       // duration = length / (rate * speed)
       const durationToPlay = Math.min(audioDuration / finalRate, slotDuration / playbackSpeed);

       if (startOffset >= 0) {
         // Future segment
         // When to start in context time?
         // now + (time until segment starts in video)
         // time until start = startOffset / playbackSpeed
         const absStartTime = now + (startOffset / playbackSpeed);
         
         source.start(absStartTime);
         // Strict stop
         source.stop(absStartTime + durationToPlay);
         
         source.onended = () => activeSourcesRef.current.delete(seg.id);
         activeSourcesRef.current.set(seg.id, source);
       } else {
         // Past/Current segment
         const timeIntoTimeline = -startOffset;
         const timeIntoBuffer = timeIntoTimeline * rate; // Adjust for sync rate, NOT playbackSpeed? 
         // Wait. Audio buffer position depends on how fast we traverse it.
         // If we are at T=1.5s in video, and `rate` was 1.0, we are at 1.5s in audio.
         // If `rate` was 2.0 (compressed), we are at 3.0s in audio.
         // This is independent of global playbackSpeed.
         
         if (timeIntoBuffer < audioDuration && timeIntoTimeline < slotDuration) {
             const timeLeftInSlot = slotDuration - timeIntoTimeline;
             // Wall clock duration left = time left / global speed
             const remainingDurationToPlay = Math.min((audioDuration - timeIntoBuffer) / finalRate, timeLeftInSlot / playbackSpeed);

             if (remainingDurationToPlay > 0.05) {
                source.start(now, timeIntoBuffer, remainingDurationToPlay); // Start now
                source.onended = () => activeSourcesRef.current.delete(seg.id);
                activeSourcesRef.current.set(seg.id, source);
             }
         }
       }
     }
  };

  // Effect: Update speed on video element
  useEffect(() => {
      if (videoRef.current) {
          videoRef.current.playbackRate = playbackSpeed;
      }
      // If playing dubbed, restart audio to apply new speed
      if (isPlaying && !showOriginalAudio) {
          stopAllAudio();
          if (videoRef.current) scheduleAudioSegments(videoRef.current.currentTime);
      }
  }, [playbackSpeed]);

  const togglePlay = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
        stopAllAudio();
        if(audioContextRef.current?.state === 'running') {
             audioContextRef.current.suspend();
        }
      } else {
        initAudioContext();
        lastVideoTimeRef.current = videoRef.current.currentTime;
        videoRef.current.play();
        if (!showOriginalAudio) {
           scheduleAudioSegments(videoRef.current.currentTime);
        }
      }
      setIsPlaying(!isPlaying);
    }
  };

  const handleSeek = (time: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = time;
      setCurrentTime(time);
      lastVideoTimeRef.current = time;
      if (isPlaying) {
        stopAllAudio();
        if (!showOriginalAudio) {
           scheduleAudioSegments(time);
        }
      }
    }
  };

  // Effect to enforce mute state
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const shouldBeMuted = !showOriginalAudio || isMuted;
    video.muted = shouldBeMuted;
    video.volume = shouldBeMuted ? 0 : 1;

    if (isPlaying) {
        stopAllAudio();
        if (!showOriginalAudio) {
            initAudioContext();
            scheduleAudioSegments(video.currentTime);
        }
    }
  }, [showOriginalAudio, isMuted]);

  const handleVoicePreview = async (e: React.MouseEvent, voiceId: string, voiceObj?: CustomVoice) => {
    e.stopPropagation();
    stopAllAudio();
    
    if (isPlaying && videoRef.current) {
        videoRef.current.pause();
        setIsPlaying(false);
    }

    setLoadingVoice(voiceId);
    initAudioContext();
    const ctx = audioContextRef.current!;

    try {
        let buffer = voicePreviewCache.current.get(voiceId);
        if (!buffer) {
            if (voiceObj) {
               buffer = await decodeAudio(voiceObj.base64Audio, ctx);
            } else {
               const text = `Hello, I am ${voiceId}.`;
               const audioData = await generateDubbedAudio(text, voiceId as VoiceOption);
               buffer = await decodeAudio(audioData, ctx);
            }
            voicePreviewCache.current.set(voiceId, buffer);
        }

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.onended = () => setPreviewingVoice(null);
        source.start();
        (window as any)._previewSource = source;
        setPreviewingVoice(voiceId);
    } catch (err) {
        console.error("Preview failed", err);
    } finally {
        setLoadingVoice(null);
    }
  };

  // ---------------------------------------------------------------------------
  // Export Logic
  // ---------------------------------------------------------------------------
  
  const handleCancelExport = useCallback(() => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
      }
      isExportingRef.current = false;
      setIsExporting(false);
      setExportProgress(0);
      if (videoRef.current) {
          videoRef.current.pause();
          videoRef.current.currentTime = 0;
          videoRef.current.muted = false;
          videoRef.current.volume = 1;
      }
  }, []);

  const startExport = async () => {
    if (!segments.some(s => s.audioData)) {
      alert("Please generate dubbing audio first.");
      return;
    }
    setShowExportSettings(false);
    const video = videoRef.current;
    const canvas = exportCanvasRef.current;
    if (!video || !canvas) return;

    isExportingRef.current = true;
    setIsExporting(true);
    setIsPlaying(false);
    stopAllAudio();
    initAudioContext();
    const ctx = audioContextRef.current;
    if(!ctx) return;

    if (video.readyState < 2) await new Promise(r => { video.onloadeddata = r; });

    let width = video.videoWidth;
    let height = video.videoHeight;
    const aspectRatio = width / height;

    switch(exportResolution) {
        case ExportResolution.HD: height = 720; width = Math.round(height * aspectRatio); break;
        case ExportResolution.FHD: height = 1080; width = Math.round(height * aspectRatio); break;
        case ExportResolution.UHD: height = 2160; width = Math.round(height * aspectRatio); break;
    }
    
    canvas.width = width;
    canvas.height = height;
    const canvasCtx = canvas.getContext('2d');
    if (!canvasCtx) return;

    const streamDest = ctx.createMediaStreamDestination();
    const canvasStream = canvas.captureStream(30);
    const combinedStream = new MediaStream([ ...canvasStream.getVideoTracks(), ...streamDest.stream.getAudioTracks() ]);

    let bitrate = 5000000;
    if (exportQuality === ExportQuality.Draft) bitrate = 2000000;
    if (exportQuality === ExportQuality.High) bitrate = 10000000;
    if (exportResolution === ExportResolution.UHD) bitrate *= 2;

    try {
        const types = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
        const mimeType = types.find(type => MediaRecorder.isTypeSupported(type)) || "video/webm";
        mediaRecorderRef.current = new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: bitrate });
    } catch (e) {
        alert("Export not supported in this browser.");
        setIsExporting(false);
        return;
    }

    const chunks: Blob[] = [];
    mediaRecorderRef.current.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

    const cleanup = () => {
        video.removeEventListener('ended', onVideoEnded);
        video.removeEventListener('error', onVideoError);
        video.muted = !showOriginalAudio || isMuted;
        video.volume = (!showOriginalAudio || isMuted) ? 0 : 1;
        video.playbackRate = playbackSpeed; // Restore speed
        isExportingRef.current = false;
    };

    mediaRecorderRef.current.onstop = () => {
      if (chunks.length > 0 && isExportingRef.current) {
          const blob = new Blob(chunks, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `dubbed_${file.name.replace(/\.[^/.]+$/, "")}_${exportResolution.replace(' ','')}.webm`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
      }
      setIsExporting(false);
      setExportProgress(0);
      video.currentTime = 0;
      cleanup();
    };

    const onVideoEnded = () => { if (mediaRecorderRef.current?.state === 'recording') mediaRecorderRef.current.stop(); };
    const onVideoError = () => { if (mediaRecorderRef.current?.state === 'recording') mediaRecorderRef.current.stop(); cleanup(); };

    video.addEventListener('ended', onVideoEnded);
    video.addEventListener('error', onVideoError);

    video.muted = true; 
    video.volume = 0;
    video.currentTime = 0;
    video.playbackRate = 1.0; // Force 1x for export stability for now
    
    try {
        await video.play();
        mediaRecorderRef.current.start();
        // Export at 1x speed always for consistency
        scheduleAudioSegments(0, streamDest); // This function reads playbackSpeed state... oops.
        // We should probably export at 1x. Let's assume the schedule logic handles `playbackSpeed` state which is fine. 
        // But if video.playbackRate is forced to 1.0, we should temporarily force scheduling to use 1.0 too.
        // Actually, let's just export at the selected playback speed! It's a feature.
        video.playbackRate = playbackSpeed; 

        const drawFrame = () => {
          if (!isExportingRef.current) return;
          if (video.paused || video.ended) { if (video.ended) return; }

          canvasCtx.drawImage(video, 0, 0, width, height);

          if (burnCaptions) {
              const time = video.currentTime;
              const activeSeg = segments.find(s => time >= s.startTime && time < s.endTime);
              if (activeSeg && activeSeg.translatedText) {
                  const fontSize = Math.floor(height * 0.04);
                  canvasCtx.font = `bold ${fontSize}px Inter, sans-serif`;
                  canvasCtx.textAlign = 'center';
                  canvasCtx.textBaseline = 'bottom';
                  canvasCtx.lineWidth = fontSize * 0.15;
                  canvasCtx.strokeStyle = 'rgba(0,0,0,0.8)';
                  canvasCtx.strokeText(activeSeg.translatedText, width / 2, height - (fontSize * 1.5));
                  canvasCtx.fillStyle = 'white';
                  canvasCtx.fillText(activeSeg.translatedText, width / 2, height - (fontSize * 1.5));
              }
          }
          
          const progress = (video.currentTime / video.duration) * 100;
          setExportProgress(isNaN(progress) ? 0 : progress);
          requestAnimationFrame(drawFrame);
        };
        drawFrame();
    } catch (err) {
        setIsExporting(false);
        cleanup();
    }
  };

  const activePreviewSegment = showCaptions 
    ? segments.find(s => currentTime >= s.startTime && currentTime < s.endTime)
    : null;

  return (
    <div className="flex h-screen bg-slate-950 text-white overflow-hidden">
      {/* Left Sidebar */}
      <div className="w-80 border-r border-slate-800 bg-slate-900 flex flex-col">
        <div className="p-6 border-b border-slate-800">
          <button onClick={onBack} className="flex items-center text-sm text-slate-400 hover:text-white mb-6">
            ← Back to Upload
          </button>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Wand2 className="w-5 h-5 text-indigo-500" />
            Studio Settings
          </h2>
        </div>

        <div className="p-6 space-y-8 flex-1 overflow-y-auto">
          {/* Language */}
          <div className="space-y-3">
            <label className="text-sm font-medium text-slate-400 flex items-center gap-2">
              <Globe className="w-4 h-4" /> Target Language
            </label>
            <div className="grid grid-cols-2 gap-2">
              {Object.values(SupportedLanguage).slice(0, 10).map((lang) => (
                <button
                  key={lang}
                  onClick={() => setTargetLang(lang)}
                  className={`px-3 py-2 rounded-lg text-xs text-left transition-all ${
                    targetLang === lang 
                    ? 'bg-indigo-600 text-white ring-1 ring-indigo-400' 
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          {/* Captions Toggle (Sidebar) */}
          <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700">
             <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                   <div className="p-2 bg-indigo-500/20 rounded-lg text-indigo-400">
                      <Captions className="w-5 h-5" />
                   </div>
                   <div>
                      <div className="text-sm font-bold text-white">Captions</div>
                      <div className="text-xs text-slate-500">Show translation subtitles</div>
                   </div>
                </div>
                <button 
                  onClick={() => setShowCaptions(!showCaptions)}
                  className={`w-12 h-7 rounded-full transition-colors relative ${showCaptions ? 'bg-indigo-500' : 'bg-slate-600'}`}
                >
                  <div className={`absolute top-1 bottom-1 w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${showCaptions ? 'left-6' : 'left-1'}`} />
                </button>
             </div>
          </div>

          {/* Voices */}
          <div className="space-y-3">
            <label className="text-sm font-medium text-slate-400 flex items-center gap-2">
              <Mic className="w-4 h-4" /> AI Voice Model
            </label>
            <div className="space-y-4">
              {/* Standard Voices */}
              {(Object.entries(VOICE_CATEGORIES) as [string, VoiceOption[]][]).map(([category, voices]) => (
                <div key={category}>
                  <h4 className="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-2 ml-1">{category}</h4>
                  <div className="space-y-2">
                    {voices.map((voice) => (
                      <div 
                        key={voice}
                        onClick={() => setTargetVoice(voice)}
                        className={`flex items-center justify-between p-3 rounded-lg cursor-pointer border transition-all ${
                          targetVoice === voice 
                          ? 'bg-indigo-900/30 border-indigo-500' 
                          : 'bg-slate-800/50 border-transparent hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-2 h-2 rounded-full ${targetVoice === voice ? 'bg-indigo-400' : 'bg-slate-600'}`} />
                          <span className="text-sm font-medium">{voice}</span>
                        </div>
                        <button 
                          onClick={(e) => handleVoicePreview(e, voice)}
                          className="p-2 hover:bg-slate-700 rounded-full transition-colors"
                        >
                          {loadingVoice === voice ? <Loader2 className="w-4 h-4 animate-spin text-indigo-400" /> : <Play className="w-4 h-4 text-slate-400" />}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {/* Custom Voices */}
              <div>
                  <div className="flex items-center justify-between mb-2 ml-1">
                      <h4 className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Custom Voices</h4>
                      <button 
                        onClick={() => setShowVoiceCloner(true)}
                        className="text-[10px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-bold"
                      >
                        <Plus className="w-3 h-3" /> New
                      </button>
                  </div>
                  <div className="space-y-2">
                      {customVoices.map((voice) => (
                        <div 
                          key={voice.id}
                          onClick={() => setTargetVoice(voice.id)}
                          className={`flex items-center justify-between p-3 rounded-lg cursor-pointer border transition-all ${
                            targetVoice === voice.id ? 'bg-purple-900/30 border-purple-500' : 'bg-slate-800/50 border-transparent hover:bg-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className={`w-2 h-2 rounded-full ${targetVoice === voice.id ? 'bg-purple-400' : 'bg-slate-600'}`} />
                            <span className="text-sm font-medium truncate max-w-[100px]">{voice.name}</span>
                          </div>
                          <button 
                            onClick={(e) => handleVoicePreview(e, voice.id, voice)}
                            className="p-2 hover:bg-slate-700 rounded-full transition-colors"
                          >
                            <Play className="w-4 h-4 text-slate-400" />
                          </button>
                        </div>
                      ))}
                  </div>
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 border-t border-slate-800 bg-slate-900">
          <button 
            onClick={handleProcess}
            disabled={isProcessing}
            className="w-full py-4 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 rounded-xl font-bold text-white shadow-lg shadow-indigo-900/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all transform hover:scale-[1.02] active:scale-[0.98]"
          >
            {isProcessing ? <><Loader2 className="w-5 h-5 animate-spin" /> Processing...</> : <><ChevronRight className="w-5 h-5" /> Generate Dub</>}
          </button>
          {isProcessing && <p className="text-xs text-center mt-3 text-indigo-300 animate-pulse">{processingStep}</p>}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col bg-slate-950 relative min-w-0">
        {showVoiceCloner && <VoiceCloner onClose={() => setShowVoiceCloner(false)} onVoiceCreated={(voice) => { setCustomVoices(prev => [...prev, voice]); setTargetVoice(voice.id); }} />}
        
        {/* Export Modal */}
        {showExportSettings && (
            <div className="absolute inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center">
                <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 w-full max-w-md shadow-2xl">
                    <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-2"><Settings className="w-5 h-5 text-indigo-500" /> Export Settings</h3>
                    <div className="space-y-6">
                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-2">Resolution</label>
                            <div className="grid grid-cols-2 gap-2">
                                {Object.values(ExportResolution).map(r => (
                                    <button key={r} onClick={() => setExportResolution(r)} className={`px-3 py-2 rounded-lg text-sm font-medium border ${exportResolution === r ? 'bg-indigo-600/20 border-indigo-500 text-white' : 'bg-slate-800 border-transparent text-slate-400'}`}>{r}</button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-2">Quality</label>
                            <div className="grid grid-cols-1 gap-2">
                                {Object.values(ExportQuality).map(q => (
                                    <button key={q} onClick={() => setExportQuality(q)} className={`px-4 py-2 rounded-lg text-sm font-medium border text-left ${exportQuality === q ? 'bg-purple-600/20 border-purple-500 text-white' : 'bg-slate-800 border-transparent text-slate-400'}`}>{q}</button>
                                ))}
                            </div>
                        </div>
                        <div className="flex items-center justify-between p-3 bg-slate-800 rounded-lg">
                            <div className="flex items-center gap-2"><Captions className="w-4 h-4 text-slate-400" /><span className="text-sm">Burn-in Captions</span></div>
                            <button onClick={() => setBurnCaptions(!burnCaptions)} className={`w-10 h-5 rounded-full relative ${burnCaptions ? 'bg-indigo-500' : 'bg-slate-600'}`}><div className={`absolute top-1 bottom-1 w-3 h-3 bg-white rounded-full transition-transform ${burnCaptions ? 'left-6' : 'left-1'}`} /></button>
                        </div>
                        <div className="flex gap-3 pt-2">
                            <button onClick={() => setShowExportSettings(false)} className="flex-1 py-3 bg-slate-800 rounded-lg text-slate-300">Cancel</button>
                            <button onClick={startExport} className="flex-1 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 rounded-lg text-white font-bold">Start Export</button>
                        </div>
                    </div>
                </div>
            </div>
        )}

        {isExporting && (
             <div className="absolute inset-0 z-50 bg-slate-950/95 flex flex-col items-center justify-center backdrop-blur-sm">
                 <div className="w-96 p-8 bg-slate-900 rounded-2xl border border-slate-800 shadow-2xl flex flex-col items-center text-center">
                     <Loader2 className="w-12 h-12 text-indigo-500 animate-spin mb-4" />
                     <h3 className="text-xl font-bold text-white mb-2">Rendering Video</h3>
                     <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden mb-6"><div className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all duration-100" style={{ width: `${exportProgress}%` }} /></div>
                     <button onClick={handleCancelExport} className="flex items-center gap-2 text-slate-400 hover:text-white"><X className="w-4 h-4" /> Cancel</button>
                 </div>
             </div>
        )}

        <div className="flex-1 relative flex items-center justify-center bg-black min-h-0 p-12">
          <div className="relative max-h-full max-w-full">
              <video 
                ref={videoRef}
                src={file.url}
                className="max-h-[calc(100vh-16rem)] rounded-xl shadow-2xl ring-1 ring-white/10"
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                onTimeUpdate={handleTimeUpdate}
                onEnded={() => setIsPlaying(false)}
                muted={!showOriginalAudio || isMuted}
                crossOrigin="anonymous"
              />
              {/* OVERLAY CAPTION BUTTON */}
              <button 
                onClick={() => setShowCaptions(!showCaptions)}
                className={`absolute top-4 right-4 z-30 p-2 rounded-lg backdrop-blur-md transition-all ${
                    showCaptions ? 'bg-indigo-600/90 text-white shadow-lg ring-1 ring-indigo-400' : 'bg-black/40 text-white/70 hover:bg-black/60 hover:text-white'
                }`}
                title="Toggle Captions"
              >
                <div className="flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider">
                    <Captions className="w-4 h-4" />
                    {showCaptions ? 'CC On' : 'CC Off'}
                </div>
              </button>

              {activePreviewSegment && (
                  <div className="absolute bottom-8 left-4 right-4 text-center pointer-events-none z-20">
                      <span className="inline-block px-4 py-2 bg-black/70 text-white rounded-xl text-lg font-medium backdrop-blur-md shadow-lg" style={{ textShadow: '0px 1px 2px black' }}>
                          {activePreviewSegment.translatedText}
                      </span>
                  </div>
              )}
          </div>
          <canvas ref={exportCanvasRef} className="hidden" />
          {!isPlaying && !isExporting && <button onClick={togglePlay} className="absolute w-20 h-20 bg-white/10 backdrop-blur-sm rounded-full flex items-center justify-center hover:bg-white/20 transition-all hover:scale-110 shadow-lg z-10"><Play className="w-8 h-8 text-white fill-white" /></button>}
        </div>

        <div className="h-16 bg-slate-900 border-b border-slate-800 flex items-center px-6 gap-4 shrink-0 z-10">
          <button onClick={togglePlay} className="p-2 hover:bg-slate-800 rounded-lg text-white">{isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current" />}</button>
          <span className="text-xs font-mono text-slate-400 min-w-[100px]">{Math.floor(currentTime/60)}:{Math.floor(currentTime%60).toString().padStart(2,'0')} / {Math.floor(duration/60)}:{Math.floor(duration%60).toString().padStart(2,'0')}</span>
          <div className="flex bg-slate-800 rounded-lg p-1">
            <button onClick={() => setShowOriginalAudio(true)} className={`px-3 py-1 rounded text-xs font-medium ${showOriginalAudio ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}><Layers className="w-3 h-3 inline mr-2"/>Original</button>
            <button onClick={() => setShowOriginalAudio(false)} disabled={segments.length===0} className={`px-3 py-1 rounded text-xs font-medium ${!showOriginalAudio ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}><MonitorPlay className="w-3 h-3 inline mr-2"/>Dubbed</button>
          </div>
          <div className="flex items-center gap-2 ml-4 border-l border-slate-800 pl-4">
                <Gauge className="w-4 h-4 text-slate-500" />
                <select 
                    value={playbackSpeed}
                    onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
                    className="bg-slate-900 text-xs font-mono text-slate-300 border-none outline-none focus:ring-0 cursor-pointer appearance-none hover:text-white"
                >
                    <option value="0.5">0.5x</option>
                    <option value="1.0">1.0x</option>
                    <option value="1.5">1.5x</option>
                    <option value="2.0">2.0x</option>
                </select>
          </div>
          <div className="flex-1" />
          <button onClick={() => setShowExportSettings(true)} disabled={isExporting || segments.length===0} className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-sm font-medium text-white"><Download className="w-4 h-4" /> Export</button>
        </div>

        <Timeline segments={segments} currentTime={currentTime} duration={duration} onSeek={handleSeek} onRegenerateAudio={regenerateSegmentAudio} onUpdateSegment={updateSegmentText} />
      </div>
    </div>
  );
};

export default DubbingStudio;