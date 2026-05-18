import type { AbstractControl, ValidationErrors } from '@angular/forms';

export function accountFormValidators(group: AbstractControl): ValidationErrors | null {
  const parent = (group.get('parentAccountPublicId')?.value as string)?.trim() || '';
  const isLeaf = group.get('isLeaf')?.value as boolean;

  if (!parent && isLeaf) {
    return { rootMustBeGroup: true };
  }

  if (!isLeaf && group.get('allowPosting')?.value === true) {
    return { groupDoesNotPost: true };
  }

  return null;
}
