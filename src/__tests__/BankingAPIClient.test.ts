import axios from 'axios';
import { BankingAPIClient, BankingAPIClientError } from '../clients/BankingAPIClient';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const FAKE_KEY = 'test-api-key-xyz';
const FAKE_URL = 'https://ai4devs.group.echonet/api/v1/chat/completions';

describe('BankingAPIClient - Issue #2', () => {
  let mockPost: jest.Mock;

  beforeEach(() => {
    mockPost = jest.fn();
    mockedAxios.create.mockReturnValue({ post: mockPost } as never);
    jest.spyOn(axios, 'isAxiosError').mockImplementation(
      (err: unknown) => (err as { _isAxiosError?: boolean })._isAxiosError === true,
    );
  });

  afterEach(() => jest.clearAllMocks());

  it('throws if BANK_API_KEY is missing', () => {
    expect(() => new BankingAPIClient(undefined, FAKE_URL)).toThrow('BANK_API_KEY is not set');
  });

  it('throws if BANK_API_ENDPOINT is missing', () => {
    expect(() => new BankingAPIClient(FAKE_KEY, undefined)).toThrow('BANK_API_ENDPOINT is not set');
  });

  it('constructs axios instance with Bearer authorization header', () => {
    new BankingAPIClient(FAKE_KEY, FAKE_URL);
    expect(mockedAxios.create).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: `Bearer ${FAKE_KEY}` }),
      }),
    );
  });

  it('never logs or exposes the api key in error messages', async () => {
    const axiosErr = Object.assign(new Error('Network Error'), {
      _isAxiosError: true,
      response: undefined,
    });
    mockPost.mockRejectedValue(axiosErr);

    const client = new BankingAPIClient(FAKE_KEY, FAKE_URL);
    let caught: Error | undefined;
    try {
      await client.generateTests({ framework: 'playwright', filePath: 'f.ts', sourceCode: 'x' });
    } catch (e) {
      caught = e as Error;
    }

    expect(caught).toBeInstanceOf(BankingAPIClientError);
    expect(caught?.message).not.toContain(FAKE_KEY);
  });

  it('returns testCode on successful response', async () => {
    mockPost.mockResolvedValueOnce({
      data: { choices: [{ message: { content: 'test("foo", () => {})' } }] },
    });

    const client = new BankingAPIClient(FAKE_KEY, FAKE_URL);
    const result = await client.generateTests({ framework: 'playwright', filePath: 'src/foo.ts', sourceCode: 'const x = 1' });
    expect(result.testCode).toBe('test("foo", () => {})');
  });

  it('throws BankingAPIClientError with status code on HTTP error', async () => {
    const axiosErr = Object.assign(new Error('Bad Request'), {
      _isAxiosError: true,
      response: { status: 400, data: { error: { message: 'invalid payload' } } },
    });
    mockPost.mockRejectedValueOnce(axiosErr);

    const client = new BankingAPIClient(FAKE_KEY, FAKE_URL);
    await expect(
      client.generateTests({ framework: 'junit', filePath: 'Foo.java', sourceCode: 'class Foo {}' }),
    ).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining('400') });
  });

  it('throws BankingAPIClientError when AI returns no text content', async () => {
    mockPost.mockResolvedValueOnce({ data: { choices: [{ message: { content: null } }] } });

    const client = new BankingAPIClient(FAKE_KEY, FAKE_URL);
    await expect(
      client.generateTests({ framework: 'playwright', filePath: 'f.ts', sourceCode: 'x' }),
    ).rejects.toThrow('AI returned no text content');
  });

  it('calls post with messages containing the correct framework and source code', async () => {
    mockPost.mockResolvedValueOnce({
      data: { choices: [{ message: { content: 'test("a", () => {})' } }] },
    });

    const client = new BankingAPIClient(FAKE_KEY, FAKE_URL);
    await client.generateTests({ framework: 'playwright', filePath: 'a.ts', sourceCode: 'const a = 1' });

    expect(mockPost).toHaveBeenCalledWith('', expect.objectContaining({
      messages: expect.arrayContaining([
        expect.objectContaining({ role: 'system', content: expect.stringContaining('playwright') }),
        expect.objectContaining({ role: 'user', content: expect.stringContaining('const a = 1') }),
      ]),
    }));
  });
});
