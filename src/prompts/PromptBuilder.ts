import * as fs from 'fs';
import * as path from 'path';
import type { GenerateTestsPayload } from '../clients/BankingAPIClient';

export type { GenerateTestsPayload };

export class PromptBuilderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PromptBuilderError';
  }
}

export class PromptBuilder {
  build(framework: string, filePath: string): GenerateTestsPayload {
    const resolved = path.resolve(filePath);

    if (!fs.existsSync(resolved)) {
      throw new PromptBuilderError(`File not found: ${resolved}`);
    }

    const sourceCode = fs.readFileSync(resolved, 'utf-8');

    if (sourceCode.trim().length === 0) {
      throw new PromptBuilderError(`File is empty: ${resolved}`);
    }

    return {
      framework,
      filePath: resolved,
      sourceCode,
    };
  }
}
