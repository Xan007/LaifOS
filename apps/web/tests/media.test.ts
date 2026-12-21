import { expect, it, vi } from 'vitest';
import { allowedLink, allowedImage, allowedUpload } from '../src/lib/mediaSafety';
import { searchKlipyGifs, searchUnsplashPhotos } from '../src/lib/mediaApi';

it('keeps active URLs out of journal links and images', () => {
  for (const value of ['javascript:void(0)', 'data:text/html,test', 'data:image/svg+xml;base64,AA==']) {
    expect(allowedLink(value)).toBe(false);
    expect(allowedImage(value)).toBe(false);
  }
  expect(allowedLink('https://example.test/path')).toBe(true);
  expect(allowedImage('data:image/gif;base64,R0lG')).toBe(true);
});

it('accepts raster media but blocks SVG by name or MIME', () => {
  expect(allowedUpload(new File(['sample'], 'icon.svg', { type: 'image/png' }))).toBe(false);
  expect(allowedUpload(new File(['sample'], 'icon.png', { type: 'image/svg+xml' }))).toBe(false);
  expect(allowedUpload(new File(['sample'], 'icon.png', { type: 'image/png' }))).toBe(true);
});

it('rejects malformed provider media without reflecting keys or following redirects', async () => {
  const request = vi.fn<typeof fetch>(async () =>
    Response.json({ results: [{ urls: { regular: 'data:text/html,test' } }] }),
  );
  for (const search of [searchKlipyGifs, searchUnsplashPhotos]) {
    const result = await search('test-key', '', undefined, request);
    expect(result.items).toEqual([]);
    expect(result.error).not.toContain('test-key');
    expect(request.mock.lastCall?.[1]?.redirect).toBe('error');
  }
});
