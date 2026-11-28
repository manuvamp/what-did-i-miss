import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnthropicProvider } from '../../backend/src/llm/AnthropicProvider';
import { config } from '../../backend/src/config';
import { StructuredContext } from '../../backend/src/llm/types';

const context: StructuredContext = {
  positionMs: 0,
  missedWindow: { startMs: 0, endMs: 0 },
  subtitles: [],
  currentScene: null,
  events: [],
  clues: [],
  priorContext: [],
  characters: [],
  characterStates: [],
  objects: [],
  storyState: null,
  frames: []
};

const originalApiKey = config.anthropic.apiKey;

beforeEach(() => {
  config.anthropic.apiKey = 'test-key';
});

afterEach(() => {
  config.anthropic.apiKey = originalApiKey;
  vi.unstubAllGlobals();
});

describe('Anthropic Messages API provider', () => {
  it('sends the Messages API headers and parses text after a thinking block', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      content: [
        { type: 'thinking', thinking: '' },
        { type: 'text', text: '{"answer":"Nothing has happened yet."}' }
      ]
    })));
    vi.stubGlobal('fetch', fetchMock);

    const result = await new AnthropicProvider().answerQuestion('What happened?', context);

    expect(result).toEqual({ answer: 'Nothing has happened yet.', spoilerChecked: true });
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/v1\/messages$/);
    expect(request.headers).toEqual({
      'content-type': 'application/json',
      'x-api-key': 'test-key',
      'anthropic-version': '2023-06-01'
    });
    expect(JSON.parse(request.body)).toMatchObject({
      model: config.anthropic.model,
      max_tokens: 400,
      messages: [{ role: 'user', content: expect.any(String) }]
    });
  });

  it('joins multiple text blocks before parsing JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      content: [
        { type: 'text', text: '{"answer":' },
        { type: 'text', text: '"Nothing yet."}' }
      ]
    }))));

    const result = await new AnthropicProvider().answerQuestion('What happened?', context);

    expect(result.answer).toBe('Nothing yet.');
  });

  it('rejects a response without text content', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      content: [{ type: 'thinking', thinking: '' }]
    }))));

    await expect(new AnthropicProvider().answerQuestion('What happened?', context))
      .rejects.toThrow('Anthropic returned no text content');
  });
});
