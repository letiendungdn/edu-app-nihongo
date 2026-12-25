import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const speech = vi.hoisted(() => ({ playAudio: vi.fn() }));
vi.mock('../utils/speech', () => speech);

import SynonymsView from './SynonymsView';

describe('SynonymsView', () => {
  it('plays the reading when the answer word is clicked', () => {
    render(<SynonymsView />);

    fireEvent.click(screen.getByRole('button', { name: 'Nghe phát âm 温暖' }));

    expect(speech.playAudio).toHaveBeenCalledWith('おんだん');
  });
});
