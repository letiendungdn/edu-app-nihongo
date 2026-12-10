import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  recorder: {
    state: {} as {
      isRecording: boolean;
      hasRecording: boolean;
      recordingBlob: Blob | null;
      error: string;
      startRecording: ReturnType<typeof vi.fn>;
      stopRecording: ReturnType<typeof vi.fn>;
      playRecording: ReturnType<typeof vi.fn>;
      clearRecording: ReturnType<typeof vi.fn>;
    },
  },
}));

vi.mock('../hooks/queries', () => ({
  useVocab: () => ({ data: [], isLoading: false }),
  useKanaChartsQuery: () => ({ data: { hiraganaSections: [], katakanaSections: [] }, isLoading: false }),
}));
vi.mock('../hooks/useAudioRecorder', () => ({
  useAudioRecorder: () => mocks.recorder.state,
}));
vi.mock('../hooks/usePlayAll', () => ({
  usePlayAll: () => ({ isPlayingAll: false, startPlayAll: vi.fn(), stopPlayAll: vi.fn() }),
}));
vi.mock('../utils/kana', () => ({
  flattenKanaSections: () => [],
  kanaChartToItems: () => [{ speakText: 'あ', display: 'あ', romaji: 'a', hint: 'Romaji: a' }],
}));
vi.mock('../utils/speech', () => ({ playAudio: vi.fn(), stopAudio: vi.fn() }));
vi.mock('../lib/api-client', () => ({ apiRequest: mocks.apiRequest }));
vi.mock('../components/LessonSelector', () => ({ default: () => null }));
vi.mock('../components/PlayAllButton', () => ({ default: () => null }));

import PronunciationView from './PronunciationView';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.recorder.state = {
    isRecording: false,
    hasRecording: false,
    recordingBlob: null,
    error: '',
    startRecording: vi.fn(),
    stopRecording: vi.fn(),
    playRecording: vi.fn(),
    clearRecording: vi.fn(),
  };
  mocks.apiRequest.mockResolvedValue({
    transcript: 'あ',
    transcriptMatch: 1,
    model: 'test',
    feedback: 'OK',
    limitation: 'test',
  });
});

describe('PronunciationView', () => {
  it('automatically assesses the recording when it finishes', async () => {
    const blob = new Blob(['recording'], { type: 'audio/webm' });
    const { rerender } = render(<PronunciationView />);

    expect(screen.queryByText('Đọc xong sẽ tự động chấm')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '🎤 Ghi âm' }));
    expect(mocks.recorder.state.startRecording).toHaveBeenCalledOnce();

    mocks.recorder.state = { ...mocks.recorder.state, hasRecording: true, recordingBlob: blob };
    rerender(<PronunciationView />);

    await waitFor(() => expect(mocks.apiRequest).toHaveBeenCalledOnce());
    const form = mocks.apiRequest.mock.calls[0][1].body as FormData;
    expect(form.get('target')).toBe('あ');
    const submittedAudio = form.get('audio') as File;
    expect(submittedAudio.name).toBe('recording');
    expect(submittedAudio.type).toBe(blob.type);
    expect(submittedAudio.size).toBe(blob.size);
    expect(await screen.findByText('100%')).toBeInTheDocument();
  });
});
