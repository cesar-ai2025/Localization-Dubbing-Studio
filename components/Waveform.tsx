import React, { useEffect, useRef } from 'react';

interface WaveformProps {
  audioData?: string; // Base64 encoded audio
  color?: string;
}

const Waveform: React.FC<WaveformProps> = ({ audioData, color = '#818cf8' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!audioData || !canvasRef.current) return;

    const draw = async () => {
      const canvas = canvasRef.current!;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Decode base64 to array buffer
      const binaryString = atob(audioData);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = binaryString.charCodeAt(i);
      
      // Create Int16 view (assuming 16-bit PCM from Gemini)
      const pcmData = new Int16Array(bytes.buffer);
      
      // We need to downsample to fit canvas width
      const width = canvas.width;
      const height = canvas.height;
      const step = Math.ceil(pcmData.length / width);
      const amp = height / 2;

      ctx.clearRect(0, 0, width, height);
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;

      for (let i = 0; i < width; i++) {
        let min = 1.0;
        let max = -1.0;
        
        for (let j = 0; j < step; j++) {
          const datum = pcmData[(i * step) + j] / 32768.0; // Normalize 16-bit to -1..1
          if (datum < min) min = datum;
          if (datum > max) max = datum;
        }
        
        // Draw vertical line for this pixel column
        ctx.moveTo(i, (1 + min) * amp);
        ctx.lineTo(i, (1 + max) * amp);
      }
      
      ctx.stroke();
    };

    draw();
  }, [audioData, color]);

  return (
    <canvas 
      ref={canvasRef} 
      width={200} 
      height={40} 
      className="w-full h-10 opacity-80"
    />
  );
};

export default Waveform;