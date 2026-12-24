import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText } from '../src/clipboard';

function stubDom(execResult: boolean | 'throw') {
  vi.stubGlobal('document', {
    createElement: () => ({
      value: '',
      style: {},
      setAttribute: () => {},
      select: () => {},
      setSelectionRange: () => {},
    }),
    body: { appendChild: () => {}, removeChild: () => {} },
    execCommand: () => {
      if (execResult === 'throw') throw new Error('exec failed');
      return execResult;
    },
  });
}

function stubSecure(secure: boolean, clipboard?: { writeText: (t: string) => Promise<void> }) {
  vi.stubGlobal('window', { isSecureContext: secure });
  if (clipboard) vi.stubGlobal('navigator', { clipboard });
}

describe('V1.5 豆包陪练：剪贴板复制（成功 / 失败）', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('安全上下文 + Clipboard API 成功', async () => {
    const writeText = vi.fn(async () => {});
    stubSecure(true, { writeText });
    await expect(copyText('hello 豆包')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello 豆包');
  });

  it('Clipboard API 失败时回退 execCommand 成功', async () => {
    const writeText = vi.fn(async () => {
      throw new Error('NotAllowedError');
    });
    stubSecure(true, { writeText });
    stubDom(true);
    await expect(copyText('hello')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalled();
  });

  it('非安全上下文（HTTP）走 execCommand 回退', async () => {
    const writeText = vi.fn(async () => {});
    stubSecure(false, { writeText });
    stubDom(true);
    await expect(copyText('hello')).resolves.toBe(true);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('两条路径都失败时返回 false（用于提示用户手动复制）', async () => {
    const writeText = vi.fn(async () => {
      throw new Error('denied');
    });
    stubSecure(true, { writeText });
    stubDom(false);
    await expect(copyText('hello')).resolves.toBe(false);
  });

  it('execCommand 抛错时返回 false', async () => {
    stubSecure(false);
    stubDom('throw');
    await expect(copyText('hello')).resolves.toBe(false);
  });

  it('空文本直接返回 false，不触碰剪贴板', async () => {
    const writeText = vi.fn(async () => {});
    stubSecure(true, { writeText });
    await expect(copyText('')).resolves.toBe(false);
    expect(writeText).not.toHaveBeenCalled();
  });
});
