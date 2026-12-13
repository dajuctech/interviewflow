import { useEffect, useRef, useState } from 'react';

/**
 * Live webcam preview — the "video interviewer" self-view.
 * Requests camera access and mirrors the local stream. Fully optional:
 * the interview works without it (text / voice answers still function).
 */
export default function CameraPreview({ className = '' }: { className?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<'idle' | 'live' | 'denied' | 'unsupported'>('idle');

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('unsupported');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setStatus('live');
    } catch {
      setStatus('denied');
    }
  }

  function stop() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStatus('idle');
  }

  useEffect(() => {
    return () => stop();
  }, []);

  return (
    <div className={`overflow-hidden rounded-2xl border border-slate-800 bg-black ${className}`}>
      <div className="relative aspect-video w-full">
        <video
          ref={videoRef}
          muted
          playsInline
          className="h-full w-full -scale-x-100 object-cover"
        />
        {status !== 'live' && (
          <div className="absolute inset-0 grid place-items-center p-4 text-center">
            {status === 'idle' && (
              <button className="btn-primary" onClick={() => void start()}>
                Enable camera
              </button>
            )}
            {status === 'denied' && (
              <div className="text-sm text-slate-400">
                Camera blocked. You can still answer by text or voice.
                <div className="mt-2">
                  <button className="btn-ghost" onClick={() => void start()}>
                    Try again
                  </button>
                </div>
              </div>
            )}
            {status === 'unsupported' && (
              <p className="text-sm text-slate-400">Camera not supported on this device.</p>
            )}
          </div>
        )}
        {status === 'live' && (
          <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-xs">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> REC
          </span>
        )}
      </div>
    </div>
  );
}
