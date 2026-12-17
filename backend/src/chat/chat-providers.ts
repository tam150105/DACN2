import { BadRequestException } from '@nestjs/common';
import { objectBody } from '../auth/auth.service';

// Curated list; availability still depends on the API account. No user-supplied endpoints.
export const CHAT_PROVIDERS = [
  { id: 'openai', name: 'OpenAI', keyEnv: 'OPENAI_API_KEY', docs: 'https://developers.openai.com/api/docs/models', models: [
    { id: 'gpt-5-mini', name: 'GPT-5 mini' },
    { id: 'gpt-4.1-mini', name: 'GPT-4.1 mini' },
    { id: 'gpt-4o-mini', name: 'GPT-4o mini' },
  ] },
  { id: 'google', name: 'Google Gemini', keyEnv: 'GEMINI_API_KEY', docs: 'https://ai.google.dev/gemini-api/docs/models', models: [
    { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite' },
    { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' },
  ] },
  { id: 'anthropic', name: 'Anthropic Claude', keyEnv: 'ANTHROPIC_API_KEY', docs: 'https://platform.claude.com/docs/en/models/overview', models: [
    { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' },
    { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
  ] },
] as const;
export const DEFAULT_CHAT_PROVIDER = 'openai';
export const DEFAULT_CHAT_MODEL = 'gpt-5-mini';
export function parseChatSelection(body: unknown) {
  const args = objectBody(body, ['provider', 'model']);
  const provider = CHAT_PROVIDERS.find(p => p.id === args.provider);
  if (!provider || !provider.models.some(m => m.id === args.model))
    throw new BadRequestException('Nhà cung cấp hoặc model không hợp lệ.');
  return { provider: provider.id, model: args.model as string };
}
export function chatSettingsResult(provider = DEFAULT_CHAT_PROVIDER, model = DEFAULT_CHAT_MODEL) {
  const providers = CHAT_PROVIDERS.map(p => ({ ...p, apiKeyConfigured: Boolean(process.env[p.keyEnv]?.trim()) }));
  return { provider, model, providers, connectionVerified: false, chatAvailable: provider === 'google' && Boolean(process.env.GEMINI_API_KEY?.trim()) };
}
