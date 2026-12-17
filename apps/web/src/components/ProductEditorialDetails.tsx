import { useEffect, useMemo, useState } from 'react';
import { Heading } from '@astryxdesign/core/Heading';
import { Link } from 'react-router-dom';
import {
  CaretDown,
  CaretRight,
  CaretUp,
  CheckCircle,
  Info,
  Lightbulb,
  ListBullets,
  ListNumbers,
  Palette,
  Ruler,
  ShieldCheck,
  Sparkle,
  Storefront,
  TextAlignLeft,
} from '@phosphor-icons/react';
import {
  ProductCategory,
  PublicProductDto,
  PublicSkuDto,
  resolveRootCategorySlug,
} from '../services/catalogApi';

const CATEGORY_LABELS: Record<ProductCategory, string> = {
  FASHION: 'Thời trang',
  LIPSTICK: 'Son môi',
  SKINCARE: 'Chăm sóc da (Skincare)',
};

type SectionKind =
  | 'highlights'
  | 'shades'
  | 'steps'
  | 'size'
  | 'care'
  | 'brand'
  | 'specs'
  | 'general';

interface BulletItem {
  lead?: string;
  body: string;
}

interface ShadeItem {
  code: string;
  name: string;
  subtitle?: string;
  badge?: 'MỚI' | 'HOT';
  swatch: string;
}

interface StepItem {
  num: string;
  text: string;
}

interface SizeTableData {
  headers: string[];
  rows: string[][];
}

interface CalloutItem {
  tone: 'tip' | 'note';
  label: string;
  text: string;
}

type EditorialBlock =
  | { type: 'lead'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'footnote'; text: string }
  | { type: 'bullets'; items: BulletItem[] }
  | { type: 'shades'; intro?: string; items: ShadeItem[] }
  | { type: 'steps'; items: StepItem[] }
  | { type: 'sizeTable'; data: SizeTableData }
  | { type: 'callouts'; items: CalloutItem[] };

interface EditorialSection {
  id: string;
  title: string;
  shortLabel: string;
  kind: SectionKind;
  blocks: EditorialBlock[];
}

function stripZeroWidth(input: string): string {
  return input.replace(/[\u200B-\u200D\uFEFF]/g, '');
}

function cleanHeadingTitle(raw: string): string {
  let cleaned = stripZeroWidth(raw)
    .replace(/^[•·▪▸►❆✿❖✦★☆🎯🔥⚡✅✔📌\-\d.)\s]+/u, '')
    .replace(/[:?]+$/, '')
    .trim();
  if (!cleaned) return '';
  // Convert screaming ALL-CAPS Vietnamese headings into natural editorial title case
  const letters = cleaned.replace(/[^A-Za-zÀ-ỹ]/g, '');
  const upperLetters = letters.replace(/[^A-ZÀ-Ỹ]/g, '');
  if (letters.length >= 6 && upperLetters.length / letters.length >= 0.8) {
    cleaned = cleaned.toLocaleLowerCase('vi-VN');
    cleaned = cleaned.charAt(0).toLocaleUpperCase('vi-VN') + cleaned.slice(1);
    cleaned = cleaned
      .replace(/\b(uv|spf|pa|ha|b5|b3|aha|bha|xl|mlbb|tfs|4s|yody|coolmate|teelab|mixi)\b/gi, (m) =>
        m.toUpperCase(),
      )
      .replace(/\b(mix\s*&\s*match)\b/gi, 'Mix & Match');
  }
  return cleaned;
}

function classifySection(title: string): { kind: SectionKind; shortLabel: string } {
  const low = title.toLocaleLowerCase('vi-VN');
  if (/thương hiệu|về\s+(shop|chúng tôi|hãng)/i.test(low)) {
    return { kind: 'brand', shortLabel: 'Thương hiệu' };
  }
  if (/hướng dẫn sử dụng|cách dùng|cách sử dụng/i.test(low)) {
    return { kind: 'steps', shortLabel: 'Cách dùng' };
  }
  if (/thông số|bảng size|chọn size|kích thước/i.test(low)) {
    return { kind: 'size', shortLabel: 'Bảng size' };
  }
  if (/bảng màu|tông màu|màu sắc|phân loại màu/i.test(low)) {
    return { kind: 'shades', shortLabel: 'Bảng màu' };
  }
  if (/bảo quản|bảo hành|đổi trả|trả hàng|giao hàng|hóa đơn|lưu ý mua hàng/i.test(low)) {
    return { kind: 'care', shortLabel: /bảo quản/i.test(low) ? 'Bảo quản' : /bảo hành/i.test(low) ? 'Bảo hành' : 'Chính sách' };
  }
  if (/thông tin sản phẩm|chi tiết nổi bật|thành phần|công dụng/i.test(low)) {
    return { kind: 'specs', shortLabel: /thành phần/i.test(low) ? 'Thành phần' : 'Thông tin' };
  }
  if (/vì sao|điểm nổi bật|ưu điểm|hiệu quả|đặc điểm|mix\s*&\s*match/i.test(low)) {
    return {
      kind: 'highlights',
      shortLabel: /vì sao/i.test(low) ? 'Tổng quan' : /mix/i.test(low) ? 'Phối đồ' : 'Điểm nổi bật',
    };
  }
  return { kind: 'general', shortLabel: title.length > 18 ? `${title.slice(0, 16).trim()}…` : title };
}

function isHeadingCandidate(line: string): boolean {
  const raw = stripZeroWidth(line).trim();
  if (!raw || raw.length > 74) return false;
  if (/^https?:\/\//i.test(raw) || /^#/.test(raw)) return false;
  if (/^(bước\s*\d+|lưu ý|tips?|nhắc bạn|chú ý|mẹo)\s*[:：]/i.test(raw)) return false;
  if (/^[-–—*]\s+/.test(raw)) return false;
  if (/^(?:🔥\s*)?(?:mới\s+)?\d{2,3}\s+[a-z]/iu.test(raw)) return false;

  const stripped = raw.replace(/^[•·▪▸►❆✿❖✦★☆🎯🔥⚡✅✔📌\s]+/u, '').trim();
  if (stripped.length < 3) return false;

  if (/^[•❆❖✦]\s*/u.test(raw) && stripped.length <= 64) {
    return true;
  }

  const letters = stripped.replace(/[^A-Za-zÀ-ỹ]/g, '');
  if (letters.length < 4) return false;
  const upperLetters = letters.replace(/[^A-ZÀ-Ỹ]/g, '');
  if (upperLetters.length / letters.length >= 0.78 && !stripped.includes('|') && !/\d{2,3}\s+[A-Z]{2,}/.test(stripped)) {
    return true;
  }

  if (
    /^(?:\d+\.\s*)?(vì sao bạn sẽ|điểm nổi bật|ưu điểm nổi bật|hiệu quả sử dụng|thông tin sản phẩm|thông tin chi tiết nổi bật|hướng dẫn sử dụng|hướng dẫn bảo quản|bảo quản|chọn size|cách chọn size|bảng size|thông số chi tiết|trả hàng\/hoàn tiền|bảo hành|xuất hóa đơn|giao hàng|thông tin thương hiệu|đối tượng sử dụng|công dụng|thành phần|mix\s*&\s*match|lưu ý mua hàng|ghi chú từ gian hàng)/i.test(
      stripped,
    ) &&
    stripped.length <= 68
  ) {
    return true;
  }

  return false;
}

function inferShadeColor(text: string): string {
  const s = text.toLocaleLowerCase('vi-VN');
  if (/đỏ nâu|nâu cháy|rust|đỏ đất|gạch/.test(s)) return '#9c362c';
  if (/đỏ cam|cam cháy|bưởi|san hô/.test(s)) return '#dc4a2d';
  if (/mận đỏ|mận|berry|rượu|đỏ rượu|mâm xôi/.test(s)) return '#9b2c52';
  if (/hồng tím|tím/.test(s)) return '#b85086';
  if (/hồng đào|đào|peach/.test(s)) return '#f08b7d';
  if (/cam đất|cam/.test(s)) return '#c9623b';
  if (/hồng nude|nude|be|silk|moon|ngọc trai|pearl/.test(s)) return '#d8aba0';
  if (/hồng kẹo|hồng phấn|hồng kem|ổi|dâu|petal|bubblegum|reef/.test(s)) return '#e87996';
  if (/mocha|coffee|cà phê|caramel|nâu khói|nâu|stone|mơ đất/.test(s)) return '#9a6852';
  if (/đỏ|hoa hồng|tomatogirl/.test(s)) return '#c82333';
  if (/hồng/.test(s)) return '#e26f90';
  if (/đen/.test(s)) return '#1e293b';
  if (/trắng|kem/.test(s)) return '#e2e8f0';
  if (/xanh navy|navy|tím than/.test(s)) return '#1e3a5f';
  if (/xanh/.test(s)) return '#3b82f6';
  if (/xám/.test(s)) return '#64748b';
  return '#d9777f';
}

function parseShadeLine(line: string): ShadeItem | null {
  const clean = stripZeroWidth(line).trim();
  if (!clean) return null;

  const badge: 'MỚI' | 'HOT' | undefined =
    /🔥|\bmới\b/i.test(clean)
      ? 'MỚI'
      : /\bhot\b/i.test(clean)
        ? 'HOT'
        : undefined;

  const body = clean
    .replace(/^[-–—•·🔥✨⭐\s]+/u, '')
    .replace(/^mới\s+/i, '')
    .replace(/\s*\bhot\b\s*$/i, '')
    .trim();

  // Pattern A: "006 REEF (Hồng Kem Ổi Ngọt)" or "25 Baby Tee (Đào Baby)"
  const mParen = body.match(/^(\d{2,3})\s+([^(–—-]+?)\s*\(([^)]+)\)\s*$/);
  if (mParen) {
    return {
      code: mParen[1],
      name: mParen[2].trim(),
      subtitle: mParen[3].trim(),
      badge,
      swatch: inferShadeColor(`${mParen[2]} ${mParen[3]}`),
    };
  }

  // Pattern B: "85 Soft Era - Mousse đào"
  const mDash = body.match(/^(\d{2,3})\s+([^-–—]+?)\s*[-–—]\s*(.+)$/);
  if (mDash) {
    return {
      code: mDash[1],
      name: mDash[2].trim(),
      subtitle: mDash[3].trim(),
      badge,
      swatch: inferShadeColor(`${mDash[2]} ${mDash[3]}`),
    };
  }

  return null;
}

function parseSizeRow(line: string): { size: string; cells: Array<{ key: string; val: string }> } | null {
  const clean = stripZeroWidth(line).trim();
  const m = clean.match(/^([A-Z0-9]{1,4})\s*[:：]\s*(.+)$/);
  if (!m || !m[2].includes('|')) return null;
  const parts = m[2]
    .split('|')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return null;

  const cells: Array<{ key: string; val: string }> = [];
  for (const part of parts) {
    const kv = part.match(/^(.+?)\s+([\d.,]+(?:\s*-\s*[\d.,]+)?(?:\s*cm)?)$/i);
    if (kv) {
      const k = kv[1].trim();
      cells.push({
        key: k.charAt(0).toLocaleUpperCase('vi-VN') + k.slice(1),
        val: kv[2].trim(),
      });
    } else {
      cells.push({ key: 'Thông số', val: part });
    }
  }
  return { size: m[1].trim(), cells };
}

function parseStepLine(line: string): StepItem | null {
  const clean = stripZeroWidth(line).replace(/^[-–—•·\s]+/u, '').trim();
  const m = clean.match(/^(?:bước|step|b)\s*(\d+)\s*[:：.-]\s*(.+)$/i);
  if (!m) return null;
  return {
    num: m[1].padStart(2, '0'),
    text: m[2].trim(),
  };
}

function parseCalloutLine(line: string): CalloutItem | null {
  const clean = stripZeroWidth(line).replace(/^[-–—•·\s]+/u, '').trim();
  const m = clean.match(/^(tips?|mẹo|gợi ý|lưu ý|chú ý|nhắc bạn)\s*[:：]\s*(.+)$/i);
  if (!m) return null;
  const rawLabel = m[1].trim();
  const isTip = /^(tips?|mẹo|gợi ý)$/i.test(rawLabel);
  return {
    tone: isTip ? 'tip' : 'note',
    label: isTip ? 'Mẹo sử dụng' : rawLabel.charAt(0).toLocaleUpperCase('vi-VN') + rawLabel.slice(1).toLocaleLowerCase('vi-VN'),
    text: m[2].trim(),
  };
}

function parseBulletLine(line: string): BulletItem | null {
  const clean = stripZeroWidth(line).trim();
  if (!/^[-–—⁕•▪▸✔✅]\s*/u.test(clean)) return null;
  const content = clean.replace(/^[-–—⁕•▪▸✔✅\s]+/u, '').trim();
  if (!content) return null;
  const colonIdx = content.indexOf(':');
  if (colonIdx > 1 && colonIdx <= 34) {
    const lead = content.slice(0, colonIdx).trim();
    const rest = content.slice(colonIdx + 1).trim();
    if (rest.length > 0 && !/^https?$/i.test(lead)) {
      return { lead, body: rest };
    }
  }
  return { body: content };
}

function buildSectionBlocks(rawLines: string[], sectionIndex: number): EditorialBlock[] {
  const blocks: EditorialBlock[] = [];
  let i = 0;

  while (i < rawLines.length) {
    const line = stripZeroWidth(rawLines[i]).trim();
    if (!line) {
      i++;
      continue;
    }

    // 1. Check Size Table block (consecutive rows with "M: ... | ...")
    if (parseSizeRow(line)) {
      const parsedRows: Array<{ size: string; cells: Array<{ key: string; val: string }> }> = [];
      while (i < rawLines.length) {
        const sr = parseSizeRow(rawLines[i]);
        if (!sr) break;
        parsedRows.push(sr);
        i++;
      }
      if (parsedRows.length >= 2) {
        const headers = ['Size', ...parsedRows[0].cells.map((c) => c.key)];
        const rows = parsedRows.map((r) => [r.size, ...r.cells.map((c) => c.val)]);
        blocks.push({ type: 'sizeTable', data: { headers, rows } });
        continue;
      } else {
        blocks.push({ type: 'paragraph', text: line });
        continue;
      }
    }

    // 2. Check Shade / Color Swatch Grid (consecutive shade lines, optionally preceded by intro line)
    if (parseShadeLine(line)) {
      const shades: ShadeItem[] = [];
      while (i < rawLines.length) {
        const sh = parseShadeLine(rawLines[i]);
        if (!sh) break;
        shades.push(sh);
        i++;
      }
      if (shades.length >= 2) {
        // Attach preceding short colon-ending paragraph as intro if present
        let intro: string | undefined;
        const prev = blocks[blocks.length - 1];
        if (prev && prev.type === 'paragraph' && prev.text.length <= 90 && /[:：]$/.test(prev.text)) {
          intro = prev.text.replace(/[:：]$/, '').trim();
          blocks.pop();
        }
        blocks.push({ type: 'shades', intro, items: shades });
        continue;
      } else {
        blocks.push({ type: 'paragraph', text: line });
        continue;
      }
    }

    // 3. Check Step-by-Step instructions ("Bước 1: ...")
    if (parseStepLine(line)) {
      const steps: StepItem[] = [];
      while (i < rawLines.length) {
        const st = parseStepLine(rawLines[i]);
        if (!st) break;
        steps.push(st);
        i++;
      }
      if (steps.length >= 2) {
        blocks.push({ type: 'steps', items: steps });
        continue;
      } else {
        blocks.push({ type: 'paragraph', text: line });
        continue;
      }
    }

    // 4. Check Callouts ("Lưu ý:", "Tips:", "Nhắc bạn:")
    if (parseCalloutLine(line)) {
      const callouts: CalloutItem[] = [];
      while (i < rawLines.length) {
        const co = parseCalloutLine(rawLines[i]);
        if (!co) break;
        callouts.push(co);
        i++;
      }
      blocks.push({ type: 'callouts', items: callouts });
      continue;
    }

    // 5. Check Bullet list ("- ...", "⁕ ...")
    if (parseBulletLine(line)) {
      const bullets: BulletItem[] = [];
      while (i < rawLines.length) {
        const cur = stripZeroWidth(rawLines[i]).trim();
        if (!cur) {
          // Allow single blank line between bullets if next line is also a bullet
          if (i + 1 < rawLines.length && parseBulletLine(rawLines[i + 1])) {
            i++;
            continue;
          }
          break;
        }
        const b = parseBulletLine(cur);
        if (!b) break;
        bullets.push(b);
        i++;
      }
      blocks.push({ type: 'bullets', items: bullets });
      continue;
    }

    // 6. Footnote / asterisk editorial disclaimer
    if (/^\*[^*]/.test(line)) {
      blocks.push({ type: 'footnote', text: line.replace(/^\*\s*/, '').trim() });
      i++;
      continue;
    }

    // 7. Regular paragraph (merge consecutive plain text lines until blank line or structured line)
    const paraLines: string[] = [line];
    i++;
    while (i < rawLines.length) {
      const next = stripZeroWidth(rawLines[i]).trim();
      if (
        !next ||
        parseSizeRow(next) ||
        parseShadeLine(next) ||
        parseStepLine(next) ||
        parseCalloutLine(next) ||
        parseBulletLine(next) ||
        /^\*[^*]/.test(next)
      ) {
        break;
      }
      paraLines.push(next);
      i++;
    }
    const joined = paraLines.join('\n');
    const isLead =
      sectionIndex === 0 &&
      blocks.length === 0 &&
      joined.length >= 24 &&
      joined.length <= 150 &&
      !joined.includes('\n');
    blocks.push({ type: isLead ? 'lead' : 'paragraph', text: joined });
  }

  return blocks;
}

function parseEditorialSections(rawDescription: string): EditorialSection[] {
  const normalized = stripZeroWidth(String(rawDescription || ''))
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
  if (!normalized) return [];

  const allLines = normalized.split('\n');
  const rawSections: Array<{ title: string; lines: string[] }> = [];
  let current: { title: string; lines: string[] } = { title: '', lines: [] };

  for (let i = 0; i < allLines.length; i++) {
    const trimmed = allLines[i].trim();
    if (!trimmed) {
      current.lines.push('');
      continue;
    }

    if (isHeadingCandidate(trimmed)) {
      const cleanTitle = cleanHeadingTitle(trimmed);
      // Skip duplicate heading repeated immediately (e.g. "• HƯỚNG DẪN SỬ DỤNG" followed by "HƯỚNG DẪN SỬ DỤNG")
      const prevContentLines = current.lines.filter((l) => l.trim().length > 0);
      if (
        prevContentLines.length === 0 &&
        current.title &&
        current.title.toLocaleLowerCase('vi-VN') === cleanTitle.toLocaleLowerCase('vi-VN')
      ) {
        continue;
      }
      if (current.title || prevContentLines.length > 0) {
        rawSections.push(current);
      }
      current = { title: cleanTitle, lines: [] };
    } else {
      current.lines.push(trimmed);
    }
  }
  if (current.title || current.lines.some((l) => l.trim().length > 0)) {
    rawSections.push(current);
  }

  // Build structured blocks & deduplicate cloned bullet-only sections (common on Shopee Mall copy)
  const seenBulletSignatures = new Set<string>();
  const sections: EditorialSection[] = [];

  for (let idx = 0; idx < rawSections.length; idx++) {
    const rs = rawSections[idx];
    const blocks = buildSectionBlocks(rs.lines, idx);
    if (blocks.length === 0) continue;

    // Deduplicate identical bullet blocks across repeated Shopee sections
    const filteredBlocks: EditorialBlock[] = [];
    for (const blk of blocks) {
      if (blk.type === 'bullets' && blk.items.length >= 2) {
        const sig = blk.items
          .map((b) => `${b.lead ?? ''}:${b.body}`.toLocaleLowerCase('vi-VN').replace(/\s+/g, ' '))
          .join('|');
        if (seenBulletSignatures.has(sig)) {
          continue;
        }
        seenBulletSignatures.add(sig);
      }
      filteredBlocks.push(blk);
    }

    if (filteredBlocks.length === 0) continue;

    const title = rs.title || (sections.length === 0 ? 'Giới thiệu sản phẩm' : 'Thông tin thêm');
    let meta = classifySection(title);
    if (meta.kind === 'general') {
      if (filteredBlocks.some((b) => b.type === 'shades')) {
        meta = { kind: 'shades', shortLabel: 'Bảng màu' };
      } else if (filteredBlocks.some((b) => b.type === 'steps')) {
        meta = { kind: 'steps', shortLabel: 'Cách dùng' };
      } else if (filteredBlocks.some((b) => b.type === 'sizeTable')) {
        meta = { kind: 'size', shortLabel: 'Bảng size' };
      }
    }

    sections.push({
      id: `pdp-ed-sec-${sections.length + 1}`,
      title,
      shortLabel: meta.shortLabel,
      kind: meta.kind,
      blocks: filteredBlocks,
    });
  }

  return sections;
}

function renderSectionIcon(kind: SectionKind) {
  switch (kind) {
    case 'highlights':
      return <Sparkle size={17} weight="duotone" aria-hidden="true" />;
    case 'shades':
      return <Palette size={17} weight="duotone" aria-hidden="true" />;
    case 'steps':
      return <ListNumbers size={17} weight="duotone" aria-hidden="true" />;
    case 'size':
      return <Ruler size={17} weight="duotone" aria-hidden="true" />;
    case 'care':
      return <ShieldCheck size={17} weight="duotone" aria-hidden="true" />;
    case 'brand':
      return <Storefront size={17} weight="duotone" aria-hidden="true" />;
    case 'specs':
      return <Info size={17} weight="duotone" aria-hidden="true" />;
    default:
      return <TextAlignLeft size={17} weight="duotone" aria-hidden="true" />;
  }
}

interface ProductEditorialDetailsProps {
  product: PublicProductDto;
  selectedSku: PublicSkuDto | null;
  galleryImages: string[];
  onAskAi: (question: string) => void;
}

export function ProductEditorialDetails({
  product,
  selectedSku,
  galleryImages,
  onAskAi,
}: ProductEditorialDetailsProps) {
  const [descExpanded, setDescExpanded] = useState(false);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  useEffect(() => {
    setDescExpanded(false);
    setActivePhotoIdx(galleryImages.length > 1 ? 1 : 0);
  }, [product.id, galleryImages.length]);

  const totalInventoryStock = useMemo(
    () =>
      product.variants.reduce((sum, v) => sum + Math.max(0, Number(v.stock || 0)), 0),
    [product.variants],
  );

  const { coreSpecs, shippedFromSpec, keySummarySpecs } = useMemo<{
    coreSpecs: Array<{ name: string; value: string }>;
    shippedFromSpec: { name: string; value: string } | null;
    keySummarySpecs: Array<{ name: string; value: string }>;
  }>(() => {
    const raw = Array.isArray(product.specifications) ? product.specifications : [];
    const seen = new Set<string>();
    const core: Array<{ name: string; value: string }> = [];
    let shippedFrom: { name: string; value: string } | null = null;

    const pushSpec = (name: string, value: string) => {
      const k = name.trim().toLowerCase();
      const v = value.trim();
      if (!k || !v || seen.has(k)) return;
      seen.add(k);
      if (k === 'gửi từ') {
        shippedFrom = { name: name.trim(), value: v };
      } else {
        core.push({ name: name.trim(), value: v });
      }
    };

    if (product.brand && product.brand.trim()) {
      pushSpec('Thương hiệu', product.brand.trim());
    }
    for (const s of raw) {
      if (s?.name && s?.value) pushSpec(s.name, s.value);
    }

    const preferredKeys = [
      'thương hiệu',
      'xuất xứ',
      'chất liệu',
      'loại da',
      'lớp nền hoàn thành',
      'dung tích',
      'trọng lượng',
      'hạn sử dụng',
      'phong cách',
    ];
    const summary: Array<{ name: string; value: string }> = [];
    for (const pk of preferredKeys) {
      const found = core.find((c) => c.name.toLowerCase() === pk);
      if (found && summary.length < 4) summary.push(found);
    }
    if (shippedFrom && summary.length < 4) {
      summary.push(shippedFrom);
    }

    return { coreSpecs: core, shippedFromSpec: shippedFrom, keySummarySpecs: summary };
  }, [product.brand, product.specifications]);

  const sections = useMemo(
    () => parseEditorialSections(product.description),
    [product.description],
  );

  const shouldClampDesc = useMemo(() => {
    const totalBlocks = sections.reduce((sum, s) => sum + s.blocks.length, 0);
    return product.description.length > 680 || sections.length >= 3 || totalBlocks >= 5;
  }, [product.description, sections]);

  const jumpToSection = (sectionId: string) => {
    if (!descExpanded && shouldClampDesc) {
      setDescExpanded(true);
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 60);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  };

  const railImages = useMemo(
    () => galleryImages.slice(0, 4),
    [galleryImages],
  );
  const currentRailPhoto = railImages[activePhotoIdx] ?? railImages[0] ?? null;

  return (
    <section className="pdp-card pdp-details-card" aria-labelledby="pdp-specs-title">
      {/* BLOCK 1: Compact 2-Column CHI TIẾT SẢN PHẨM */}
      <div className="pdp-shopee-section">
        <div className="pdp-shopee-bar">
          <Heading level={2} id="pdp-specs-title" className="pdp-shopee-bar-title">
            <ListBullets size={19} weight="duotone" aria-hidden="true" />
            CHI TIẾT SẢN PHẨM
          </Heading>
          <button
            type="button"
            className="pdp-specs-ai-btn"
            onClick={() =>
              onAskAi(
                `Tóm tắt giúp mình chất liệu, xuất xứ, thông số chi tiết và lưu ý khi chọn "${product.name}"?`,
              )
            }
          >
            <Sparkle size={14} weight="fill" aria-hidden="true" />
            <span>Hỏi AI về thông số</span>
          </button>
        </div>

        <dl className="pdp-shopee-specs-grid">
          <div className="pdp-shopee-spec-cell is-full">
            <dt>Danh mục</dt>
            <dd className="pdp-spec-breadcrumb">
              <Link to="/">MIXI</Link>
              {(product.categoryPath?.length
                ? product.categoryPath
                : [CATEGORY_LABELS[product.category]]
              ).map((seg, idx) => (
                <span key={`${seg}-${idx}`} className="pdp-spec-crumb-seg">
                  <CaretRight size={12} weight="bold" aria-hidden="true" />
                  {idx === 0 ? (
                    <Link
                      to={`/?${new URLSearchParams({ categorySlug: resolveRootCategorySlug(product) })}`}
                    >
                      {seg}
                    </Link>
                  ) : idx === 1 ? (
                    <Link
                      to={`/?${new URLSearchParams({
                        categorySlug: resolveRootCategorySlug(product),
                        subCategory: product.subCategory || seg,
                      })}`}
                    >
                      {seg}
                    </Link>
                  ) : (
                    <span>{seg}</span>
                  )}
                </span>
              ))}
            </dd>
          </div>

          {coreSpecs.map((spec) => (
            <div key={spec.name} className="pdp-shopee-spec-cell">
              <dt>{spec.name}</dt>
              <dd>{spec.value}</dd>
            </div>
          ))}

          <div className="pdp-shopee-spec-cell">
            <dt>Kho</dt>
            <dd>
              {totalInventoryStock > 0
                ? `${new Intl.NumberFormat('vi-VN').format(totalInventoryStock)} sản phẩm`
                : 'Tạm hết hàng'}
            </dd>
          </div>

          {shippedFromSpec && (
            <div className="pdp-shopee-spec-cell">
              <dt>{shippedFromSpec.name}</dt>
              <dd>{shippedFromSpec.value}</dd>
            </div>
          )}

          {selectedSku && (
            <div className="pdp-shopee-spec-cell">
              <dt>Mã phân loại</dt>
              <dd className="pdp-spec-mono">{selectedSku.skuCode}</dd>
            </div>
          )}

          {typeof product.weightGrams === 'number' && product.weightGrams > 0 && (
            <div className="pdp-shopee-spec-cell">
              <dt>Khối lượng đóng gói</dt>
              <dd>{product.weightGrams} g</dd>
            </div>
          )}
        </dl>
      </div>

      {/* BLOCK 2: 2-Column Editorial Showcase MÔ TẢ SẢN PHẨM */}
      <div
        className="pdp-shopee-section pdp-shopee-desc-section"
        aria-labelledby="pdp-desc-title"
      >
        <div className="pdp-shopee-bar">
          <Heading level={2} id="pdp-desc-title" className="pdp-shopee-bar-title">
            <TextAlignLeft size={19} weight="duotone" aria-hidden="true" />
            MÔ TẢ SẢN PHẨM
          </Heading>
          {sections.length > 1 && (
            <nav className="pdp-ed-jump-nav" aria-label="Mục lục mô tả sản phẩm">
              {sections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  className="pdp-ed-jump-pill"
                  onClick={() => jumpToSection(sec.id)}
                >
                  {sec.shortLabel}
                </button>
              ))}
            </nav>
          )}
        </div>

        <div className="pdp-ed-layout">
          {/* Left Main Editorial Story */}
          <div className="pdp-ed-main">
            <div
              className={`pdp-desc-collapsible${shouldClampDesc && !descExpanded ? ' is-clamped' : ''}`}
            >
              <div className="pdp-ed-sections">
                {sections.length > 0 ? (
                  sections.map((sec) => (
                    <article
                      key={sec.id}
                      id={sec.id}
                      className={`pdp-ed-section is-kind-${sec.kind}`}
                    >
                      <header className="pdp-ed-sec-head">
                        <span className="pdp-ed-sec-icon">
                          {renderSectionIcon(sec.kind)}
                        </span>
                        <h3 className="pdp-ed-sec-title">{sec.title}</h3>
                      </header>

                      <div className="pdp-ed-sec-body">
                        {sec.blocks.map((block, bIdx) => {
                          if (block.type === 'lead') {
                            return (
                              <p key={bIdx} className="pdp-ed-lead">
                                {block.text}
                              </p>
                            );
                          }
                          if (block.type === 'paragraph') {
                            return (
                              <p key={bIdx} className="pdp-ed-para">
                                {block.text}
                              </p>
                            );
                          }
                          if (block.type === 'footnote') {
                            return (
                              <p key={bIdx} className="pdp-ed-footnote">
                                {block.text}
                              </p>
                            );
                          }
                          if (block.type === 'bullets') {
                            const useTwoCols =
                              block.items.length >= 3 &&
                              block.items.every((it) => (it.lead?.length ?? 0) + it.body.length <= 135);
                            return (
                              <ul
                                key={bIdx}
                                className={`pdp-ed-bullets${useTwoCols ? ' is-grid' : ''}`}
                                role="list"
                              >
                                {block.items.map((item, idx) => (
                                  <li key={idx} className="pdp-ed-bullet-card">
                                    <CheckCircle
                                      size={17}
                                      weight="fill"
                                      className="pdp-ed-bullet-icon"
                                      aria-hidden="true"
                                    />
                                    <div className="pdp-ed-bullet-text">
                                      {item.lead && (
                                        <strong className="pdp-ed-bullet-lead">
                                          {item.lead}:{' '}
                                        </strong>
                                      )}
                                      <span>{item.body}</span>
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            );
                          }
                          if (block.type === 'shades') {
                            return (
                              <div key={bIdx} className="pdp-ed-shades-wrap">
                                {block.intro && (
                                  <p className="pdp-ed-shades-intro">
                                    <Palette size={15} weight="duotone" aria-hidden="true" />
                                    <span>{block.intro}</span>
                                    <span className="pdp-ed-shades-count">
                                      {block.items.length} sắc thái
                                    </span>
                                  </p>
                                )}
                                <ul className="pdp-ed-shades-grid" role="list">
                                  {block.items.map((sh, idx) => (
                                    <li key={`${sh.code}-${idx}`} className="pdp-ed-shade-chip">
                                      <span
                                        className="pdp-ed-shade-dot"
                                        style={{ backgroundColor: sh.swatch }}
                                        aria-hidden="true"
                                      />
                                      <div className="pdp-ed-shade-meta">
                                        <div className="pdp-ed-shade-top">
                                          <span className="pdp-ed-shade-code">{sh.code}</span>
                                          <strong className="pdp-ed-shade-name">{sh.name}</strong>
                                          {sh.badge && (
                                            <span
                                              className={`pdp-ed-shade-badge is-${sh.badge === 'MỚI' ? 'new' : 'hot'}`}
                                            >
                                              {sh.badge}
                                            </span>
                                          )}
                                        </div>
                                        {sh.subtitle && (
                                          <span className="pdp-ed-shade-sub">{sh.subtitle}</span>
                                        )}
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            );
                          }
                          if (block.type === 'steps') {
                            return (
                              <ol key={bIdx} className="pdp-ed-steps">
                                {block.items.map((step, idx) => (
                                  <li key={idx} className="pdp-ed-step-item">
                                    <span className="pdp-ed-step-num" aria-hidden="true">
                                      {step.num}
                                    </span>
                                    <p className="pdp-ed-step-text">{step.text}</p>
                                  </li>
                                ))}
                              </ol>
                            );
                          }
                          if (block.type === 'sizeTable') {
                            return (
                              <div key={bIdx} className="pdp-ed-table-wrap">
                                <table className="pdp-ed-size-table">
                                  <thead>
                                    <tr>
                                      {block.data.headers.map((h, idx) => (
                                        <th key={idx} scope="col">
                                          {h}
                                        </th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {block.data.rows.map((row, rIdx) => (
                                      <tr key={rIdx}>
                                        {row.map((cell, cIdx) =>
                                          cIdx === 0 ? (
                                            <th key={cIdx} scope="row">
                                              {cell}
                                            </th>
                                          ) : (
                                            <td key={cIdx}>{cell}</td>
                                          ),
                                        )}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            );
                          }
                          if (block.type === 'callouts') {
                            return (
                              <div key={bIdx} className="pdp-ed-callouts">
                                {block.items.map((co, idx) => (
                                  <div
                                    key={idx}
                                    className={`pdp-ed-callout is-${co.tone}`}
                                  >
                                    <span className="pdp-ed-callout-icon" aria-hidden="true">
                                      {co.tone === 'tip' ? (
                                        <Lightbulb size={17} weight="duotone" />
                                      ) : (
                                        <Info size={17} weight="duotone" />
                                      )}
                                    </span>
                                    <div className="pdp-ed-callout-body">
                                      <strong>{co.label}:</strong> {co.text}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            );
                          }
                          return null;
                        })}
                      </div>
                    </article>
                  ))
                ) : (
                  <p className="pdp-ed-para">{product.description}</p>
                )}
              </div>

              {shouldClampDesc && !descExpanded && (
                <div className="pdp-desc-fade" aria-hidden="true" />
              )}
            </div>

            {shouldClampDesc && (
              <div className="pdp-desc-toggle-wrap">
                <button
                  type="button"
                  className="pdp-desc-toggle-btn"
                  aria-expanded={descExpanded}
                  onClick={() => setDescExpanded((prev) => !prev)}
                >
                  <span>
                    {descExpanded ? 'Thu gọn mô tả' : 'Xem toàn bộ mô tả sản phẩm'}
                  </span>
                  {descExpanded ? (
                    <CaretUp size={15} weight="bold" aria-hidden="true" />
                  ) : (
                    <CaretDown size={15} weight="bold" aria-hidden="true" />
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Right Sticky Visual Showcase & At-a-Glance Rail */}
          <aside className="pdp-ed-aside" aria-label="Tóm tắt hình ảnh và thông số nổi bật">
            {currentRailPhoto && (
              <div className="pdp-ed-visual-card">
                <div className="pdp-ed-visual-frame">
                  <img
                    src={currentRailPhoto}
                    alt={product.name}
                    loading="lazy"
                  />
                </div>
                {railImages.length > 1 && (
                  <div className="pdp-ed-visual-thumbs">
                    {railImages.map((img, idx) => (
                      <button
                        key={`${img}-${idx}`}
                        type="button"
                        className={`pdp-ed-visual-thumb${idx === activePhotoIdx ? ' is-active' : ''}`}
                        onClick={() => setActivePhotoIdx(idx)}
                        aria-label={`Xem hình minh họa ${idx + 1}`}
                      >
                        <img src={img} alt="" loading="lazy" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="pdp-ed-glance-card">
              <div className="pdp-ed-glance-head">
                <Sparkle size={15} weight="fill" aria-hidden="true" />
                <span>Tóm tắt nhanh</span>
              </div>
              {keySummarySpecs.length > 0 && (
                <dl className="pdp-ed-glance-list">
                  {keySummarySpecs.map((s) => (
                    <div key={s.name} className="pdp-ed-glance-row">
                      <dt>{s.name}</dt>
                      <dd>{s.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <button
                type="button"
                className="pdp-ed-glance-ai-btn"
                onClick={() =>
                  onAskAi(
                    `Hãy tóm tắt ngắn ưu nhược điểm và đối tượng phù hợp nhất cho "${product.name}"?`,
                  )
                }
              >
                <Sparkle size={15} weight="fill" aria-hidden="true" />
                <span>Nhờ AI phân tích chi tiết</span>
              </button>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
