import Anthropic from '@anthropic-ai/sdk';
import { BankingAPIClient, BankingAPIClientError } from '../clients/BankingAPIClient';

jest.mock('@anthropic-ai/sdk');
const MockedAnthropic = Anthropic as jest.MockedClass<typeof Anthropic>;
// Use the real APIError class so instanceof checks in the production code work
const RealAPIError = (jest.requireActual('@anthropic-ai/sdk') as typeof import('@anthropic-ai/sdk')).default.APIError;

const FAKE_KEY = 'test-api-key-xyz';

describe('BankingAPIClient - Issue #2', () => {
  let mockStream: jest.Mock;
  let mockFinalMessage: jest.Mock;

  beforeEach(() => {
    mockFinalMessage = jest.fn();
    mockStream = jest.fn().mockReturnValue({ finalMessage: mockFinalMessage });
    MockedAnthropic.mockImplementation(() => ({
      messages: { stream: mockStream },
    }) as never);
  });

  afterEach(() => jest.clearAllMocks());

  it('throws if ANTHROPIC_API_KEY is missing', () => {
    expect(() => new BankingAPIClient(undefined)).toThrow('ANTHROPIC_API_KEY is not set');
  });

  it('constructs Anthropic client with the provided apiKey', () => {
    new BankingAPIClient(FAKE_KEY);
    expect(MockedAnthropic).toHaveBeenCalledWith(
      expect.objectContaining({ apiKey: FAKE_KEY }),
    );
  });

  it('never logs or exposes the api key in error messages', async () => {
    const apiErr = new RealAPIError(500, { error: { message: 'Internal' } } as never, 'Internal server error', new Headers());
    mockStream.mockReturnValue({ finalMessage: jest.fn().mockRejectedValue(apiErr) });

    const client = new BankingAPIClient(FAKE_KEY);
    let caught: Error | undefined;
    try {
      await client.generateTests({ framework: 'playwright', filePath: 'f.ts', sourceCode: 'x' });
    } catch (e) {
      caught = e as Error;
    }

    expect(caught).toBeDefined();
    expect(caught?.message).not.toContain(FAKE_KEY);
  });

  it('returns testCode on successful response', async () => {
    mockFinalMessage.mockResolvedValueOnce({
      content: [{ type: 'text', text: 'test("foo", () => {})' }],
    });

    const client = new BankingAPIClient(FAKE_KEY);
    const result = await client.generateTests({ framework: 'playwright', filePath: 'src/foo.ts', sourceCode: 'const x = 1' });
    expect(result.testCode).toBe('test("foo", () => {})');
  });

  it('throws BankingAPIClientError with status code on API error', async () => {
    const apiErr = new RealAPIError(400, { error: { message: 'bad request' } } as never, 'bad request', new Headers());
    mockStream.mockReturnValue({ finalMessage: jest.fn().mockRejectedValue(apiErr) });

    const client = new BankingAPIClient(FAKE_KEY);
    await expect(
      client.generateTests({ framework: 'junit', filePath: 'Foo.java', sourceCode: 'class Foo {}' }),
    ).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining('400') });
  });

  it('calls messages.stream with the correct framework in system prompt', async () => {
    mockFinalMessage.mockResolvedValueOnce({
      content: [{ type: 'text', text: 'test("a", () => {})' }],
    });

    const client = new BankingAPIClient(FAKE_KEY);
    await client.generateTests({ framework: 'playwright', filePath: 'a.ts', sourceCode: 'const a = 1' });

    expect(mockStream).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'claude-opus-4-8',
        system: expect.stringContaining('playwright'),
        messages: expect.arrayContaining([
          expect.objectContaining({ role: 'user', content: expect.stringContaining('const a = 1') }),
        ]),
      }),
    );
  });

  it('throws BankingAPIClientError when Claude returns no text content', async () => {
    mockFinalMessage.mockResolvedValueOnce({ content: [{ type: 'thinking', thinking: 'hmm' }] });

    const client = new BankingAPIClient(FAKE_KEY);
    await expect(
      client.generateTests({ framework: 'playwright', filePath: 'f.ts', sourceCode: 'x' }),
    ).rejects.toThrow('Claude returned no text content');
  });
});
