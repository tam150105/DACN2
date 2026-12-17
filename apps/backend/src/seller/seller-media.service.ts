import { randomUUID } from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { SellerMediaUploadResponseDto } from '../common/dto/shop-storefront.dto';
import { isDatabaseEnabled } from '../database/load-env';

export const SELLER_MEDIA_MAX_BYTES = 5 * 1024 * 1024; // 5MB
export const SELLER_MEDIA_ALLOWED_FOLDERS = ['products', 'shops', 'banners'] as const;
export type SellerMediaFolder = (typeof SELLER_MEDIA_ALLOWED_FOLDERS)[number];

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export interface UploadedSellerFile {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

@Injectable()
export class SellerMediaService {
  private readonly logger = new Logger(SellerMediaService.name);

  private getR2Config() {
    const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
    const endpoint =
      (process.env.R2_ENDPOINT || '').trim() ||
      (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '');
    const bucket = (
      process.env.R2_BUCKET ||
      process.env.R2_BUCKET_NAME ||
      ''
    ).trim();
    const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
    const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
    const publicUrl = (process.env.R2_PUBLIC_URL || '')
      .trim()
      .replace(/\/+$/, '');

    return { endpoint, bucket, accessKeyId, secretAccessKey, publicUrl };
  }

  validateFile(file: UploadedSellerFile | undefined): {
    file: UploadedSellerFile;
    contentType: string;
    ext: string;
  } {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Vui lòng chọn tệp ảnh để tải lên (field "file").');
    }
    const contentType = (file.mimetype || '').toLowerCase().trim();
    const ext = MIME_TO_EXT[contentType];
    if (!ext) {
      throw new BadRequestException(
        `Định dạng ảnh không hỗ trợ (${contentType || 'unknown'}). Chỉ nhận image/jpeg, image/png hoặc image/webp.`,
      );
    }
    const sizeBytes = file.size || file.buffer.length;
    if (sizeBytes > SELLER_MEDIA_MAX_BYTES || file.buffer.length > SELLER_MEDIA_MAX_BYTES) {
      throw new BadRequestException('Kích thước ảnh vượt quá giới hạn tối đa 5MB.');
    }
    return {
      file,
      contentType: contentType === 'image/jpg' ? 'image/jpeg' : contentType,
      ext,
    };
  }

  normalizeFolder(rawFolder?: string): SellerMediaFolder {
    const clean = (rawFolder || 'products').trim().toLowerCase();
    if ((SELLER_MEDIA_ALLOWED_FOLDERS as readonly string[]).includes(clean)) {
      return clean as SellerMediaFolder;
    }
    throw new BadRequestException(
      'Thư mục lưu trữ không hợp lệ. Chỉ nhận: products, shops hoặc banners.',
    );
  }

  async uploadImage(
    shopId: string,
    file: UploadedSellerFile | undefined,
    rawFolder?: string,
  ): Promise<SellerMediaUploadResponseDto> {
    const { file: validFile, contentType, ext } = this.validateFile(file);
    const folder = this.normalizeFolder(rawFolder);
    const sizeBytes = validFile.buffer.length;
    const key = `${folder}/${shopId}/${Date.now()}-${randomUUID().slice(0, 8)}.${ext}`;

    const cfg = this.getR2Config();
    const hasRealR2 =
      isDatabaseEnabled() &&
      Boolean(cfg.endpoint && cfg.bucket && cfg.accessKeyId && cfg.secretAccessKey && cfg.publicUrl);

    if (!hasRealR2) {
      const fallbackBase = cfg.publicUrl || 'https://r2-mock.dacn2.local';
      return {
        url: `${fallbackBase}/${key}`,
        key,
        contentType,
        sizeBytes,
      };
    }

    try {
      const client = new S3Client({
        region: 'auto',
        endpoint: cfg.endpoint,
        credentials: {
          accessKeyId: cfg.accessKeyId,
          secretAccessKey: cfg.secretAccessKey,
        },
      });

      await client.send(
        new PutObjectCommand({
          Bucket: cfg.bucket,
          Key: key,
          Body: validFile.buffer,
          ContentType: contentType,
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );

      return {
        url: `${cfg.publicUrl}/${key}`,
        key,
        contentType,
        sizeBytes,
      };
    } catch (err) {
      this.logger.error(
        `Cloudflare R2 upload failed for key=${key}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      throw new InternalServerErrorException(
        'Không thể tải ảnh lên Cloudflare R2 lúc này. Vui lòng thử lại.',
      );
    }
  }
}
