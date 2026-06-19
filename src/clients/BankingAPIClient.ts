import Anthropic from '@anthropic-ai/sdk';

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
  private readonly client: Anthropic;

  constructor(
    apiKey: string | undefined = process.env.ANTHROPIC_API_KEY,
    _unused: string | undefined = undefined,
    timeoutMs: number = 30_000,
  ) {
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set');
    this.client = new Anthropic({ apiKey, timeout: timeoutMs });
  }

  async generateTests(payload: GenerateTestsPayload): Promise<GenerateTestsResponse> {
    try {
      const stream = this.client.messages.stream({
        model: 'claude-opus-4-8',
        max_tokens: 16_000,
        thinking: { type: 'adaptive' },
        system: `You are an expert test engineer. Generate a complete, runnable test suite for the provided source code using the ${payload.framework} framework. Return ONLY the test code with no additional explanations or markdown.`,
        messages: [{ role: 'user', content: `File: ${payload.filePath}\n\n${payload.sourceCode}` }],
      });
      const message = await stream.finalMessage();
      const textBlock = message.content.find(b => b.type === 'text');
      if (!textBlock || textBlock.type !== 'text') {
        throw new BankingAPIClientError(undefined, 'Claude returned no text content');
      }
      return { testCode: textBlock.text };
    } catch (err) {
      if (err instanceof BankingAPIClientError) throw err;
      if (err instanceof Error && 'status' in err) {
        const status = (err as { status?: number }).status;
        throw new BankingAPIClientError(status, `Claude API error${status ? ` (${status})` : ''}: ${err.message}`);
      }
      throw err;
    }
  }
}
