import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAudioRecorder } from '../useAudioRecorder';

let inputLevel = 0;
let getUserMediaMock: ReturnType<typeof vi.fn>;

class MockAnalyser {
  fftSize = 0;

  getFloatTimeDomainData(samples: Float32Array) {
    samples.fill(inputLevel);
  }
}

class MockAudioContext {
  state: AudioContextState = 'running';

  async resume() {}

  createAnalyser() {
    return new MockAnalyser();
  }

  createMediaStreamSource() {
    return { connect: vi.fn() };
  }

  async close() {
    this.state = 'closed';
  }
}

class MockMediaRecorder {
  static isTypeSupported = () => true;
  state: RecordingState = 'inactive';
  mimeType = 'audio/webm';
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  onstop: ((event: Event) => void) | null = null;

  constructor(_stream: MediaStream, _options?: MediaRecorderOptions) {}

  start() {
    this.state = 'recording';
  }

  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['recording']) } as BlobEvent);
    this.onstop?.(new Event('stop'));
  }
}

describe('useAudioRecorder', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    inputLevel = 0;
    vi.stubGlobal('AudioContext', MockAudioContext);
    vi.stubGlobal('MediaRecorder', MockMediaRecorder);
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:recording'),
      revokeObjectURL: vi.fn(),
    });

    const stream = { getTracks: () => [{ stop: vi.fn() }] };
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: (getUserMediaMock = vi.fn().mockResolvedValue(stream)),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('auto-stops after speech ends but does not stop during initial silence', async () => {
    const { result } = renderHook(() => useAudioRecorder('builtin-mic'));

    await act(async () => {
      await result.current.startRecording();
      await Promise.resolve();
    });
    expect(getUserMediaMock).toHaveBeenCalledWith({
      audio: { deviceId: { exact: 'builtin-mic' } },
    });
    expect(result.current.isRecording).toBe(true);

    act(() => vi.advanceTimersByTime(1500));
    expect(result.current.isRecording).toBe(true);

    inputLevel = 0.1;
    act(() => vi.advanceTimersByTime(200));
    inputLevel = 0;

    act(() => vi.advanceTimersByTime(1200));
    expect(result.current.isRecording).toBe(true);

    act(() => vi.advanceTimersByTime(100));
    expect(result.current.isRecording).toBe(false);
    expect(result.current.hasRecording).toBe(true);
  });
});
