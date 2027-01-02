function words(value: string) {
  return value.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

export function examMatches<T extends { ad: string }>(title: string, lessons: T[]) {
  const key = words(title)
  const exact = lessons.filter(l => key && words(l.ad).replaceAll(' ', '') === key.replaceAll(' ', ''))
  return exact.length ? exact : lessons.filter(l => words(l.ad) && (' ' + key + ' ').includes(' ' + words(l.ad) + ' '))
}

export function resultLabel(score: number | null | undefined, examDate: string | undefined, today: string) {
  if (score != null) return String(score)
  return !examDate || examDate > today ? 'Henüz sınav yapılmadı' : 'Not girilmedi'
}
