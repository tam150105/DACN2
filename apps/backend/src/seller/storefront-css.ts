import { BadRequestException } from '@nestjs/common';

/**
 * Validates and sanitizes scoped Storefront CSS (supports full page styling,
 * gradients, CSS variables, hover states, and comments while blocking XSS vectors).
 */
export function validateStorefrontCss(input: unknown): string {
  if (input === undefined || input === null || input === '') return '';
  if (typeof input !== 'string' || input.length > 16000) {
    throw new BadRequestException('CSS trang shop phải là văn bản tối đa 16.000 ký tự.');
  }
  const css = input.trim();
  if (!css) return '';

  const forbidden =
    /<\s*\/?\s*(?:script|style|iframe|object|embed)\b|@import\b|expression\s*\(|javascript\s*:|vbscript\s*:|-moz-binding/i;
  if (forbidden.test(css)) {
    throw new BadRequestException('CSS chứa từ khóa bảo mật bị chặn.');
  }
  return css;
}

export function sanitizeStorefrontHtmlFragment(input: unknown): string {
  if (typeof input !== 'string' || !input.trim()) return '';
  const trimmed = input.trim().slice(0, 16000);
  return trimmed
    .replace(/<\s*(script|iframe|object|embed|form|meta|link)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|form|meta|link)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:javascript|vbscript|data:text\/html)\s*:/gi, '#');
}
