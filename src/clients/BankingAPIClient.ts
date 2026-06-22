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
  private readonly model: string;

  constructor(
    apiKey: string | undefined = process.env.BANK_API_KEY,
    baseUrl: string | undefined = process.env.BANK_API_ENDPOINT,
    timeoutMs: number = 30_000,
  ) {
    if (!apiKey) throw new Error('BANK_API_KEY is not set');
    if (!baseUrl) throw new Error('BANK_API_ENDPOINT is not set');

    this.model = process.env.AI_MODEL ?? 'gpt-oss-120b';
    this.http = axios.create({
      baseURL: baseUrl,
      timeout: timeoutMs,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
    });
  }

  async generateTests(payload: GenerateTestsPayload): Promise<GenerateTestsResponse> {
    try {
      const response = await this.http.post('', {
        model: this.model,
        messages: [
          {
            role: 'system',
            content: `You are an expert test engineer. Generate a complete, runnable test suite for the provided source code using the ${payload.framework} framework. Return ONLY the test code with no additional explanations or markdown.`,
          },
          {
            role: 'user',
            content: `File: ${payload.filePath}\n\n${payload.sourceCode}`,
          },
        ],
        temperature: 0.7,
        max_tokens: 2000,
        top_p: 1,
        frequency_penalty: 0,
        presence_penalty: 0,
      });

      const text = response.data?.choices?.[0]?.message?.content;
      if (!text) {
        throw new BankingAPIClientError(undefined, 'AI returned no text content');
      }
      return { testCode: text };
    } catch (err) {
      if (err instanceof BankingAPIClientError) throw err;
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        const detail = err.response?.data?.error?.message ?? err.message;
        throw new BankingAPIClientError(status, `AI API error${status ? ` (${status})` : ''}: ${detail}`);
      }
      throw err;
    }
  }
}
