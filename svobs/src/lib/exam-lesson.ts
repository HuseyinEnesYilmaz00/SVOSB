function normalizeName(value: string) {
  return value.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]/g, '')
}

// Free-form titles are valid. Only flag a title naming another class subject exactly.
export function conflictingLesson(title: string, selected: string, lessons: { ad: string }[]) {
  const key = normalizeName(title)
  if (!key || key === normalizeName(selected)) return undefined
  return lessons.find(lesson => normalizeName(lesson.ad) === key)?.ad
}
