import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import kuromoji from 'kuromoji'
import { toKatakana, toRomaji } from 'wanakana'
import readings from '../source/romaji.json' with { type: 'json' }

// Load the dictionary once in Node. The browser only receives word boundaries and readings.
const dicPath = join(dirname(createRequire(import.meta.url).resolve('kuromoji/package.json')), 'dict')
const tokenizer = await new Promise((resolve, reject) => {
  kuromoji.builder({ dicPath }).build((error, result) => error ? reject(error) : resolve(result))
})
const maxWord = Math.max(...Object.keys(readings).map(word => word.length))
const options = {
  customRomajiMapping: {
    ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo', てぃ: 'ti', でぃ: 'di',
    とぅ: 'tu', どぅ: 'du', でゅ: 'dyu', てゅ: 'tyu', つぁ: 'tsa', つぃ: 'tsi',
    つぇ: 'tse', つぉ: 'tso', うぃ: 'wi', うぇ: 'we', うぉ: 'wo', いぇ: 'ye',
    ゔぁ: 'va', ゔぃ: 'vi', ゔぇ: 've', ゔぉ: 'vo', ってぃ: 'tti',
  },
}

function reading(token) {
  const word = token.surface_form
  if (word === 'を') return 'オ'
  if (word === 'へ' || word.endsWith('は')) return token.pronunciation ?? token.reading
  if (/^[\p{sc=Hiragana}\p{sc=Katakana}ー]+$/u.test(word)) return toKatakana(word)
  if (/\p{sc=Han}/u.test(word)) return token.reading
}

export function romajiFor(text) {
  // Some unknown katakana strings include the separator and several unrelated words.
  const tokens = text.split(/(・)/).flatMap(part => tokenizer.tokenize(part))
  const words = []
  let start = 0
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    let kana = reading(token)
    let end = start + token.surface_form.length
    // Take the longest correction spanning whole tokens, keeping the original LRC offsets.
    let word = ''
    for (let j = i; j < tokens.length; j++) {
      word += tokens[j].surface_form
      if (word.length > maxWord) break
      if (Object.hasOwn(readings, word)) {
        kana = readings[word]
        end = start + word.length
        i = j
      }
    }
    if (kana) {
      const prev = words.at(-1)
      // Keep gemination and verb endings with their stems, including across a line wrap.
      const ending = token.pos === '助動詞' || token.pos_detail_1 === '接続助詞' || token.pos_detail_1 === '接尾' && token.pos === '動詞'
      if (prev?.end === start && (prev.kana.endsWith('ッ') || /^[ァィゥェォャュョッー]/.test(kana)
        || prev.verb && ending && prev.kana.length < 7)) {
        prev.kana += kana
        prev.end = end
      } else {
        words.push({ start, end, kana, verb: token.pos === '動詞' || token.pos === '形容詞' })
      }
    }
    start = end
  }
  return words.flatMap(({ start, end, kana }) => {
    const value = toRomaji(kana, options)
    return value ? [[start, end, value]] : []
  })
}
