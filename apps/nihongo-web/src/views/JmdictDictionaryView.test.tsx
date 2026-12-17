import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const jmdict = vi.hoisted(() => ({ searchJmdict: vi.fn() }));
vi.mock('../api', () => jmdict);

import JmdictDictionaryView from './JmdictDictionaryView';

beforeEach(() => vi.clearAllMocks());

describe('JmdictDictionaryView', () => {
  it('searches and displays the imported English dictionary entry with attribution', async () => {
    jmdict.searchJmdict.mockResolvedValue({
      data: [{
        entSeq: 100,
        writtenForms: ['烏賊'],
        readingForms: ['いか'],
        entryData: {
          senses: [{
            partOfSpeech: ['n'],
            fields: [],
            misc: [],
            info: [],
            glosses: [{ text: 'squid' }],
          }],
        },
      }],
      total: 1,
      page: 1,
      limit: 20,
    });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <JmdictDictionaryView initialQuery="いか" />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('squid')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '烏賊' })).toBeInTheDocument();
    expect(screen.getByText(/CC BY-SA 4.0/)).toBeInTheDocument();
    expect(jmdict.searchJmdict).toHaveBeenCalledWith('いか', 1, 20);
  });
});
