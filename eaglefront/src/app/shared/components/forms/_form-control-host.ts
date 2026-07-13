/** Shared host bindings for value controls extending AppFormControlBase. */
export const APP_FORM_CONTROL_HOST = {
  '[attr.aria-busy]': 'loading() ? true : null',
  '[attr.aria-disabled]': 'isInteractionBlocked() ? true : null',
  '[attr.aria-invalid]': 'isInvalid() ? true : null',
  '[attr.data-loading]': 'loading() ? true : null',
  '[class.app-control--disabled]': 'disabled()',
  '[class.app-control--loading]': 'loading()',
  '[class.app-control--invalid]': 'isInvalid()',
};

/** Shared host bindings for non-value controls extending AppControlBase. */
export const APP_CONTROL_HOST = {
  '[attr.aria-busy]': 'loading() ? true : null',
  '[attr.aria-disabled]': 'isInteractionBlocked() ? true : null',
  '[attr.data-loading]': 'loading() ? true : null',
  '[class.app-control--disabled]': 'disabled()',
  '[class.app-control--loading]': 'loading()',
};
