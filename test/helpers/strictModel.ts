import { createHash } from 'node:crypto';
import { createStrictModelInvocationV1, type StrictModelRouteV1 } from '@alembic/core/production';

export const identity = { provider: 'reviewer', model: 'independent', method: 'review' };
export const writer: StrictModelRouteV1 = {
  providerId: 'producer',
  modelId: 'different',
  canonicalModelId: 'writer',
  modelVersion: 'writer-1',
  artifactHash: `sha256:${'d'.repeat(64)}`,
  deploymentHash: `sha256:${'e'.repeat(64)}`,
};
export const critic: StrictModelRouteV1 = {
  providerId: identity.provider,
  modelId: identity.model,
  canonicalModelId: 'critic',
  modelVersion: 'critic-2',
  artifactHash: `sha256:${'c'.repeat(64)}`,
  deploymentHash: `sha256:${'b'.repeat(64)}`,
};
export function invocation(
  role: 'producer' | 'reviewer',
  route: StrictModelRouteV1,
  prompt: string,
  reply: string
) {
  const hash = (value: string) => `sha256:${createHash('sha256').update(value).digest('hex')}`;
  return createStrictModelInvocationV1({
    role,
    runId: 'run-1',
    invocationId: `${role}-call`,
    route,
    servedModelId: route.modelVersion,
    promptHash: hash(prompt),
    outputHash: hash(reply),
  });
}
export const producerInvocation = invocation('producer', writer, 'produce', 'draft');
export const producerBinding = {
  producerInvocation,
  producerIdentity: `producer/${writer.artifactHash}`,
};
export function reviewBinding(chat: (prompt: string) => Promise<string>, route = critic) {
  return {
    reviewerRoute: route,
    chat: async (prompt: string) => {
      const reply = await chat(prompt);
      return { reply, invocation: invocation('reviewer', route, prompt, reply) };
    },
  };
}
