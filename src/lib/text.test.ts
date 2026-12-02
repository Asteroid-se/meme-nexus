import { describe, expect, it } from 'vitest'
import { isValidFullName, normalizeName, possessive, shortName, titleCaseTr } from './text'

describe('normalizeName', () => {
  it('trims, collapses spaces, Turkish lowercase', () => {
    expect(normalizeName('  elif  İLKE sulan ')).toBe('elif ilke sulan')
    expect(normalizeName('IŞIK')).toBe('ışık')
  })
})

describe('shortName', () => {
  it('keeps given names, initials last word', () => {
    expect(shortName('Elif İlke SULAN')).toBe('Elif İlke S.')
    expect(shortName('deniz tek')).toBe('Deniz T.')
    expect(shortName('  elif  İLKE sulan ')).toBe('Elif İlke S.')
    expect(shortName('ilkim karasan')).toBe('İlkim K.')
  })
})

describe('titleCaseTr', () => {
  it('uses Turkish casing', () => {
    expect(titleCaseTr('toygar ege IŞIKCILAR')).toBe('Toygar Ege Işıkcılar')
    expect(titleCaseTr('ilkim')).toBe('İlkim')
  })
})

describe('isValidFullName', () => {
  it('needs two words of 2+ letters', () => {
    expect(isValidFullName('Deniz')).toBe(false)
    expect(isValidFullName('Deniz Tek')).toBe(true)
    expect(isValidFullName('Ayşe Nur Çağlar-Öz')).toBe(true)
    expect(isValidFullName('D Tek')).toBe(false)
    expect(isValidFullName('Deniz T3k')).toBe(false)
    expect(isValidFullName('  ')).toBe(false)
  })
})

describe('possessive', () => {
  it('applies vowel harmony', () => {
    expect(possessive('Çağrı')).toBe("Çağrı'nın")
    expect(possessive('Ayşe')).toBe("Ayşe'nin")
    expect(possessive('Mert')).toBe("Mert'in")
    expect(possessive('Umut')).toBe("Umut'un")
    expect(possessive('Göktürk')).toBe("Göktürk'ün")
    expect(possessive('Arda')).toBe("Arda'nın")
  })
})
