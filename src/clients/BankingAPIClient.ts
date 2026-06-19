import Groq from 'groq-sdk';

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
  private readonly client: Groq;

  constructor(
    apiKey: string | undefined = process.env.GROQ_API_KEY,
    _unused: string | undefined = undefined,
    timeoutMs: number = 30_000,
  ) {
    if (!apiKey) throw new Error('GROQ_API_KEY is not set');
    this.client = new Groq({ apiKey, timeout: timeoutMs });
  }

  async generateTests(payload: GenerateTestsPayload): Promise<GenerateTestsResponse> {
    try {
      const completion = await this.client.chat.completions.create({
        model: 'llama-3.3-70b-versatile',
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
      });

      const text = completion.choices[0]?.message?.content;
      if (!text) {
        throw new BankingAPIClientError(undefined, 'Groq returned no text content');
      }
      return { testCode: text };
    } catch (err) {
      if (err instanceof BankingAPIClientError) throw err;
      if (err instanceof Error && 'status' in err) {
        const status = (err as { status?: number }).status;
        throw new BankingAPIClientError(status, `Groq API error${status ? ` (${status})` : ''}: ${err.message}`);
      }
      throw err;
    }
  }
}
