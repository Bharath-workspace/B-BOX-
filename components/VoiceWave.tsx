
import React, { useEffect, useRef } from 'react';

interface VoiceWaveProps {
  isListening: boolean;
  theme: 'light' | 'dark';
}

const VoiceWave: React.FC<VoiceWaveProps> = ({ isListening, theme }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationRef = useRef<number>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (isListening) {
      startAudio();
    } else {
      stopAudio();
    }

    return () => stopAudio();
  }, [isListening]);

  const startAudio = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioContextRef.current = audioContext;
      
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;
      
      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);
      
      draw();
    } catch (err) {
      // Quiet handled error
    }
  };

  const stopAudio = () => {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
    }
    
    // Clear canvas
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
  };

  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    const analyser = analyserRef.current;
    if (!analyser) return;
    
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    
    const render = () => {
      animationRef.current = requestAnimationFrame(render);
      analyser.getByteFrequencyData(dataArray);
      
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      const width = canvas.width;
      const height = canvas.height;
      const barWidth = (width / bufferLength) * 2.5;
      let x = 0;
      
      // Theme-based colors (Light -> light blue, Dark -> dark blue)
      const primaryColor = theme === 'dark' ? '#2563eb' : '#60a5fa';
      const secondaryColor = theme === 'dark' ? '#1d4ed8' : '#93c5fd';
      
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      
      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * height * 0.8;
        
        // Create a wave effect
        const y = height / 2 + (i % 2 === 0 ? barHeight / 2 : -barHeight / 2);
        
        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.quadraticCurveTo(x - barWidth / 2, y, x, y);
        }
        
        x += barWidth;
      }
      
      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      
      // Add glow
      ctx.shadowBlur = 15;
      ctx.shadowColor = primaryColor;
      
      ctx.stroke();
      
      // Draw a second, softer wave for depth
      x = 0;
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * height * 0.4;
        const y = height / 2 + (i % 2 === 0 ? -barHeight / 2 : barHeight / 2);
        ctx.quadraticCurveTo(x - barWidth / 2, y, x, y);
        x += barWidth;
      }
      ctx.strokeStyle = secondaryColor;
      ctx.lineWidth = 2;
      ctx.shadowBlur = 10;
      ctx.stroke();
    };
    
    render();
  };

  return (
    <div className="w-full h-8 flex items-center justify-center overflow-hidden pointer-events-none">
      <canvas 
        ref={canvasRef} 
        width={400} 
        height={32} 
        className="w-full max-w-md h-full opacity-80"
      />
    </div>
  );
};

export default VoiceWave;
