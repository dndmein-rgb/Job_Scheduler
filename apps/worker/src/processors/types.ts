export type ProcessorContext = {
  jobId: string;
  tenantId: string;
  payload: unknown;
  /** Writes 0–100 to the job row so the UI can show a progress bar. */
  reportProgress: (percent: number) => Promise<void>;
};

export type ProcessorResult = Record<string, unknown>;

export type Processor = (ctx: ProcessorContext) => Promise<ProcessorResult>;