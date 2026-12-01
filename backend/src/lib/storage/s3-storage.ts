import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import sharp from 'sharp'
import crypto from 'node:crypto'
import type { ImageStorageService, UploadResult, UploadWithOgResult } from './types.js'
import { prepareImage, prepareOgImage } from './image-processor.js'
import { config } from '../../config/env.js'
import { mediaUrl } from '../media-url.js'
import { createLogger } from '../logger.js'
import { safeFetchToBuffer } from '../safe-fetch.js'

const logger = createLogger('S3Storage', { color: 'yellow' })

const S3_BUCKET = config.S3_BUCKET
if (!S3_BUCKET) {
  throw new Error('S3_BUCKET environment variable is required for S3 storage')
}

const S3_ENDPOINT = config.S3_ENDPOINT
const S3_REGION = config.S3_REGION
const S3_ACCESS_KEY_ID = config.S3_ACCESS_KEY_ID
const S3_SECRET_ACCESS_KEY = config.S3_SECRET_ACCESS_KEY
// Путь собственного домена в URL ({host}/{mediaPath}/{key}) — срезается при удалении
const MEDIA_PATH_PREFIX = new URL(config.MEDIA_PUBLIC_URL).pathname.replace(/^\//, '')

const client = new S3Client({
  endpoint: S3_ENDPOINT,
  region: S3_REGION,
  credentials: {
    accessKeyId: S3_ACCESS_KEY_ID,
    secretAccessKey: S3_SECRET_ACCESS_KEY,
  },
  forcePathStyle: false,
})

function publicUrl(key: string): string {
  return mediaUrl(key)
}

function generateKey(folder: string, ext: string): string {
  const id = crypto.randomUUID()
  return `${folder.replace(/\/$/, '')}/${id}.${ext}`
}

async function uploadBuffer(
  buffer: Buffer,
  folder: string,
  contentType: string,
): Promise<UploadResult> {
  const ext = contentType.split('/')[1] || 'bin'
  const key = generateKey(folder, ext)

  const command = new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
    Body: buffer,
    ContentType: contentType,
    ACL: 'public-read',
  })

  await client.send(command)

  return {
    url: publicUrl(key),
    publicId: key,
  }
}

function bufferFromBase64(base64: string): Buffer {
  const raw = base64.replace(/^data:image\/\w+;base64,/, '')
  return Buffer.from(raw, 'base64')
}

// SSRF-защита: DNS-resolve против private IP, запрет редиректов,
// таймаут и лимит тела — единый гвард (раньше fetch уходил на произвольный URL,
// включая localhost/metadata-эндпоинты, и результат публиковался в S3)
async function fetchToBuffer(url: string): Promise<{ buffer: Buffer; contentType: string }> {
  const { buffer, contentType } = await safeFetchToBuffer(url, {
    allowHttp: true,
    timeoutMs: 15_000,
    maxBytes: 20 * 1024 * 1024,
  })
  return { buffer, contentType: contentType || 'image/png' }
}

export class S3Storage implements ImageStorageService {
  async uploadAvatar(fileBuffer: Buffer, _userId: number): Promise<UploadResult> {
    const resized = await sharp(fileBuffer)
      .resize(256, 256, { fit: 'cover', position: 'attention' })
      .webp()
      .toBuffer()

    return uploadBuffer(resized, 'tiermaker-pro/avatars', 'image/webp')
  }

  async deleteAvatar(publicId: string): Promise<void> {
    await this.deleteFile(publicId)
  }

  /** Удаляет объект по key (или key, извлечённому из нашего URL). */
  async deleteFile(publicId: string): Promise<void> {
    let key = publicId
    if (publicId.startsWith('http')) {
      try {
        const parsed = new URL(publicId)
        key = parsed.pathname.replace(/^\//, '')
        // URL собственного домена вида {host}/{mediaPath}/{key} — срезаем префикс
        if (MEDIA_PATH_PREFIX && key.startsWith(`${MEDIA_PATH_PREFIX}/`)) {
          key = key.slice(MEDIA_PATH_PREFIX.length + 1)
        }
        // S3-URL вида {host}/{bucket}/{key} — срезаем имя бакета
        if (key.startsWith(`${S3_BUCKET!}/`)) {
          key = key.slice(S3_BUCKET!.length + 1)
        }
      } catch {
        logger.warn(`deleteFile: не удалось разобрать URL "${publicId}"`)
        return
      }
    }
    const command = new DeleteObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
    })
    await client.send(command)
  }

  async uploadBase64(base64Data: string, folder = 'tiermaker-pro/uploads', maxWidth?: number): Promise<UploadResult> {
    const buffer = bufferFromBase64(base64Data)

    const { buffer: bufferToUpload, contentType } = await prepareImage(buffer, maxWidth)

    return uploadBuffer(bufferToUpload, folder, contentType)
  }

  async uploadFromUrl(url: string, folder = 'tiermaker-pro/uploads', maxWidth?: number): Promise<UploadResult> {
    const { buffer, contentType } = await fetchToBuffer(url)

    const { buffer: bufferToUpload, contentType: finalContentType } = await prepareImage(buffer, maxWidth)

    return uploadBuffer(bufferToUpload, folder, finalContentType ?? contentType)
  }

  async uploadBase64WithOg(base64Data: string, folder = 'tiermaker-pro/uploads', maxWidth?: number): Promise<UploadWithOgResult> {
    const buffer = bufferFromBase64(base64Data)

    const { buffer: mainBuffer, contentType } = await prepareImage(buffer, maxWidth)
    const { buffer: ogBuffer } = await prepareOgImage(buffer)

    const mainResult = await uploadBuffer(mainBuffer, folder, contentType)
    const ogResult = await uploadBuffer(ogBuffer, folder, 'image/webp')

    return { ...mainResult, ogUrl: ogResult.url }
  }

  async uploadFromUrlWithOg(url: string, folder = 'tiermaker-pro/uploads', maxWidth?: number): Promise<UploadWithOgResult> {
    const { buffer, contentType } = await fetchToBuffer(url)

    const { buffer: mainBuffer, contentType: mainContentType } = await prepareImage(buffer, maxWidth)
    const { buffer: ogBuffer } = await prepareOgImage(buffer)

    const mainResult = await uploadBuffer(mainBuffer, folder, mainContentType ?? contentType)
    const ogResult = await uploadBuffer(ogBuffer, folder, 'image/webp')

    return { ...mainResult, ogUrl: ogResult.url }
  }

  async uploadOgFromBuffer(buffer: Buffer, folder = 'tiermaker-pro/book-covers-og'): Promise<UploadResult | null> {
    const { buffer: ogBuffer, contentType } = await prepareOgImage(buffer)
    if (contentType !== 'image/webp') return null
    return uploadBuffer(ogBuffer, folder, 'image/webp')
  }

  async uploadVideo(buffer: Buffer, folder = 'tiermaker-pro/uploads'): Promise<UploadResult> {
    const key = generateKey(folder, 'mp4')
    const command = new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
      Body: buffer,
      ContentType: 'video/mp4',
      ACL: 'public-read',
    })

    await client.send(command)

    return {
      url: publicUrl(key),
      publicId: key,
    }
  }
}
