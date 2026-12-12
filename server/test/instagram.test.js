const test = require('node:test');
const assert = require('node:assert');
const { extractStory, mediaIdToShortcode, extractShortcode } = require('../execution/instagram');

test('mediaIdToShortcode converte l\'ID numerico nello shortcode dei post', () => {
    assert.strictEqual(mediaIdToShortcode('4047902567744321331'), 'DgtCfBLyrcz');
    assert.strictEqual(mediaIdToShortcode('4047902567744321331_8167227'), 'DgtCfBLyrcz');
    assert.strictEqual(mediaIdToShortcode('abc'), null);
    assert.strictEqual(mediaIdToShortcode(null), null);
});

test('extractStory riconosce le forme dei link delle storie', () => {
    assert.deepStrictEqual(
        extractStory('https://www.instagram.com/stories/cronache_elleniche/3512345678901234567/?utm_source=ig_story_item_share&igsh=xyz'),
        { username: 'cronache_elleniche', mediaId: '3512345678901234567' });
    assert.deepStrictEqual(extractStory('instagram.com/stories/cronache_elleniche/'), { username: 'cronache_elleniche', mediaId: null });
    assert.deepStrictEqual(
        extractStory('https://www.instagram.com/s/aGlnaGxpZ2h0OjE3OTk?story_media_id=3512345678901234567_123&igsh=1'),
        { username: null, mediaId: '3512345678901234567' });
    assert.deepStrictEqual(extractStory('https://www.instagram.com/stories/highlights/17999999999999999/'), { username: null, mediaId: null });
    assert.strictEqual(extractStory('https://www.instagram.com/p/DgtCfBLyrcz/'), null);
});

test('i link dei post continuano a dare lo shortcode', () => {
    assert.strictEqual(extractShortcode('https://www.instagram.com/reel/DgtCfBLyrcz/?igsh=1'), 'DgtCfBLyrcz');
    assert.strictEqual(extractShortcode('https://www.instagram.com/cronache_elleniche/p/DgtCfBLyrcz/'), 'DgtCfBLyrcz');
});
