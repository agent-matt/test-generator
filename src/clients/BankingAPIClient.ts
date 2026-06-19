import axios, { AxiosInstance } from 'axios';

export interface GenerateTestsPayload {
  framework: string;
  filePath: string;
  sourceCode: string;
}

export interface GenerateTestsResponse {
  testCode: string;
}

export class BankingAPIClientError extends Error {
  constructor(public readonly statusCode: number | undefined, message: string) {
    super(message);
    this.name = 'BankingAPIClientError';
  }
}

export class BankingAPIClient {
  private readonly http: AxiosInstance;

  constructor(
    baseUrl: string = process.env.BANK_API_ENDPOINT ?? '',
    apiKey: string = process.env.BANK_API_KEY ?? '',
    timeoutMs: number = 30_000,
  ) {
    if (!baseUrl) throw new Error('BANK_API_ENDPOINT is not set');
    if (!apiKey) throw new Error('BANK_API_KEY is not set');

    this.http = axios.create({
      baseURL: baseUrl,
      timeout: timeoutMs,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
      },
    });
  }

  async generateTests(payload: GenerateTestsPayload): Promise<GenerateTestsResponse> {
    try {
      const response = await this.http.post<GenerateTestsResponse>('/generate', payload);
      return response.data;
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        const detail = err.response?.data?.message ?? err.message;
        throw new BankingAPIClientError(status, `Banking API error${status ? ` (${status})` : ''}: ${detail}`);
      }
      throw err;
    }
  }
}
