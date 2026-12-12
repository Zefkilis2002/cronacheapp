import { parseInstagramLink } from './instagramLink';

test('post, reel e shortcode diventano il link /p/', () => {
  expect(parseInstagramLink('https://www.instagram.com/p/DgtCfBLyrcz/?igsh=abc')).toEqual({ kind: 'post', url: 'https://www.instagram.com/p/DgtCfBLyrcz/' });
  expect(parseInstagramLink('instagram.com/reel/DgtCfBLyrcz')).toEqual({ kind: 'post', url: 'https://www.instagram.com/p/DgtCfBLyrcz/' });
  expect(parseInstagramLink('https://instagram.com/cronache_elleniche/p/DgtCfBLyrcz/')).toEqual({ kind: 'post', url: 'https://www.instagram.com/p/DgtCfBLyrcz/' });
  expect(parseInstagramLink('  DgtCfBLyrcz ')).toEqual({ kind: 'post', url: 'https://www.instagram.com/p/DgtCfBLyrcz/' });
});

test('le storie sono riconosciute in tutte le forme', () => {
  expect(parseInstagramLink('https://www.instagram.com/stories/cronache_elleniche/3512345678901234567/?utm_source=ig_story_item_share&igsh=x'))
    .toEqual({ kind: 'story', url: 'https://www.instagram.com/stories/cronache_elleniche/3512345678901234567/' });
  expect(parseInstagramLink('https://www.instagram.com/stories/cronache_elleniche/').kind).toBe('story');
  expect(parseInstagramLink('https://www.instagram.com/s/aGlnaGxpZ2h0?story_media_id=351234567890_1').kind).toBe('story');
  expect(parseInstagramLink('https://www.instagram.com/stories/highlights/17999999999999999/').kind).toBe('highlight');
  expect(parseInstagramLink('https://www.instagram.com/share/AbCdEf123/').kind).toBe('share');
});

test('testo che non è un link Instagram', () => {
  expect(parseInstagramLink('')).toBeNull();
  expect(parseInstagramLink('https://www.facebook.com/p/DgtCfBLyrcz/')).toBeNull();
  expect(parseInstagramLink('https://www.instagram.com/cronache_elleniche/')).toBeNull();
  expect(parseInstagramLink('3512345678901234567')).toBeNull();
});
