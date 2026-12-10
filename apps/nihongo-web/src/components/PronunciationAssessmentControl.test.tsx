import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  useAudioRecorder: vi.fn(),
  recorder: {
    state: {} as {
      isRecording: boolean;
      hasRecording: boolean;
      recordingBlob: Blob | null;
      error: string;
      startRecording: ReturnType<typeof vi.fn>;
      stopRecording: ReturnType<typeof vi.fn>;
      clearRecording: ReturnType<typeof vi.fn>;
    },
  },
}));

vi.mock('../hooks/useAudioRecorder', () => ({
  useAudioRecorder: (audioDeviceId: string) => {
    mocks.useAudioRecorder(audioDeviceId);
    return mocks.recorder.state;
  },
}));
vi.mock('../lib/api-client', () => ({ apiRequest: mocks.apiRequest }));

import PronunciationAssessmentControl from './PronunciationAssessmentControl';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.recorder.state = {
    isRecording: false,
    hasRecording: false,
    recordingBlob: null,
    error: '',
    startRecording: vi.fn(),
    stopRecording: vi.fn(),
    clearRecording: vi.fn(),
  };
  mocks.apiRequest.mockResolvedValue({
    transcript: '私',
    transcriptMatch: 1,
  });
});

describe('PronunciationAssessmentControl', () => {
  it('uses the selected microphone and refreshes device labels after recording starts', () => {
    const onRecordingStarted = vi.fn();
    const props = {
      target: '私',
      ariaLabel: 'Ghi âm và chấm phát âm 私',
      buttonClassName: 'record-button',
      audioDeviceId: 'microphone-1',
      onRecordingStarted,
    };
    const { rerender } = render(<PronunciationAssessmentControl {...props} />);

    expect(mocks.useAudioRecorder).toHaveBeenLastCalledWith('microphone-1');
    expect(onRecordingStarted).not.toHaveBeenCalled();

    mocks.recorder.state = { ...mocks.recorder.state, isRecording: true };
    rerender(<PronunciationAssessmentControl {...props} />);

    expect(onRecordingStarted).toHaveBeenCalledOnce();
  });

  it('automatically sends a completed recording for the selected text', async () => {
    const blob = new Blob(['voice'], { type: 'audio/webm' });
    const { rerender } = render(
      <PronunciationAssessmentControl
        target="私"
        ariaLabel="Ghi âm và chấm phát âm 私"
        buttonClassName="record-button"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ghi âm và chấm phát âm 私' }));
    expect(mocks.recorder.state.startRecording).toHaveBeenCalledOnce();

    mocks.recorder.state = {
      ...mocks.recorder.state,
      hasRecording: true,
      recordingBlob: blob,
    };
    rerender(
      <PronunciationAssessmentControl
        target="私"
        ariaLabel="Ghi âm và chấm phát âm 私"
        buttonClassName="record-button"
      />,
    );

    await waitFor(() => expect(mocks.apiRequest).toHaveBeenCalledOnce());
    const form = mocks.apiRequest.mock.calls[0][1].body as FormData;
    expect(form.get('target')).toBe('私');
    expect(form.get('audio')).toMatchObject({
      name: 'recording',
      type: 'audio/webm',
      size: blob.size,
    });
    expect(await screen.findByText('100%')).toBeInTheDocument();
  });
});
