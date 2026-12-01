import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EngineCacheStorage, formatBytes, supportsSimd } from '../EngineCacheStorage';

describe('formatBytes', () => {
  it('reads a large engine in whole megabytes', () => {
    expect(formatBytes(29 * 1024 * 1024)).toBe('29 MB');
  });

  it('keeps a decimal below ten megabytes, where rounding would hide the difference', () => {
    expect(formatBytes(7.5 * 1024 * 1024)).toBe('7.5 MB');
    expect(formatBytes(10 * 1024 * 1024)).toBe('10 MB');
  });

  it('shows nothing cached as zero rather than a negative or NaN', () => {
    expect(formatBytes(0)).toBe('0 MB');
    expect(formatBytes(-1)).toBe('0 MB');
  });
});

describe('supportsSimd', () => {
  it('detects SIMD where the runtime has it', () => {
    // Node and every browser this app targets support WASM SIMD. A hand-written probe with a
    // mis-declared body length validates as false *everywhere*, which silently caches the
    // wrong 11 MB build and leaves the app broken offline. This test is that guard.
    expect(supportsSimd()).toBe(true);
  });

  it('says no rather than throwing where the runtime cannot even validate', () => {
    vi.spyOn(WebAssembly, 'validate').mockImplementation(() => {
      throw new Error('no wasm');
    });

    expect(supportsSimd()).toBe(false);
    vi.restoreAllMocks();
  });
});

describe('engineUrls', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists the one WASM build the browser will use, not both', () => {
    // Both are shipped; a browser downloads exactly one. Warming both would waste 11 MB.
    const wasm = (urls: string[]) => urls.filter((url) => url.includes('/wasm/'));
    const storage = new EngineCacheStorage('/esku/');

    expect(wasm(storage.engineUrls())).toEqual([
      '/esku/wasm/vision_wasm_internal.js',
      '/esku/wasm/vision_wasm_internal.wasm',
    ]);

    vi.spyOn(WebAssembly, 'validate').mockReturnValue(false);

    expect(wasm(storage.engineUrls())).toEqual([
      '/esku/wasm/vision_wasm_nosimd_internal.js',
      '/esku/wasm/vision_wasm_nosimd_internal.wasm',
    ]);
  });

  it('includes every model the app needs offline', () => {
    const urls = new EngineCacheStorage('/esku/').engineUrls();
    for (const model of [
      'hand_landmarker',
      'pose_landmarker',
      'face_landmarker',
      'lse-vocabulary.bin',
      'lse-alphabet.json',
      'lse-alphabet.bin',
    ]) {
      expect(urls.some((url) => url.includes(model))).toBe(true);
    }
  });

  it('respects the deployed base path, and is rooted at the origin by default', () => {
    // Served from /esku/ on Pages and / in dev; a leading slash would 404 on Pages.
    expect(new EngineCacheStorage('/esku/').engineUrls().every((u) => u.startsWith('/esku/'))).toBe(
      true,
    );
    expect(
      new EngineCacheStorage()
        .engineUrls()
        .every((u) => u.startsWith('/wasm/') || u.startsWith('/models/')),
    ).toBe(true);
  });
});

describe('EngineCacheStorage', () => {
  it('reports nothing cached where the Cache API is unavailable', async () => {
    // jsdom has no CacheStorage, which is also the real situation in a non-secure context.
    const storage = new EngineCacheStorage();
    expect(storage.isSupported()).toBe(false);
    expect(await storage.report()).toEqual({ cachedBytes: 0, entries: 0, hasRuntime: false });
  });

  it('reports nothing freed rather than throwing when there is no cache to clear', async () => {
    expect(await new EngineCacheStorage().clear()).toBe(false);
  });

  it('warming is a no-op rather than a crash where the Cache API is absent', async () => {
    await expect(new EngineCacheStorage().warm()).resolves.toBeUndefined();
  });

  describe('with a Cache API', () => {
    const BASE = 'https://esku.test/';
    const bytes = (n: number) => new Response('x'.repeat(n));
    let store: Map<string, Response>;
    let cacheStorage: { open: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn> };
    let storage: EngineCacheStorage;

    beforeEach(() => {
      store = new Map();
      const cache = {
        match: async (key: Request | string) => store.get(typeof key === 'string' ? key : key.url),
        put: async (key: string, response: Response) => {
          store.set(key, response);
        },
        keys: async () => [...store.keys()].map((url) => new Request(url)),
      };
      cacheStorage = { open: vi.fn(async () => cache), delete: vi.fn(async () => true) };
      vi.stubGlobal('caches', cacheStorage);
      storage = new EngineCacheStorage(BASE);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    describe('warm', () => {
      it('fetches what is missing into the cache the service worker reads, counting as it goes', async () => {
        const [cached, ...missing] = storage.engineUrls();
        store.set(cached!, bytes(1));
        const fetched: string[] = [];
        vi.stubGlobal('fetch', async (url: string) => {
          fetched.push(url);
          return bytes(1);
        });
        const progress: [number, number][] = [];

        await storage.warm((done, of) => progress.push([done, of]));
        const total = storage.engineUrls().length;

        expect(cacheStorage.open).toHaveBeenCalledWith('esku-engine');
        expect(fetched).toEqual(missing);
        expect([...store.keys()].sort()).toEqual([...storage.engineUrls()].sort());
        expect(progress).toEqual(Array.from({ length: total }, (_, i) => [i + 1, total]));
      });

      it('does not count a file it could not store, and says how many are missing', async () => {
        const [refused, unreachable] = storage.engineUrls();
        vi.stubGlobal('fetch', async (url: string) => {
          if (url === unreachable) throw new Error('offline');
          return url === refused ? new Response('', { status: 404 }) : bytes(1);
        });
        const progress: number[] = [];
        const total = storage.engineUrls().length;

        await expect(storage.warm((done) => progress.push(done))).rejects.toThrow(
          `Could not cache 2 of ${total} engine files`,
        );

        expect(progress).toEqual(Array.from({ length: total - 2 }, (_, i) => i + 1));
        expect(store.has(refused!)).toBe(false);
      });

      it('succeeds without anyone watching the progress', async () => {
        vi.stubGlobal('fetch', async () => bytes(1));

        await expect(storage.warm()).resolves.toBeUndefined();
      });
    });

    describe('report', () => {
      it('adds up the bodies, counts the entries, and notices the WASM runtime', async () => {
        store.set(`${BASE}models/a.bin`, bytes(10));
        store.set(`${BASE}wasm/runtime.wasm`, bytes(5));

        expect(await storage.report()).toEqual({ cachedBytes: 15, entries: 2, hasRuntime: true });
      });

      it('does not claim the runtime is cached when only weights are', async () => {
        // Weights without the WASM that runs them look "downloaded" and fail offline.
        store.set(`${BASE}models/a.bin`, bytes(10));

        expect((await storage.report()).hasRuntime).toBe(false);
      });

      it('skips an entry that vanished between listing and reading', async () => {
        store.set(`${BASE}models/a.bin`, bytes(10));
        const match = vi.fn(async () => undefined);
        cacheStorage.open.mockResolvedValueOnce({
          match,
          keys: async () => [new Request(`${BASE}models/a.bin`)],
        });

        expect(await storage.report()).toEqual({ cachedBytes: 0, entries: 1, hasRuntime: false });
      });

      it.each([
        ['a declared size', '123', 123],
        ['no declared size', null, 0],
        ['a size that is not a number', 'many', 0],
        ['an empty size', '0', 0],
        ['a negative size', '-5', 0],
        ['an endless size', 'Infinity', 0],
      ])(
        'falls back to the header for a body it cannot read: %s',
        async (_case, header, expected) => {
          const opaque = {
            clone: () => {
              throw new Error('opaque');
            },
            headers: new Headers(header === null ? {} : { 'content-length': header }),
          };
          store.set(`${BASE}models/a.bin`, opaque as unknown as Response);

          expect((await storage.report()).cachedBytes).toBe(expected);
        },
      );
    });

    describe('clear', () => {
      it('frees the engine cache, and says whether there was one', async () => {
        expect(await storage.clear()).toBe(true);
        expect(cacheStorage.delete).toHaveBeenCalledWith('esku-engine');

        cacheStorage.delete.mockResolvedValueOnce(false);
        expect(await storage.clear()).toBe(false);
      });
    });
  });
});
