
import React, { useEffect, useRef, useState } from 'react';
import { GeminiService } from '../services/geminiService';
import Logo from './Logo';

interface LiveInterfaceProps {
  onClose: () => void;
  geminiService: GeminiService;
  theme: 'light' | 'dark';
}

const LiveInterface: React.FC<LiveInterfaceProps> = ({ onClose, geminiService, theme }) => {
  const [status, setStatus] = useState<'connecting' | 'active' | 'error'>('connecting');
  const [errorMessage, setErrorMessage] = useState('');
  const [isPlaying, setIsPlaying] = useState(false); 
  const [transcript, setTranscript] = useState('');
  const [userTranscript, setUserTranscript] = useState('');
  const [aiTranscript, setAiTranscript] = useState('');
  const [isSilenceDetected, setIsSilenceDetected] = useState(false);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const liveClientRef = useRef<{ sendAudio: (d: Float32Array) => void, disconnect: () => void } | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const analyserRef = useRef<AnalyserNode | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameRef = useRef<number>(0);
  const isSessionActiveRef = useRef(false);
  const isStartingRef = useRef(false);
  const sessionCountRef = useRef(0);
  const connectionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const retryCountRef = useRef(0);
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastActiveTimeRef = useRef<number>(Date.now());

  // Particle system state
  const particlesRef = useRef<Array<{ x: number, y: number, size: number, speedX: number, speedY: number, alpha: number }>>([]);

  const decode = (base64: string) => {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes;
  };

  const decodeAudioData = async (
    data: Uint8Array,
    ctx: AudioContext,
    sampleRate: number,
    numChannels: number,
  ): Promise<AudioBuffer> => {
    const dataInt16 = new Int16Array(data.buffer);
    const frameCount = dataInt16.length / numChannels;
    const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

    for (let channel = 0; channel < numChannels; channel++) {
      const channelData = buffer.getChannelData(channel);
      for (let i = 0; i < frameCount; i++) {
        channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
      }
    }
    return buffer;
  };

  const stopAllAudio = () => {
    activeSourcesRef.current.forEach(source => {
      try {
        source.stop();
        source.disconnect();
      } catch (e) {}
    });
    activeSourcesRef.current.clear();
    setIsPlaying(false);
    if (outputAudioContextRef.current) {
        nextStartTimeRef.current = outputAudioContextRef.current.currentTime;
    }
  };

  // Visualization Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Initialize particles
    if (particlesRef.current.length === 0) {
      for (let i = 0; i < 50; i++) {
        particlesRef.current.push({
          x: Math.random() * canvas.width,
          y: Math.random() * canvas.height,
          size: Math.random() * 2 + 1,
          speedX: (Math.random() - 0.5) * 0.5,
          speedY: (Math.random() - 0.5) * 0.5,
          alpha: Math.random() * 0.5 + 0.1
        });
      }
    }

    const render = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      // 1. Draw Background Particles
      particlesRef.current.forEach(p => {
        p.x += p.speedX;
        p.y += p.speedY;
        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(59, 130, 246, ${p.alpha})`;
        ctx.fill();
      });

      // 2. Calculate Audio Energy
      let energy = 0;
      const currentAnalyser = isPlaying ? analyserRef.current : inputAnalyserRef.current;
      
      if (currentAnalyser) {
        const bufferLength = currentAnalyser.frequencyBinCount;
        const freqData = new Uint8Array(bufferLength);
        currentAnalyser.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < bufferLength; i++) sum += freqData[i];
        energy = sum / bufferLength;
      }

      const intensity = Math.max(0, energy / 128); 
      const time = Date.now() / 1000;
      const baseRadius = 120;
      const dynamicRadius = baseRadius + (intensity * 40) + Math.sin(time * 2) * 5;

      // 3. Draw The Central Orb (ChatGPT Style)
      const centerX = width / 2;
      const centerY = height / 2;

      // Outer glow
      const outerGlow = ctx.createRadialGradient(centerX, centerY, dynamicRadius * 0.8, centerX, centerY, dynamicRadius * 1.5);
      outerGlow.addColorStop(0, 'rgba(59, 130, 246, 0.4)');
      outerGlow.addColorStop(1, 'rgba(59, 130, 246, 0)');
      ctx.fillStyle = outerGlow;
      ctx.beginPath();
      ctx.arc(centerX, centerY, dynamicRadius * 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Core Orb
      const orbGradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, dynamicRadius);
      // Matching the image provided: white-ish center to blue outer
      orbGradient.addColorStop(0, '#ffffff');
      orbGradient.addColorStop(0.2, '#f0f9ff');
      orbGradient.addColorStop(0.6, '#60a5fa');
      orbGradient.addColorStop(1, '#2563eb');

      ctx.save();
      ctx.beginPath();
      // Add subtle deformation based on intensity
      if (intensity > 0.1) {
          for (let i = 0; i < 360; i += 2) {
              const angle = (i * Math.PI) / 180;
              const r = dynamicRadius + Math.sin(angle * 6 + time * 10) * (intensity * 10);
              const px = centerX + Math.cos(angle) * r;
              const py = centerY + Math.sin(angle) * r;
              if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
      } else {
          ctx.arc(centerX, centerY, dynamicRadius, 0, Math.PI * 2);
      }
      ctx.closePath();
      ctx.fillStyle = orbGradient;
      ctx.shadowBlur = 40;
      ctx.shadowColor = 'rgba(59, 130, 246, 0.8)';
      ctx.fill();
      ctx.restore();

      // Add a "shimmer" effect over the orb
      ctx.globalCompositeOperation = 'overlay';
      ctx.beginPath();
      ctx.arc(centerX, centerY, dynamicRadius, 0, Math.PI * 2);
      const shimmer = ctx.createLinearGradient(centerX - dynamicRadius, centerY - dynamicRadius, centerX + dynamicRadius, centerY + dynamicRadius);
      shimmer.addColorStop(0, 'rgba(255,255,255,0)');
      shimmer.addColorStop(0.5 + Math.sin(time) * 0.2, 'rgba(255,255,255,0.3)');
      shimmer.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = shimmer;
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';

      animationFrameRef.current = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animationFrameRef.current);
  }, [isPlaying]);

  // Silence Monitor for 5-6 second pause rule
  useEffect(() => {
    const interval = setInterval(() => {
      if (status === 'active' && !isPlaying) {
        const timeSinceLastSpeech = Date.now() - lastActiveTimeRef.current;
        if (timeSinceLastSpeech > 5000 && !isSilenceDetected) {
          setIsSilenceDetected(true);
        } else if (timeSinceLastSpeech <= 5000 && isSilenceDetected) {
          setIsSilenceDetected(false);
        }
      }
    }, 500);
    return () => clearInterval(interval);
  }, [status, isPlaying, isSilenceDetected]);

  const cleanupSession = () => {
    isSessionActiveRef.current = false;
    if (connectionTimeoutRef.current) {
      clearTimeout(connectionTimeoutRef.current);
      connectionTimeoutRef.current = null;
    }
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (liveClientRef.current) {
      liveClientRef.current.disconnect();
      liveClientRef.current = null;
    }
    activeSourcesRef.current.forEach(s => { try { s.stop(); } catch(e) {} });
    activeSourcesRef.current.clear();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (inputAudioContextRef.current && inputAudioContextRef.current.state !== 'closed') {
      inputAudioContextRef.current.close().catch(e => { /* Handled silently */ });
      inputAudioContextRef.current = null;
    }
    if (outputAudioContextRef.current && outputAudioContextRef.current.state !== 'closed') {
      outputAudioContextRef.current.close().catch(e => { /* Handled silently */ });
      outputAudioContextRef.current = null;
    }
  };

  const startSession = async () => {
    if (isStartingRef.current) return;
    isStartingRef.current = true;
    
    const currentSessionId = ++sessionCountRef.current;
    
    cleanupSession();
    setStatus('connecting');
    setErrorMessage('');
    isSessionActiveRef.current = true;

    // Start 3-second connection timeout
    if (connectionTimeoutRef.current) clearTimeout(connectionTimeoutRef.current);
    connectionTimeoutRef.current = setTimeout(() => {
      if (status === 'connecting' && isSessionActiveRef.current && sessionCountRef.current === currentSessionId) {
        if (retryCountRef.current < 3) {
          retryCountRef.current++;
          isStartingRef.current = false;
          startSession();
        } else {
          setStatus('error');
          setErrorMessage('Connection timed out. Please check your internet and try again.');
        }
      }
    }, 3000);

    try {
      // 1. Check/Request Microphone Permission
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone access is not supported by this browser.');
      }

      try {
        // First check if we already have permission if possible
        if (navigator.permissions && (navigator.permissions as any).query) {
          try {
            const result = await navigator.permissions.query({ name: 'microphone' as any });
            if (result.state === 'denied') {
              throw new Error('Microphone permission is denied. Please enable it in your browser settings.');
            }
          } catch (pErr) {
            // Permission query not supported
          }
        }
        
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
      } catch (micErr: any) {
        console.error("Microphone access denied:", micErr);
        setStatus('error');
        const msg = micErr.name === 'NotAllowedError' || micErr.message.includes('denied') || micErr.message.includes('Permission')
          ? 'Microphone access is required for Live Chat. Please enable it in your browser settings.'
          : `Microphone error: ${micErr.message || 'Access denied'}`;
        setErrorMessage(msg);
        isStartingRef.current = false;
        return;
      }

      if (!isSessionActiveRef.current || sessionCountRef.current !== currentSessionId) {
        isStartingRef.current = false;
        return;
      }

      // 2. Initialize Audio Contexts
      const AudioContextClass = (window.AudioContext || (window as any).webkitAudioContext);
      inputAudioContextRef.current = new AudioContextClass({ sampleRate: 16000 });
      outputAudioContextRef.current = new AudioContextClass({ sampleRate: 24000 });
      
      if (inputAudioContextRef.current.state === 'suspended') await inputAudioContextRef.current.resume();
      if (outputAudioContextRef.current.state === 'suspended') await outputAudioContextRef.current.resume();

      // Setup Analysers
      const analyser = outputAudioContextRef.current.createAnalyser();
      analyser.fftSize = 256;
      analyser.connect(outputAudioContextRef.current.destination);
      analyserRef.current = analyser;

      const inputAnalyser = inputAudioContextRef.current.createAnalyser();
      inputAnalyser.fftSize = 256;
      inputAnalyserRef.current = inputAnalyser;

      nextStartTimeRef.current = outputAudioContextRef.current.currentTime;

      const stream = streamRef.current;

      // 3. Connect to Gemini Live
      const client = await geminiService.connectLive(
        async (base64Audio) => {
          if (!isSessionActiveRef.current || !outputAudioContextRef.current || sessionCountRef.current !== currentSessionId) return;
          setIsPlaying(true);
          const ctx = outputAudioContextRef.current;
          nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
          
      try {
        const audioData = decode(base64Audio);
        const buffer = await decodeAudioData(audioData, ctx, 24000, 1);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(analyserRef.current!);
        source.addEventListener('ended', () => {
          activeSourcesRef.current.delete(source);
          if (activeSourcesRef.current.size === 0) setIsPlaying(false);
        });
        activeSourcesRef.current.add(source);
        source.start(nextStartTimeRef.current);
        nextStartTimeRef.current += buffer.duration;
      } catch (err) {
        // Audio decode error handled silenty
      }
    },
        () => { 
          if (isSessionActiveRef.current && sessionCountRef.current === currentSessionId) {
            setStatus('error');
            setErrorMessage('Connection closed. Please try again.');
          }
        },
        () => { stopAllAudio(); },
        (text, isUser) => {
          if (isSessionActiveRef.current && sessionCountRef.current === currentSessionId) {
              if (isUser) {
                setUserTranscript(text);
                setTranscript(`You: ${text}`);
                setAiTranscript(''); // Clear AI transcript on new user input
                lastActiveTimeRef.current = Date.now();
              } else {
                setAiTranscript(prev => prev + text);
                setTranscript(`AI: ${text}`);
              }
          }
        }
      );
      
      // Clear timeout on success
      if (connectionTimeoutRef.current) {
        clearTimeout(connectionTimeoutRef.current);
        connectionTimeoutRef.current = null;
      }
      retryCountRef.current = 0;
      liveClientRef.current = client;

      // 4. Connect Microphone to Processor
      if (inputAudioContextRef.current && stream) {
          const source = inputAudioContextRef.current.createMediaStreamSource(stream);
          const processor = inputAudioContextRef.current.createScriptProcessor(4096, 1, 1);
          
          source.connect(inputAnalyserRef.current);

          processor.onaudioprocess = (e) => {
              if(!isSessionActiveRef.current || sessionCountRef.current !== currentSessionId) return;
              const inputData = e.inputBuffer.getChannelData(0);
              
              // Simple silence detection for visual feedback
              let sum = 0;
              for (let i = 0; i < inputData.length; i++) sum += inputData[i] * inputData[i];
              const rms = Math.sqrt(sum / inputData.length);
              
              if (rms > 0.01) {
                lastActiveTimeRef.current = Date.now();
              }
              
              client.sendAudio(inputData);
          };
          source.connect(processor);
          
          const silentGain = inputAudioContextRef.current.createGain();
          silentGain.gain.value = 0;
          processor.connect(silentGain);
          silentGain.connect(inputAudioContextRef.current.destination); 
      }
      setStatus('active');
    } catch (err: any) {
      setStatus('error');
      setErrorMessage(err.message || 'Failed to connect to Live Chat. Please try again.');
    } finally {
      isStartingRef.current = false;
    }
  };

  useEffect(() => {
    startSession();
    return () => cleanupSession();
  }, []); 

  return (
    <div className={`fixed inset-0 z-50 ${theme === 'dark' ? 'bg-[#000000]' : 'bg-slate-900'} flex flex-col items-center justify-center p-6 animate-in fade-in duration-500 overflow-hidden`}>
      {/* Dynamic Background and Orb Canvas */}
      <div className="absolute inset-0 z-0">
        <canvas 
          ref={canvasRef} 
          width={window.innerWidth} 
          height={window.innerHeight} 
          className="w-full h-full block" 
        />
      </div>

      <div className="flex flex-col items-center gap-12 text-center max-w-sm relative z-10">
        <div className="space-y-4 pt-[300px]">
          <div className="h-12 flex flex-col items-center justify-center">
            <p className={`text-sm font-bold tracking-widest uppercase transition-all duration-300 ${status === 'error' ? 'text-red-400' : 'text-blue-200/80'}`}>
              {status === 'active' ? (isPlaying ? 'AI Speaking' : (isSilenceDetected ? 'Checking Completion...' : 'Listening...')) : 
               status === 'error' ? (errorMessage || 'Connection failed.') : 'Connecting...'}
            </p>
            {status === 'active' && transcript && (
              <p className="text-white/60 text-[11px] mt-2 italic line-clamp-2 max-w-[300px] animate-in fade-in slide-in-from-bottom-1 h-8">
                {transcript}
              </p>
            )}
          </div>
        </div>

        <div className="flex gap-4">
          {status === 'error' ? (
            <button 
              onClick={() => startSession()}
              className="px-10 py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-full font-bold transition-all shadow-lg active:scale-95 flex items-center gap-3"
            >
              Try Again
            </button>
          ) : (
            <button 
              onClick={onClose}
              className="px-10 py-4 bg-white/10 hover:bg-white/20 text-white rounded-full font-bold transition-all backdrop-blur-md border border-white/20 active:scale-95 flex items-center gap-3"
            >
              <div className="w-2.5 h-2.5 bg-red-500 rounded-full animate-pulse" />
              End Conversation
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default LiveInterface;
