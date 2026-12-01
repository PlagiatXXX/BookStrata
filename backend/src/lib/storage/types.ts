export interface UploadResult {
  url: string
  publicId: string
}

/** Результат загрузки с OG-изображением (1200×630) для соцсетей. */
export interface UploadWithOgResult extends UploadResult {
  ogUrl: string
}

export interface ImageStorageService {
  uploadAvatar(fileBuffer: Buffer, userId: number): Promise<UploadResult>
  deleteAvatar(publicId: string): Promise<void>
  uploadBase64(base64Data: string, folder?: string, maxWidth?: number): Promise<UploadResult>
  uploadFromUrl(url: string, folder?: string, maxWidth?: number): Promise<UploadResult>
  /** Загрузка base64 с OG-вариантом (1200×630) для обложек книг. */
  uploadBase64WithOg(base64Data: string, folder?: string, maxWidth?: number): Promise<UploadWithOgResult>
  /** Загрузка по URL с OG-вариантом (1200×630) для обложек книг. */
  uploadFromUrlWithOg(url: string, folder?: string, maxWidth?: number): Promise<UploadWithOgResult>
  /** Генерация и загрузка только OG-варианта (1200×630 WebP) из буфера изображения. */
  uploadOgFromBuffer(buffer: Buffer, folder?: string): Promise<UploadResult | null>
  /** Загрузка MP4-видео без пережатия через sharp. */
  uploadVideo(buffer: Buffer, folder?: string): Promise<UploadResult>
  /** Удаляет файл по key (S3) или publicId/URL (/uploads/... для local). */
  deleteFile(publicId: string): Promise<void>
}
