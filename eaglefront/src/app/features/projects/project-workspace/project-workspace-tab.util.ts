import { ActivatedRoute } from '@angular/router';

export function workspaceProjectPublicId(route: ActivatedRoute): string {
  return route.parent?.snapshot.paramMap.get('publicId') ?? route.snapshot.paramMap.get('publicId') ?? '';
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
