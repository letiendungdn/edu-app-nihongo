'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playAudio, stopAudio } from '../utils/speech';
import LessonSelector from '../components/LessonSelector';
import PlayAllButton from '../components/PlayAllButton';
import { usePlayAll } from '../hooks/usePlayAll';
import { useVocab, useKanaChartsQuery } from '../hooks/queries';
import { flattenKanaSections, kanaChartToItems } from '../utils/kana';
import {
  compareJapaneseTranscript,
  groupTranscriptDifferences,
  type TranscriptDiffOperation,
} from '../utils/pronunciationDiff';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { apiRequest } from '../lib/api-client';
import './PronunciationView.css';

interface PronunciationItem {
  speakText: string;
  display: string;
  romaji?: string;
  hint?: string;
}

export default function PronunciationView() {
  const [source, setSource] = useState<'kana' | 'vocab'>('kana');
  const [kanaType, setKanaType] = useState<'hiragana' | 'katakana'>('hiragana');
  const [currentLesson, setCurrentLesson] = useState(1);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [autoPlay, setAutoPlay] = useState(true);
  const [microphoneDeviceId, setMicrophoneDeviceId] = useState('');
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [audioInputError, setAudioInputError] = useState('');
  const [assessment, setAssessment] = useState<{
    transcript: string;
    transcriptMatch: number;
    model: string;
    feedback: string;
    limitation: string;
  } | null>(null);
  const [assessmentError, setAssessmentError] = useState('');
  const [assessing, setAssessing] = useState(false);
  const recordingTargetRef = useRef<string | null>(null);
  const assessedBlobRef = useRef<Blob | null>(null);
  const assessingRef = useRef(false);

  const { data: lessonVocab = [], isLoading: vocabLoading } = useVocab(
    source === 'vocab' ? currentLesson : 0,
  );

  const { isPlayingAll, startPlayAll, stopPlayAll } = usePlayAll();
  const {
    isRecording,
    hasRecording,
    recordingBlob,
    error: recorderError,
    startRecording,
    stopRecording,
    playRecording,
    clearRecording,
  } = useAudioRecorder(microphoneDeviceId);

  const { data: kanaCharts, isLoading: kanaLoading } = useKanaChartsQuery();

  const kanaItems = useMemo(() => {
    const sections =
      kanaType === 'hiragana'
        ? (kanaCharts?.hiraganaSections ?? [])
        : (kanaCharts?.katakanaSections ?? []);
    return kanaChartToItems(flattenKanaSections(sections));
  }, [kanaType, kanaCharts]);

  const vocabItems = useMemo<PronunciationItem[]>(
    () =>
      lessonVocab.map((v) => ({
        speakText: v.kana,
        display: v.kanji || v.kana,
        romaji: v.romaji,
        hint: v.meaning,
      })),
    [lessonVocab],
  );

  const items: PronunciationItem[] = source === 'kana' ? kanaItems : vocabItems;
  const current = items[currentIndex];
  const loading = source === 'vocab' ? vocabLoading : kanaLoading;
  const hasRecognizedTranscript = Boolean(assessment?.transcript.trim());
  const transcriptDiff: TranscriptDiffOperation[] =
    current && hasRecognizedTranscript && assessment
      ? compareJapaneseTranscript(current.speakText, assessment.transcript)
      : [];
  const transcriptDifferences = groupTranscriptDifferences(transcriptDiff);

  useEffect(() => {
    if (!isRecording || !navigator.mediaDevices?.enumerateDevices) return;
    let active = true;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        if (!active) return;
        setAudioInputs(devices.filter((device) => device.kind === 'audioinput'));
        setAudioInputError('');
      })
      .catch(() => {
        if (active) setAudioInputError('Không lấy được danh sách micro.');
      });
    return () => {
      active = false;
    };
  }, [isRecording]);

  useEffect(() => {
    clearRecording();
    recordingTargetRef.current = null;
    assessedBlobRef.current = null;
    setAssessment(null);
    setAssessmentError('');
    setIsFlipped(false);
    if (!current?.speakText) return undefined;

    if (autoPlay) {
      const timer = setTimeout(() => playAudio(current.speakText), 200);
      return () => clearTimeout(timer);
    }
    return undefined;
    // clearRecording is stable; do not depend on the whole recorder object
    // or stop/start recording will wipe the blob via this effect.
  }, [currentIndex, current?.speakText, autoPlay, clearRecording]);

  useEffect(() => {
    stopPlayAll();
    clearRecording();
    setCurrentIndex(0);
    setIsFlipped(false);
  }, [source, kanaType, currentLesson, stopPlayAll, clearRecording]);

  const goNext = () => {
    if (!items.length) return;
    stopAudio();
    clearRecording();
    setCurrentIndex((prev) => (prev + 1) % items.length);
  };

  const goPrev = () => {
    if (!items.length) return;
    stopAudio();
    clearRecording();
    setCurrentIndex((prev) => (prev - 1 + items.length) % items.length);
  };

  const handlePlayModel = () => {
    if (current?.speakText) playAudio(current.speakText);
  };

  const handlePlayAll = () => {
    startPlayAll(
      items.map((item) => item.speakText),
      {
        onItemIndex: (index) => {
          clearRecording();
          setIsFlipped(false);
          setCurrentIndex(index);
        },
      },
    );
  };

  const handleRecordToggle = () => {
    stopAudio();
    setAssessment(null);
    setAssessmentError('');
    if (isRecording) {
      stopRecording();
    } else {
      recordingTargetRef.current = current?.speakText ?? null;
      assessedBlobRef.current = null;
      void startRecording();
    }
  };

  const assessRecording = useCallback(async (blob: Blob, target: string) => {
    if (assessingRef.current || assessedBlobRef.current === blob) return;
    assessingRef.current = true;
    assessedBlobRef.current = blob;
    setAssessing(true);
    setAssessmentError('');
    setAssessment(null);
    const form = new FormData();
    form.set('target', target);
    form.set('audio', blob, 'recording');
    try {
      const result = await apiRequest<typeof assessment>('/ml/pronunciation/assess', {
        method: 'POST',
        body: form,
      });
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

  const handleAssessPronunciation = useCallback(() => {
    const target = recordingTargetRef.current;
    if (recordingBlob && target) void assessRecording(recordingBlob, target);
  }, [assessRecording, recordingBlob]);

  useEffect(() => {
    const target = recordingTargetRef.current;
    if (recordingBlob && target) void assessRecording(recordingBlob, target);
  }, [assessRecording, recordingBlob]);

  return (
    <div className="container pronunciation-view">
      <header className="pronunciation-header">
        <h2 className="view-title">Luyện phát âm</h2>
        <p className="pronunciation-subtitle">
          Ghi âm được gửi đến mô hình Whisper tự host để nhận dạng tiếng Nhật; âm thanh
          chỉ xử lý tạm thời và không được lưu. Kết quả là độ khớp bản chép lời, không
          phải điểm ngữ âm.{' '}
          <Link href="/pronunciation-rules" className="pronunciation-rules-link">
            Xem quy tắc phát âm →
          </Link>
        </p>

        <div className="pronunciation-source-tabs">
          <button
            type="button"
            className={`btn tab-btn ${source === 'kana' ? 'active' : ''}`}
            onClick={() => setSource('kana')}
          >
            Kana
          </button>
          <button
            type="button"
            className={`btn tab-btn ${source === 'vocab' ? 'active' : ''}`}
            onClick={() => setSource('vocab')}
          >
            Từ vựng Minna
          </button>
        </div>

        {source === 'kana' ? (
          <div className="pronunciation-sub-tabs">
            <button
              type="button"
              className={`btn sub-tab ${kanaType === 'hiragana' ? 'active' : ''}`}
              onClick={() => setKanaType('hiragana')}
            >
              Hiragana
            </button>
            <button
              type="button"
              className={`btn sub-tab ${kanaType === 'katakana' ? 'active' : ''}`}
              onClick={() => setKanaType('katakana')}
            >
              Katakana
            </button>
          </div>
        ) : (
          <LessonSelector
            id="pronunciation-lesson"
            value={currentLesson}
            onChange={setCurrentLesson}
          />
        )}

        <label className="pronunciation-auto-play">
          <input
            type="checkbox"
            checked={autoPlay}
            onChange={(e) => setAutoPlay(e.target.checked)}
          />
          Phát âm mẫu khi chuyển thẻ
        </label>

        {items.length > 0 && (
          <p className="pronunciation-progress">
            Thẻ {currentIndex + 1} / {items.length}
          </p>
        )}
      </header>

      {loading ? (
        <div className="empty-state glass-panel">
          <p>Đang tải...</p>
        </div>
      ) : !current ? (
        <div className="empty-state glass-panel">
          <p>Chưa có dữ liệu. Hãy chọn nguồn hoặc bài học khác.</p>
        </div>
      ) : (
        <div className="pronunciation-main">
          <div
            className={`pronunciation-flashcard ${isFlipped ? 'flipped' : ''}`}
            onClick={() => setIsFlipped(!isFlipped)}
          >
            <div className="pronunciation-face front glass-panel">
              <span className="pronunciation-label">Đọc to phần này</span>
              <span className="pronunciation-display japanese-text">{current.display}</span>
              {current.romaji && (
                <span className="pronunciation-romaji">{current.romaji}</span>
              )}
            </div>
            <div className="pronunciation-face back glass-panel">
              <span className="pronunciation-label">Gợi ý</span>
              <span className="pronunciation-kana japanese-text">{current.speakText}</span>
              <p className="pronunciation-hint">{current.hint}</p>
            </div>
          </div>

          <div className="pronunciation-steps glass-panel">
            <div className="step-item">
              <span className="step-num">1</span>
              <button type="button" className="btn btn-outline" onClick={handlePlayModel}>
                🔊 Nghe mẫu
              </button>
            </div>
            <div className="step-item">
              <span className="step-num">2</span>
              <button
                type="button"
                className={`btn ${isRecording ? 'btn-danger' : 'btn-primary'}`}
                onClick={handleRecordToggle}
              >
                {isRecording ? '⏹ Dừng ghi' : '🎤 Ghi âm'}
              </button>
              {isRecording && (
                <span className="recording-dot">
                  Đang ghi · tự dừng sau 1,2 giây im lặng
                </span>
              )}
            </div>
            <div className="step-item">
              <span className="step-num">3</span>
              <button
                type="button"
                className="btn btn-outline"
                onClick={playRecording}
                disabled={!hasRecording}
              >
                ▶️ Nghe bản ghi
              </button>
            </div>
          </div>

          <label className="pronunciation-microphone">
            <span>Micro thu âm</span>
            <select
              aria-label="Micro thu âm"
              value={microphoneDeviceId}
              onChange={(event) => setMicrophoneDeviceId(event.target.value)}
              disabled={isRecording}
            >
              <option value="">
                Mặc định hệ thống
                {audioInputs.find((device) => device.deviceId === 'default')?.label
                  ? ` (${audioInputs
                      .find((device) => device.deviceId === 'default')
                      ?.label.replace(/^Default - /i, '')})`
                  : ''}
              </option>
              {audioInputs
                .filter((device) => device.deviceId && device.deviceId !== 'default')
                .map((device, index) => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label || `Micro ${index + 1}`}
                  </option>
                ))}
            </select>
          </label>

          {recorderError && <p className="pronunciation-error">{recorderError}</p>}
          {audioInputError && <p className="pronunciation-error">{audioInputError}</p>}
          {assessing && <p role="status">Đang tự động chấm bản ghi…</p>}
          {assessmentError && (
            <div className="pronunciation-error" role="alert">
              <p>{assessmentError}</p>
              <button
                type="button"
                className="btn btn-outline"
                onClick={handleAssessPronunciation}
                disabled={!hasRecording}
              >
                Chấm lại
              </button>
            </div>
          )}
          {assessment && (
            <section className="pronunciation-assessment glass-panel" aria-live="polite">
              {hasRecognizedTranscript ? (
                <div className="pronunciation-score">
                  <div>
                    <span>Độ khớp bản chép lời</span>
                    <strong>{Math.round(assessment.transcriptMatch * 100)}%</strong>
                  </div>
                  <progress
                    max={100}
                    value={Math.round(assessment.transcriptMatch * 100)}
                    aria-label="Độ khớp bản chép lời"
                  />
                </div>
              ) : (
                <p className="pronunciation-unrecognized" role="status">
                  Whisper chưa nhận ra tiếng đọc. Thẻ chỉ có một âm như あ có thể quá ngắn;
                  thử đọc rõ và giữ âm lâu hơn, hoặc luyện với từ dài hơn.
                </p>
              )}
              <div className="pronunciation-transcript">
                <p>
                  <strong>Câu mẫu</strong>
                  <span className="japanese-text">
                    {hasRecognizedTranscript
                      ? transcriptDiff.map((operation, index) =>
                          operation.expected ? (
                            operation.kind === 'substitution' || operation.kind === 'missing' ? (
                              <mark
                                key={`expected-${index}`}
                                className="pronunciation-diff pronunciation-diff--error"
                              >
                                {operation.expected}
                              </mark>
                            ) : (
                              <span key={`expected-${index}`}>{operation.expected}</span>
                            )
                          ) : null,
                        )
                      : current.speakText}
                  </span>
                </p>
                <p>
                  <strong>Whisper nhận dạng</strong>
                  <span className="japanese-text">
                    {hasRecognizedTranscript
                      ? transcriptDiff.map((operation, index) =>
                          operation.recognized ? (
                            operation.kind === 'substitution' || operation.kind === 'extra' ? (
                              <mark
                                key={`recognized-${index}`}
                                className="pronunciation-diff pronunciation-diff--error"
                              >
                                {operation.recognized}
                              </mark>
                            ) : (
                              <span key={`recognized-${index}`}>
                                {operation.recognized}
                              </span>
                            )
                          ) : null,
                        )
                      : '—'}
                  </span>
                </p>
              </div>
              {hasRecognizedTranscript && transcriptDifferences.length ? (
                <ul className="pronunciation-differences" aria-label="Khác biệt với câu mẫu">
                  {transcriptDifferences.map((difference, index) => (
                    <li key={`${difference.kind}-${index}`}>
                      {difference.kind === 'substitution'
                        ? `Khác: ${difference.expected} → ${difference.recognized}`
                        : difference.kind === 'missing'
                          ? `Thiếu trong bản nhận dạng: ${difference.expected}`
                          : `Thừa trong bản nhận dạng: ${difference.recognized}`}
                    </li>
                  ))}
                </ul>
              ) : hasRecognizedTranscript ? (
                <p className="pronunciation-differences__match">
                  Bản nhận dạng trùng với câu mẫu.
                </p>
              ) : null}
              {hasRecognizedTranscript && <p>{assessment.feedback}</p>}
              <small>{assessment.model} · {assessment.limitation}</small>
            </section>
          )}

          <div className="pronunciation-controls">
            <PlayAllButton
              isPlaying={isPlayingAll}
              onPlay={handlePlayAll}
              onStop={stopPlayAll}
              label="Phát tất cả mẫu"
            />
            <button type="button" className="btn btn-nav" onClick={goPrev}>
              ⬅️ Trước
            </button>
            <button type="button" className="btn btn-nav" onClick={goNext}>
              Sau ➡️
            </button>
          </div>

          <p className="pronunciation-tip">
            Mẹo: Nghe mẫu → ghi âm → nghe lại bản ghi → lật thẻ xem gợi ý → chuyển thẻ tiếp.
          </p>
        </div>
      )}
    </div>
  );
}
