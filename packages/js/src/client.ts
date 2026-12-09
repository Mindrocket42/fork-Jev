import { containsSecret, redactSecrets, redactString } from './redact.js';
import type { Answer, Questions } from './questions.js';

export const DEFAULT_ENDPOINT = 'https://openrouter.ai/api/alpha/decisions';
export const DEFAULT_MODEL = 'typesafe/jev-1.14';
export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

export type SystemOneRequest = {
  state: unknown;
  questions: Questions;
  model?: string;
};

export type SystemOneResponse = {
  model: string;
  answers: Record<string, Answer>;
  usage?: { input_tokens?: number; output_tokens?: number };
};

export type SystemOneFn = (req: SystemOneRequest) => Promise<SystemOneResponse>;

export type ClientOptions = {
  apiKey?: string;
  model?: string;
  fetch?: FetchLike;
  retries?: number;
};

export async function resolveApiKey(explicit?: string): Promise<string | undefined> {
  if (explicit?.trim()) return explicit.trim();
  if (/^(1|true|yes)$/i.test(process.env.JEV_OFFLINE?.trim() ?? '')) return undefined;
  return process.env.OPENROUTER_API_KEY?.trim() || undefined;
}

export function keyIsConfigured(key?: string): boolean {
  return Boolean(key && key.length >= 8);
}

export function describeKeySource(): 'env' | 'none' {
  if (/^(1|true|yes)$/i.test(process.env.JEV_OFFLINE?.trim() ?? '')) return 'none';
  return process.env.OPENROUTER_API_KEY?.trim() ? 'env' : 'none';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export class OpenRouterError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'OpenRouterError';
    this.status = status;
  }
}

function decisionText(value: unknown): string {
  return typeof value === 'string' ? value : (JSON.stringify(value) ?? '');
}

function decisionQuestion(question: Questions[string]) {
  const { criteria } = question;
  return {
    ...question,
    instructions: decisionText(question.instructions),
    criteria: Array.isArray(criteria)
      ? criteria.map(decisionText)
      : criteria && Object.fromEntries(Object.entries(criteria).map(([key, value]) => [key, decisionText(value)])),
  };
}

function isUnitNumber(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 1;
}

function validateDecisions(data: SystemOneResponse, questions: Questions): SystemOneResponse {
  const invalid = () => new OpenRouterError(502, 'OpenRouter returned invalid typed answers.');
  const answers = data?.answers;
  if (typeof data?.model !== 'string') throw invalid();
  if (!answers || typeof answers !== 'object' || Array.isArray(answers) ||
      Object.keys(answers).length !== Object.keys(questions).length) throw invalid();
  for (const [id, question] of Object.entries(questions)) {
    const answer = Object.hasOwn(answers, id) ? answers[id] : undefined;
    if (!answer || answer.type !== question.type) throw invalid();
    if (answer.type === 'noul' && !isUnitNumber(answer.noul)) throw invalid();
    if (answer.type === 'score' && question.type === 'score') {
      const { score, confidence } = answer;
      if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > question.criteria.length - 1 ||
          (confidence !== undefined && !isUnitNumber(confidence))) throw invalid();
    }
    if (answer.type === 'choice' && question.type === 'choice') {
      const { choice, confidence, probabilities } = answer;
      const criteria = Object.keys(question.criteria);
      if (typeof choice !== 'string' || !criteria.includes(choice) || !isUnitNumber(confidence) ||
          !probabilities || typeof probabilities !== 'object' || Array.isArray(probabilities) ||
          Object.keys(probabilities).length !== criteria.length ||
          !criteria.every((id) => Object.hasOwn(probabilities, id) && isUnitNumber(probabilities[id]))) {
        throw invalid();
      }
    }
  }
  return data;
}

export async function systemOne(
  req: SystemOneRequest,
  opts: ClientOptions = {},
): Promise<SystemOneResponse> {
  const apiKey = await resolveApiKey(opts.apiKey);
  if (!apiKey || !keyIsConfigured(apiKey)) {
    throw new OpenRouterError(
      401,
      'Set OPENROUTER_API_KEY to enable live decisions.',
    );
  }

  const model = req.model || opts.model || DEFAULT_MODEL;
  const fetchFn = opts.fetch ?? fetch;
  const retries = opts.retries ?? 3;
  const body = JSON.stringify({
    model,
    state: decisionText(redactSecrets(req.state)),
    questions: Object.fromEntries(Object.entries(req.questions).map(([id, question]) => [id, decisionQuestion(question)])),
  });
  if (body.includes(apiKey) || containsSecret(body)) {
    throw new OpenRouterError(400, 'Refusing to send data that still looks like it contains a secret.');
  }

  let lastError: Error | undefined;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const res = await fetchFn(DEFAULT_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body,
    });

    if (res.status === 429 || res.status === 529) {
      const retryAfter = res.headers.get('retry-after');
      const wait = retryAfter && Number(retryAfter) > 0 ? Number(retryAfter) * 1000 : 250 * 2 ** attempt;
      if (attempt < retries) await sleep(wait);
      continue;
    }

    const text = await res.text();
    const safeText = redactString(text.replaceAll(apiKey, '[REDACTED]'));
    if (!res.ok) {
      lastError = new OpenRouterError(res.status, `OpenRouter API ${res.status}: ${safeText.slice(0, 400)}`);
      if (res.status >= 500 && attempt < retries) {
        await sleep(250 * 2 ** attempt);
        continue;
      }
      throw lastError;
    }

    if (text.includes(apiKey)) throw new OpenRouterError(502, `OpenRouter returned the API key in its response.`);
    let parsed: SystemOneResponse;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new OpenRouterError(502, `OpenRouter API returned non-JSON: ${safeText.slice(0, 200)}`);
    }
    return validateDecisions(parsed, req.questions);
  }

  throw lastError ?? new OpenRouterError(429, `OpenRouter API rate limited after retries.`);
}

export function createClient(opts: ClientOptions = {}): SystemOneFn {
  return (req) => systemOne(req, opts);
}
