import { Ajv } from 'ajv';
import { fullFormats } from 'ajv-formats/dist/formats.js';
import schema from './editorial.schema.json' with { type: 'json' };
import type { ValidationError } from './types.js';

// В Draft 7 используются условные фрагменты и неполные кортежи для лимита цитат.
const ajv = new Ajv({ allErrors: true, ownProperties: true, strictTypes: false, strictTuples: false });
ajv.addFormat('date', fullFormats.date!);
ajv.addFormat('uri', fullFormats.uri!);
ajv.addFormat('editorial-url', (value: string) => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
});
ajv.addSchema({ ...schema, definitions: { ...schema.definitions,
  url: { ...schema.definitions.url, format: 'editorial-url' },
} }, 'editorial');

export function check(name: string, value: unknown): ValidationError[] {
  const validate = ajv.getSchema(`editorial#/definitions/${name}`);
  if (!validate) throw new Error(`Неизвестная схема: ${name}`);
  if (validate(value)) return [];
  return (validate.errors ?? []).filter(error => error.keyword !== 'if').map(error => {
    const path = error.instancePath.replace(/\/(\d+)(?=\/|$)/g, '[$1]').slice(1).replace(/\//g, '.');
    const field = error.params.missingProperty ?? error.params.additionalProperty;
    return { path: [path, field].filter(Boolean).join('.'), message: error.message ?? error.keyword };
  });
}
