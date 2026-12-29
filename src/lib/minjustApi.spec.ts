import { afterEach, describe, expect, it, vi } from 'vitest';
import { decideRegistryMatch, getRegistryMatches, getRegistrySummary, importRegistryCsv } from './minjustApi';

afterEach(() => vi.unstubAllGlobals());

describe('запросы к реестру', () => {
  it('передаёт байты CSV без перекодировки даже при пустом типе файла', async () => {
    const send = vi.fn().mockResolvedValue(Response.json({data:{id:4}}));
    vi.stubGlobal('fetch',send);
    const file = new File([new Uint8Array([0x23,0x3b,0xcc,0xe0])], 'exportfsm.csv');
    expect(await importRegistryCsv(file)).toEqual({id:4});
    const [url, options] = send.mock.calls[0];
    expect(url).toMatch(/\/admin\/minjust\/import$/);
    expect(options.method).toBe('POST');
    expect(options.body).toBeInstanceOf(Blob);
    expect(options.headers['Content-Type']).toBe('text/csv');
    expect(await options.body.arrayBuffer()).toEqual(await file.arrayBuffer());
  });
  it('запрашивает сводку и фильтры, отправляет решение с версией как JSON', async () => {
    const send = vi.fn().mockImplementation(async () => Response.json({data:{ok:true}}));
    vi.stubGlobal('fetch',send);
    await getRegistrySummary();
    await getRegistryMatches({decision:undefined,confidence:'low',offset:20,limit:20});
    await decideRegistryMatch({id:5,decision:'confirmed',version:3});
    expect(send.mock.calls[0][0]).toMatch(/\/admin\/minjust\/summary$/);
    expect(send.mock.calls[1][0]).toMatch(/\/matches\?confidence=low&offset=20&limit=20$/);
    const [url, options] = send.mock.calls[2];
    expect(url).toMatch(/\/admin\/minjust\/matches\/5$/);
    expect(options.method).toBe('PATCH');
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(options.body)).toEqual({decision:'confirmed',version:3});
  });
});
