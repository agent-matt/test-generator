import axios from 'axios';
import { BankingAPIClient, BankingAPIClientError } from '../clients/BankingAPIClient';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const FAKE_URL = 'https://bank.internal/v1/chat';
const FAKE_KEY = 'test-api-key-xyz';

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

  it('throws if BANK_API_ENDPOINT is missing', () => {
    expect(() => new BankingAPIClient('', FAKE_KEY)).toThrow('BANK_API_ENDPOINT is not set');
  });

  it('throws if BANK_API_KEY is missing', () => {
    expect(() => new BankingAPIClient(FAKE_URL, '')).toThrow('BANK_API_KEY is not set');
  });

  it('passes x-api-key header to axios.create', () => {
    new BankingAPIClient(FAKE_URL, FAKE_KEY);
    expect(mockedAxios.create).toHaveBeenCalledWith(
      expect.objectContaining({ headers: expect.objectContaining({ 'x-api-key': FAKE_KEY }) }),
    );
  });

  it('never logs or exposes the api key in error messages', async () => {
    const axiosErr = Object.assign(new Error('Network Error'), {
      _isAxiosError: true,
      response: undefined,
      message: 'Network Error',
    });
    // Network errors are retried (MAX_RETRIES=2), so mock all 3 attempts
    mockPost.mockRejectedValue(axiosErr);

    const client = new BankingAPIClient(FAKE_URL, FAKE_KEY);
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
    mockPost.mockResolvedValueOnce({ data: { testCode: 'test("foo", () => {})' } });
    const client = new BankingAPIClient(FAKE_URL, FAKE_KEY);
    const result = await client.generateTests({ framework: 'playwright', filePath: 'src/foo.ts', sourceCode: 'const x = 1' });
    expect(result.testCode).toBe('test("foo", () => {})');
  });

  it('throws BankingAPIClientError with status code on HTTP error', async () => {
    const axiosErr = Object.assign(new Error('Bad Request'), {
      _isAxiosError: true,
      response: { status: 400, data: { message: 'invalid payload' } },
    });
    mockPost.mockRejectedValueOnce(axiosErr);

    const client = new BankingAPIClient(FAKE_URL, FAKE_KEY);
    await expect(
      client.generateTests({ framework: 'junit', filePath: 'Foo.java', sourceCode: 'class Foo {}' }),
    ).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining('400') });
  });

  it('posts to /generate with the correct payload shape', async () => {
    mockPost.mockResolvedValueOnce({ data: { testCode: '' } });
    const client = new BankingAPIClient(FAKE_URL, FAKE_KEY);
    await client.generateTests({ framework: 'playwright', filePath: 'a.ts', sourceCode: 'const a = 1' });
    expect(mockPost).toHaveBeenCalledWith('/generate', {
      framework: 'playwright',
      filePath: 'a.ts',
      sourceCode: 'const a = 1',
    });
  });
});
