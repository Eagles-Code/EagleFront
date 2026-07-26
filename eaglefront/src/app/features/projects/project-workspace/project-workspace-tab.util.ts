import { ActivatedRoute } from '@angular/router';

export function workspaceProjectPublicId(route: ActivatedRoute): string {
  let current: ActivatedRoute | null = route;
  while (current) {
    const id = current.snapshot.paramMap.get('publicId');
    if (id) {
      return id;
    }
    current = current.parent;
  }
  return '';
}

export function bilingualName(
  lang: string,
  nameAr: string | null | undefined,
  nameEn: string | null | undefined,
): string {
  const ar = nameAr?.trim() ?? '';
  const en = nameEn?.trim() ?? '';
  return lang === 'en' ? en || ar : ar || en;
}
