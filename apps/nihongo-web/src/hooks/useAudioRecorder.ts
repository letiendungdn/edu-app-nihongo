import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const SILENCE_THRESHOLD = 0.012;
const SILENCE_DURATION_MS = 1200;
const MAX_RECORDING_DURATION_MS = 20_000;

function getSupportedMimeType(): string {
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
  return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

function getMicrophoneErrorMessage(error: unknown): string {
  if (!(error instanceof DOMException)) {
    return 'Không khởi động được micro. Hãy thử chọn thiết bị khác.';
  }

  switch (error.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Trình duyệt hoặc macOS đang chặn quyền micro cho trang này.';
    case 'NotFoundError':
      return 'Không tìm thấy micro. Hãy chọn một thiết bị đầu vào đang kết nối.';
    case 'NotReadableError':
      return 'Micro đang bận hoặc không thể mở. Hãy đóng ứng dụng khác đang dùng micro.';
    case 'OverconstrainedError':
      return 'Micro đã chọn không còn khả dụng. Hãy chọn thiết bị khác.';
    default:
      return `Không truy cập được micro (${error.name}). Hãy thử chọn thiết bị khác.`;
  }
}

export interface UseAudioRecorderReturn {
  isRecording: boolean;
  hasRecording: boolean;
  recordingBlob: Blob | null;
  error: string;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  playRecording: () => void;
  clearRecording: () => void;
}

export function useAudioRecorder(audioDeviceId = ''): UseAudioRecorderReturn {
  const [isRecording, setIsRecording] = useState(false);
  const [hasRecording, setHasRecording] = useState(false);
  const [recordingBlob, setRecordingBlob] = useState<Blob | null>(null);
  const [error, setError] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const silenceMonitorRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordedUrlRef = useRef<string | null>(null);
  const playbackRef = useRef<HTMLAudioElement | null>(null);

  const revokeUrl = useCallback(() => {
    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
    }
    setHasRecording(false);
    setRecordingBlob(null);
  }, []);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const stopSilenceMonitor = useCallback(() => {
    if (silenceMonitorRef.current !== null) {
      window.clearInterval(silenceMonitorRef.current);
      silenceMonitorRef.current = null;
    }

    const audioContext = audioContextRef.current;
    audioContextRef.current = null;
    if (audioContext && audioContext.state !== 'closed') {
      void audioContext.close();
    }
  }, []);

  const clearRecording = useCallback(() => {
    playbackRef.current?.pause();
    playbackRef.current = null;
    revokeUrl();
    chunksRef.current = [];
  }, [revokeUrl]);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
    mediaRecorderRef.current = null;
    stopSilenceMonitor();
    setIsRecording(false);
  }, [stopSilenceMonitor]);

  const startSilenceMonitor = useCallback(
    async (stream: MediaStream, recorder: MediaRecorder) => {
      if (typeof window.AudioContext === 'undefined') {
        setError('Trình duyệt không hỗ trợ tự dừng; hãy bấm Dừng ghi sau khi đọc xong.');
        return;
      }

      let audioContext: AudioContext | null = null;
      try {
        audioContext = new window.AudioContext();
        audioContextRef.current = audioContext;
        await audioContext.resume();
        if (recorder.state === 'inactive') {
          stopSilenceMonitor();
          return;
        }

        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 2048;
        audioContext.createMediaStreamSource(stream).connect(analyser);
        const samples = new Float32Array(analyser.fftSize);
        const recordingStartedAt = Date.now();
        let speechFrameCount = 0;
        let speechDetected = false;
        let silenceStartedAt: number | null = null;

        silenceMonitorRef.current = window.setInterval(() => {
          if (recorder.state === 'inactive') {
            stopSilenceMonitor();
            return;
          }

          analyser.getFloatTimeDomainData(samples);
          let sumSquares = 0;
          for (const sample of samples) {
            sumSquares += sample * sample;
          }
          const rms = Math.sqrt(sumSquares / samples.length);
          const now = Date.now();

          if (rms >= SILENCE_THRESHOLD) {
            speechFrameCount += 1;
            if (speechFrameCount >= 2) speechDetected = true;
            silenceStartedAt = null;
          } else {
            speechFrameCount = 0;
            if (speechDetected) {
              silenceStartedAt ??= now;
              if (now - silenceStartedAt >= SILENCE_DURATION_MS) {
                stopRecording();
                return;
              }
            }
          }

          if (now - recordingStartedAt >= MAX_RECORDING_DURATION_MS) {
            stopRecording();
          }
        }, 100);
      } catch {
        if (recorder.state !== 'inactive') {
          setError('Không bật được tự dừng; bạn có thể bấm Dừng ghi sau khi đọc xong.');
        }
        if (audioContextRef.current === audioContext) {
          stopSilenceMonitor();
        }
      }
    },
    [stopRecording, stopSilenceMonitor],
  );

  const startRecording = useCallback(async () => {
    setError('');
    clearRecording();
    stopSilenceMonitor();

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Trình duyệt không hỗ trợ ghi âm.');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: audioDeviceId ? { deviceId: { exact: audioDeviceId } } : true,
      });
    } catch (error) {
      setError(getMicrophoneErrorMessage(error));
      return;
    }

    streamRef.current = stream;
    try {
      chunksRef.current = [];

      const mimeType = getSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: mimeType || recorder.mimeType || 'audio/webm',
        });
        setRecordingBlob(blob);
        recordedUrlRef.current = URL.createObjectURL(blob);
        setHasRecording(true);
        setIsRecording(false);
        stopSilenceMonitor();
        stopStream();
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      void startSilenceMonitor(stream, recorder);
    } catch {
      setError('Không khởi động được trình ghi âm. Hãy thử chọn micro khác.');
      stopStream();
    }
  }, [audioDeviceId, clearRecording, startSilenceMonitor, stopSilenceMonitor, stopStream]);

  const playRecording = useCallback(() => {
    if (!recordedUrlRef.current) return;
    playbackRef.current?.pause();
    const audio = new Audio(recordedUrlRef.current);
    playbackRef.current = audio;
    void audio.play();
  }, []);

  useEffect(
    () => () => {
      if (mediaRecorderRef.current?.state !== 'inactive') {
        mediaRecorderRef.current?.stop();
      }
      stopSilenceMonitor();
      stopStream();
      revokeUrl();
    },
    [revokeUrl, stopSilenceMonitor, stopStream],
  );

  return useMemo(
    () => ({
      isRecording,
      hasRecording,
      recordingBlob,
      error,
      startRecording,
      stopRecording,
      playRecording,
      clearRecording,
    }),
    [
      isRecording,
      hasRecording,
      recordingBlob,
      error,
      startRecording,
      stopRecording,
      playRecording,
      clearRecording,
    ],
  );
}
