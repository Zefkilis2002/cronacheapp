import fs from 'fs';
import path from 'path';
import { NEWS_BACKGROUNDS, NEWS_FONT_GROUPS, NEWS_POST_TYPES, matchPostType } from './newsStyles';

const publicDir = path.join(__dirname, '..', '..', 'public');
const textFonts = NEWS_FONT_GROUPS.text.flatMap(group => group.options.map(option => option.value));

test('ogni sfondo in elenco esiste ed è elencato una volta sola', () => {
  const values = NEWS_BACKGROUNDS.map(option => option.value);
  expect(new Set(values).size).toBe(values.length);
  values.forEach(value => expect(fs.existsSync(path.join(publicDir, value))).toBe(true));
});

test('ogni tipo di post usa sfondi e font in elenco e ha la sua miniatura', () => {
  NEWS_POST_TYPES.forEach(type => {
    expect(NEWS_BACKGROUNDS.map(option => option.value)).toContain(type.settings.backgroundImage);
    expect(textFonts).toContain(type.settings.textFont);
    expect(fs.existsSync(path.join(publicDir, type.thumb))).toBe(true);
  });
});

test('il tipo di post attivo si riconosce da sfondo e font', () => {
  expect(matchPostType({ backgroundImage: '/sfondoNotizie/notizia.png', textFont: 'Allotrope-Bold' }).id).toBe('sky-sport');
  expect(matchPostType({ backgroundImage: '/sfondoNotizie/notizia.png', textFont: 'Benzin-Regular' })).toBeNull();
});
