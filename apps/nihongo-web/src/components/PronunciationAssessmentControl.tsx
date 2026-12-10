'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { apiRequest } from '../lib/api-client';
import './PronunciationAssessmentControl.css';

interface PronunciationAssessment {
  transcript: string;
  transcriptMatch: number;
}

interface PronunciationAssessmentControlProps {
  target: string;
  ariaLabel: string;
  buttonClassName: string;
  audioDeviceId?: string;
  onRecordingStarted?: () => void;
}

export default function PronunciationAssessmentControl({
  target,
  ariaLabel,
  buttonClassName,
  audioDeviceId = '',
  onRecordingStarted,
}: PronunciationAssessmentControlProps) {
  const {
    isRecording,
    hasRecording,
    recordingBlob,
    error: recorderError,
    startRecording,
    stopRecording,
    clearRecording,
  } = useAudioRecorder(audioDeviceId);
  const [assessment, setAssessment] = useState<PronunciationAssessment | null>(null);
  const [assessmentError, setAssessmentError] = useState('');
  const [assessing, setAssessing] = useState(false);
  const recordingTargetRef = useRef<string | null>(null);
  const assessedBlobRef = useRef<Blob | null>(null);
  const assessingRef = useRef(false);

  useEffect(() => {
    clearRecording();
    recordingTargetRef.current = null;
    assessedBlobRef.current = null;
    setAssessment(null);
    setAssessmentError('');
  }, [clearRecording, target]);

  const assessRecording = useCallback(async (blob: Blob, expectedText: string) => {
    if (assessingRef.current || assessedBlobRef.current === blob) return;
    assessingRef.current = true;
    assessedBlobRef.current = blob;
    setAssessing(true);
    setAssessment(null);
    setAssessmentError('');

    const form = new FormData();
    form.set('target', expectedText);
    form.set('audio', blob, 'recording');
    try {
      const result = await apiRequest<PronunciationAssessment>(
        '/ml/pronunciation/assess',
        { method: 'POST', body: form },
      );
      setAssessment(result);
    } catch (error) {
      assessedBlobRef.current = null;
      setAssessmentError(
        error instanceof Error ? error.message : 'Không đánh giá được bản ghi.',
      );
    } finally {
      assessingRef.current = false;
      setAssessing(false);
    }
  }, []);

  useEffect(() => {
    const expectedText = recordingTargetRef.current;
    if (recordingBlob && expectedText) {
      void assessRecording(recordingBlob, expectedText);
    }
  }, [assessRecording, recordingBlob]);

  useEffect(() => {
    if (isRecording) onRecordingStarted?.();
  }, [isRecording, onRecordingStarted]);

  const handleRecordToggle = () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    if (!target.trim()) return;
    recordingTargetRef.current = target;
    assessedBlobRef.current = null;
    setAssessment(null);
    setAssessmentError('');
    void startRecording();
  };

  const transcript = assessment?.transcript.trim() ?? '';
  const transcriptMatch = Math.round((assessment?.transcriptMatch ?? 0) * 100);

  return (
    <div className="pronunciation-control">
      <button
        type="button"
        className={buttonClassName}
        onClick={handleRecordToggle}
        disabled={assessing}
        aria-label={isRecording ? `Dừng ghi âm: ${ariaLabel}` : ariaLabel}
        title={isRecording ? 'Dừng ghi âm' : 'Ghi âm rồi tự động chấm'}
      >
        {isRecording ? '⏹' : assessing ? '…' : '🎤'}
      </button>
      {isRecording && (
        <span className="pronunciation-control__status" role="status">
          Đang ghi · tự chấm sau 1,2 giây im lặng
        </span>
      )}
      {assessing && (
        <span className="pronunciation-control__status" role="status">
          Đang chấm…
        </span>
      )}
      {assessment &&
        (transcript ? (
          <span className="pronunciation-control__result" aria-live="polite">
            Khớp lời: <strong>{transcriptMatch}%</strong>
            <small>Whisper: {transcript}</small>
          </span>
        ) : (
          <span className="pronunciation-control__status" role="status">
            Whisper chưa nhận ra lời đọc.
          </span>
        ))}
      {(recorderError || assessmentError) && (
        <span className="pronunciation-control__error" role="alert">
          {recorderError || assessmentError}
          {assessmentError && hasRecording && (
            <button type="button" onClick={() => recordingBlob && void assessRecording(
              recordingBlob,
              recordingTargetRef.current ?? target,
            )}>
              Chấm lại
            </button>
          )}
        </span>
      )}
    </div>
  );
}
