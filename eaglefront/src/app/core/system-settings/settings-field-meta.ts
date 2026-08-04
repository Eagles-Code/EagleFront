export type SettingControlType =
  | 'text'
  | 'number'
  | 'boolean'
  | 'select'
  | 'guid'
  | 'time'
  | 'json'
  | 'theme';

export interface SettingSelectOption {
  value: string;
  labelKey: string;
}

export interface SettingFieldMeta {
  key: string;
  controlType: SettingControlType;
  labelKey: string;
  hintKey?: string;
  options?: readonly SettingSelectOption[];
}
