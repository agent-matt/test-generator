import Groq from 'groq-sdk';
import { BankingAPIClient, BankingAPIClientError } from '../clients/BankingAPIClient';

jest.mock('groq-sdk');
const MockedGroq = Groq as jest.MockedClass<typeof Groq>;

const FAKE_KEY = 'test-groq-key-xyz';

describe('BankingAPIClient - Issue #2', () => {
  let mockCreate: jest.Mock;

  beforeEach(() => {
    mockCreate = jest.fn();
    MockedGroq.mockImplementation(() => ({
      chat: { completions: { create: mockCreate } },
    }) as never);
  });

  afterEach(() => jest.clearAllMocks());

  it('throws if GROQ_API_KEY is missing', () => {
    expect(() => new BankingAPIClient(undefined)).toThrow('GROQ_API_KEY is not set');
  });

  it('constructs Groq client with the provided apiKey', () => {
    new BankingAPIClient(FAKE_KEY);
    expect(MockedGroq).toHaveBeenCalledWith(
      expect.objectContaining({ apiKey: FAKE_KEY }),
    );
  });

  it('never logs or exposes the api key in error messages', async () => {
    const apiErr = Object.assign(new Error('Network Error'), { status: 500 });
    mockCreate.mockRejectedValue(apiErr);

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
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: 'test("foo", () => {})' } }],
    });

    const client = new BankingAPIClient(FAKE_KEY);
    const result = await client.generateTests({ framework: 'playwright', filePath: 'src/foo.ts', sourceCode: 'const x = 1' });
    expect(result.testCode).toBe('test("foo", () => {})');
  });

  it('throws BankingAPIClientError with status code on API error', async () => {
    const apiErr = Object.assign(new Error('Bad Request'), { status: 400 });
    mockCreate.mockRejectedValueOnce(apiErr);

    const client = new BankingAPIClient(FAKE_KEY);
    await expect(
      client.generateTests({ framework: 'junit', filePath: 'Foo.java', sourceCode: 'class Foo {}' }),
    ).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining('400') });
  });

  it('calls completions.create with the correct framework in system prompt', async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: 'test("a", () => {})' } }],
    });

    const client = new BankingAPIClient(FAKE_KEY);
    await client.generateTests({ framework: 'playwright', filePath: 'a.ts', sourceCode: 'const a = 1' });

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'llama-3.3-70b-versatile',
        messages: expect.arrayContaining([
          expect.objectContaining({ role: 'system', content: expect.stringContaining('playwright') }),
          expect.objectContaining({ role: 'user', content: expect.stringContaining('const a = 1') }),
        ]),
      }),
    );
  });

  it('throws BankingAPIClientError when Groq returns no text content', async () => {
    mockCreate.mockResolvedValueOnce({ choices: [{ message: { content: null } }] });

    const client = new BankingAPIClient(FAKE_KEY);
    await expect(
      client.generateTests({ framework: 'playwright', filePath: 'f.ts', sourceCode: 'x' }),
    ).rejects.toThrow('Groq returned no text content');
  });
});
