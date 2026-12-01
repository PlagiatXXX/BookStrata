import sharp from 'sharp'
import crypto from 'node:crypto'
import { access, mkdir, unlink } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { ImageStorageService, UploadResult, UploadWithOgResult } from './types.js'
import { prepareImage, prepareOgImage } from './image-processor.js'
import { config } from '../../config/env.js'
import { safeFetchToBuffer } from '../safe-fetch.js'

// resolve корректно обрабатывает и относительные пути (от cwd), и абсолютные
const UPLOADS_DIR = resolve(process.cwd(), config.UPLOADS_DIR || 'uploads')

const BASE_URL = config.UPLOADS_BASE_URL

async function ensureDir(dir: string): Promise<void> {
  try {
    await access(dir)
  } catch {
    await mkdir(dir, { recursive: true })
  }
}

function generateFileName(ext: string): string {
  const id = crypto.randomUUID()
  return `${id}.${ext}`
}

async function writeFile(buffer: Buffer, folder: string, ext: string): Promise<UploadResult> {
  const dir = join(UPLOADS_DIR, folder)
  await ensureDir(dir)

  const fileName = generateFileName(ext)
  const filePath = join(dir, fileName)

  await sharp(buffer).toFile(filePath)

  return {
    url: `${BASE_URL}/${folder}/${fileName}`,
    publicId: `/uploads/${folder}/${fileName}`,
  }
}

function bufferFromBase64(base64: string): Buffer {
  const raw = base64.replace(/^data:image\/\w+;base64,/, '')
  return Buffer.from(raw, 'base64')
}

// SSRF-защита: DNS-resolve против private IP, запрет редиректов,
// таймаут и лимит тела — единый гвард для всех загрузок по URL
async function fetchToBuffer(url: string): Promise<Buffer> {
  const { buffer } = await safeFetchToBuffer(url, {
    allowHttp: true,
    timeoutMs: 15_000,
    maxBytes: 20 * 1024 * 1024,
  })
  return buffer
}

const AVATARS_DIR = 'avatars'
const UPLOADS_SUBDIR = 'uploads'

export class LocalStorage implements ImageStorageService {
  async uploadAvatar(fileBuffer: Buffer, _userId: number): Promise<UploadResult> {
    const webp = await sharp(fileBuffer)
      .resize(256, 256, { fit: 'cover', position: 'attention' })
      .webp()
      .toBuffer()

    return writeFile(webp, AVATARS_DIR, 'webp')
  }

  async deleteAvatar(publicId: string): Promise<void> {
    await this.deleteFile(publicId)
  }

  /** Удаляет файл по publicId/URL вида /uploads/... (или /uploads/без/префикса). */
  async deleteFile(publicId: string): Promise<void> {
    // publicId = /uploads/folder/uuid.ext — убираем /uploads, получаем путь от UPLOADS_DIR
    const relativePath = publicId.replace(/^\/uploads\//, '')

    // Path traversal-гвард: резолвим и убеждаемся, что итоговый путь
    // остаётся внутри UPLOADS_DIR. Иначе ../ в publicId позволяет удалять
    // произвольные файлы процесса (chain: PUT /users/me/avatar → orphan → unlink)
    const filePath = resolve(UPLOADS_DIR, relativePath)
    if (!filePath.startsWith(UPLOADS_DIR + '/')) {
      return // путь вне хранилища — молча игнорируем
    }

    try {
      await unlink(filePath)
    } catch {
      // файла нет — не ошибка
    }
  }

  async uploadBase64(base64Data: string, folder = UPLOADS_SUBDIR, maxWidth?: number): Promise<UploadResult> {
    const buffer = bufferFromBase64(base64Data)

    const { buffer: bufferToWrite, contentType } = await prepareImage(buffer, maxWidth)
    const ext = contentType.split('/')[1] || 'png'

    return writeFile(bufferToWrite, folder, ext)
  }

  async uploadFromUrl(url: string, folder = UPLOADS_SUBDIR, maxWidth?: number): Promise<UploadResult> {
    const buffer = await fetchToBuffer(url)

    const { buffer: bufferToWrite, contentType } = await prepareImage(buffer, maxWidth)
    const ext = contentType.split('/')[1] || 'png'

    return writeFile(bufferToWrite, folder, ext)
  }

  async uploadBase64WithOg(base64Data: string, folder = UPLOADS_SUBDIR, maxWidth?: number): Promise<UploadWithOgResult> {
    const buffer = bufferFromBase64(base64Data)

    const { buffer: mainBuffer, contentType } = await prepareImage(buffer, maxWidth)
    const { buffer: ogBuffer } = await prepareOgImage(buffer)

    const mainExt = contentType.split('/')[1] || 'png'
    const mainResult = await writeFile(mainBuffer, folder, mainExt)
    const ogResult = await writeFile(ogBuffer, folder, 'webp')

    return { ...mainResult, ogUrl: ogResult.url }
  }

  async uploadFromUrlWithOg(url: string, folder = UPLOADS_SUBDIR, maxWidth?: number): Promise<UploadWithOgResult> {
    const buffer = await fetchToBuffer(url)

    const { buffer: mainBuffer, contentType } = await prepareImage(buffer, maxWidth)
    const { buffer: ogBuffer } = await prepareOgImage(buffer)

    const mainExt = contentType.split('/')[1] || 'png'
    const mainResult = await writeFile(mainBuffer, folder, mainExt)
    const ogResult = await writeFile(ogBuffer, folder, 'webp')

    return { ...mainResult, ogUrl: ogResult.url }
  }

  async uploadOgFromBuffer(buffer: Buffer, folder = UPLOADS_SUBDIR): Promise<UploadResult | null> {
    const { buffer: ogBuffer, contentType } = await prepareOgImage(buffer)
    if (contentType !== 'image/webp') return null
    return writeFile(ogBuffer, folder, 'webp')
  }

  async uploadVideo(buffer: Buffer, folder = UPLOADS_SUBDIR): Promise<UploadResult> {
    return writeFile(buffer, folder, 'mp4')
  }
}
