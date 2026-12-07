import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";

const makeErrorSchema = (description: string): Record<string, unknown> => ({
  description,
  type: 'object',
  properties: {
    error: {
      type: 'object',
      properties: {
        code: { type: 'string' },
        message: { type: 'string' },
      },
      required: ['code', 'message'],
    },
  },
  required: ['error'],
});

export const jwtPayloadSchema = z.object({
  userId: z.number(),
  username: z.string(),
  role: z.string().optional(),
  type: z.enum(["access", "refresh"]).optional(),
  refreshVersion: z.number().optional(),
  iat: z.number().optional(),
  exp: z.number().optional(),
});

export type AuthTokenPayload = z.infer<typeof jwtPayloadSchema>;

export const registerBodySchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, "Имя должно содержать минимум 2 символа")
    .max(30, "Имя не может быть длиннее 30 символов"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Некорректный формат email")
    .max(255, "Email не может быть длиннее 255 символов"),
  password: z
    .string()
    .min(6, "Пароль должен содержать минимум 6 символов")
    .max(100, "Пароль не может быть длиннее 100 символов"),
  acceptedTerms: z
    .boolean()
    .refine((v) => v === true, "Необходимо принять условия использования"),
  captchaToken: z
    .string()
    .optional(),
  anonymousId: z.string().max(128).optional(),
});

export const loginBodySchema = z.object({
  // username или email — при вводе с @ срабатывает фоллбэк на поиск по email
  username: z.string().trim().min(1).max(255),
  password: z.string().min(1).max(100),
  anonymousId: z.string().max(128).optional(),
});

const validateBodySchema = z.object({
  token: z
    .string()
    .max(2048, "Токен слишком длинный")
    .regex(/^[\w-]+\.[\w-]+\.[\w-]+$/, "Некорректный формат JWT токена"),
});

const forgotPasswordBodySchema = z.object({
  email: z.string().email().max(255),
});

const resetPasswordBodySchema = z.object({
  token: z.string().max(1000),
  password: z.string().min(6).max(100),
});

export const registerSchema = {
  description: 'Register a new user account',
  tags: ['Auth'],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: zodToJsonSchema(registerBodySchema as any),
  response: {
     201: {
       description: 'User registered successfully',
       type: 'object',
       properties: {
         // Ответ оборачивается в createSuccessResponse → { data: {...} }.
         // Поля на верхнем уровне НЕ объявлять: fast-json-stringify вырезает
         // всё, что не заявлено в схеме (регрессия 11.10.2026 — фронт получал {}).
         data: {
           type: 'object',
           properties: {
             accessToken: { type: 'string', description: 'JWT access token' },
             userId: { type: 'number', description: 'Created user ID' },
             username: { type: 'string', description: 'Username' },
           },
         },
       },
     },
    409: makeErrorSchema('Username or email already exists'),
  },
};

export const loginSchema = {
  description: 'Login with username and password',
  tags: ['Auth'],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: zodToJsonSchema(loginBodySchema as any),
  response: {
    401: makeErrorSchema('Invalid credentials'),
  },
};

export const validateSchema = {
  description: 'Validate JWT token',
  tags: ['Auth'],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: zodToJsonSchema(validateBodySchema as any),
  response: {
    200: {
      description: 'Token is valid',
      type: 'object',
      properties: {
        // Ответ оборачивается в createSuccessResponse → { data: {...} }.
        // См. комментарий в registerSchema — поля на верхнем уровне не объявлять.
        data: {
          type: 'object',
          properties: {
            valid: { type: 'boolean' },
            userId: { type: 'number' },
            username: { type: 'string' },
            role: { type: 'string' },
          },
        },
      },
    },
    401: makeErrorSchema('Token is invalid or expired'),
  },
};

export const forgotPasswordSchema = {
  description: 'Request password reset',
  tags: ['Auth'],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: zodToJsonSchema(forgotPasswordBodySchema as any),
};

export const resetPasswordSchema = {
  description: 'Reset password with token',
  tags: ['Auth'],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: zodToJsonSchema(resetPasswordBodySchema as any),
};

export type RegisterInput = z.infer<typeof registerBodySchema>;
export type LoginInput = z.infer<typeof loginBodySchema>;
export type ValidateInput = z.infer<typeof validateBodySchema>;
