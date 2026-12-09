import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeKeySource, systemOne, OpenRouterError } from '../dist/client.js';

const savedEnv = {
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
  JEV_OFFLINE: process.env.JEV_OFFLINE,
};

function restoreEnv() {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

function responses(answers) {
  return { model: "typesafe/jev-1.14", answers };
}

function jsonResponse(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

test('systemOne redacts secrets in the request body and never sends them', async () => {
  const bodies = [];
  const fetch = async (_url, init) => {
    bodies.push(init.body);
    return jsonResponse(200, responses({ ok: { type: 'noul', noul: 0.9 } }));
  };

  await systemOne(
    {
      state: { note: 'here is apikey_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' },
      questions: { ok: { type: 'noul', instructions: 'ok?' } },
    },
    { apiKey: 'test-key-value', fetch },
  );

  assert.equal(bodies.length, 1);
  assert.equal(bodies[0].includes('apikey_'), false);
  assert.equal(bodies[0].includes('[REDACTED]'), true);
  assert.equal(bodies[0].includes('test-key-value'), false);
});

test('OpenRouter Decisions preserves native choice and rubric answers', async () => {
  const questions = {
    route: { type: 'choice', criteria: { billing: 'Billing' }, instructions: { question: 'Route?' } },
    urgency: { type: 'score', criteria: ['Low', 'Medium', 'High'], instructions: 'How urgent?' },
  };
  const answers = {
    route: { type: 'choice', choice: 'billing', probabilities: { billing: 1 }, confidence: 0.9 },
    urgency: { type: 'score', score: 1.8, confidence: 0.9 },
  };
  const apiKey = 'sk-or-test';
  const result = await systemOne({ state: { token: 'private' }, questions }, {
    apiKey,
    fetch: async (url, init) => {
      assert.equal(url, 'https://openrouter.ai/api/alpha/decisions');
      assert.equal(init.headers.Authorization, `Bearer ${apiKey}`);
      const body = JSON.parse(init.body);
      assert.equal(body.model, 'typesafe/jev-1.14');
      assert.deepEqual(JSON.parse(body.state), { token: '[REDACTED]' });
      assert.deepEqual(JSON.parse(body.questions.route.instructions), questions.route.instructions);
      assert.deepEqual(body.questions.urgency, questions.urgency);
      return jsonResponse(200, {
        ...responses(answers),
        usage: { input_tokens: 12, output_tokens: 3 },
      });
    },
  });
  assert.deepEqual(result, {
    model: 'typesafe/jev-1.14', answers, usage: { input_tokens: 12, output_tokens: 3 },
  });
});

test('systemOne retries 429 then succeeds', async () => {
  let n = 0;
  const fetch = async () => {
    n += 1;
    if (n === 1) return jsonResponse(429, { error: 'slow down' }, { 'retry-after': '0' });
    return jsonResponse(200, responses({ x: { type: 'noul', noul: 1 } }));
  };
  const res = await systemOne(
    { state: 'hi', questions: { x: { type: 'noul', instructions: 'yes?' } } },
    { apiKey: 'test-key-value', fetch, retries: 2 },
  );
  assert.equal(n, 2);
  assert.equal(res.answers.x.noul, 1);
});

test('describeKeySource recognizes only the OpenRouter environment key and honors offline mode', () => {
  try {
    delete process.env.JEV_OFFLINE;
    delete process.env.OPENROUTER_API_KEY;
    assert.equal(describeKeySource(), 'none');
    process.env.OPENROUTER_API_KEY = '   ';
    assert.equal(describeKeySource(), 'none');
    process.env.OPENROUTER_API_KEY = 'test-key-value';
    assert.equal(describeKeySource(), 'env');
    process.env.JEV_OFFLINE = '1';
    assert.equal(describeKeySource(), 'none');
  } finally {
    restoreEnv();
  }
});

test('systemOne throws OpenRouterError without echoing the key', async () => {
  const fetch = async () => jsonResponse(401, { error: 'nope' });
  await assert.rejects(
    () =>
      systemOne(
        { state: 'hi', questions: { x: { type: 'noul', instructions: 'yes?' } } },
        { apiKey: 'super-secret-key-value', fetch },
      ),
    (err) => {
      assert.equal(err instanceof OpenRouterError, true);
      assert.equal(err.status, 401);
      assert.equal(String(err.message).includes('super-secret-key-value'), false);
      return true;
    },
  );
});
