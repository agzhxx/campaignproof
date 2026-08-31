export type TranscriptResult = {
  text: string;
  segments?: Array<{ startMs: number; endMs: number; text: string }>;
  provider: string;
  costMinor: number;
};

export interface TranscriptProvider {
  transcribe(input: {
    bucket: string;
    storageKey: string;
  }): Promise<TranscriptResult>;
}

export interface SemanticReviewProvider {
  review(input: { caption: string; transcript?: string }): Promise<{
    findings: Array<{
      title: string;
      explanation: string;
      confidence?: number;
    }>;
    provider: string;
    costMinor: number;
  }>;
}

export function paidReviewConfiguration() {
  return {
    transcriptionEnabled: process.env.TRANSCRIPTION_ENABLED === 'true',
    semanticReviewEnabled: process.env.SEMANTIC_REVIEW_ENABLED === 'true',
    maxCostMinor: Math.max(
      0,
      Number(process.env.AUTOMATED_REVIEW_MAX_COST_MINOR ?? 0) || 0,
    ),
  };
}
