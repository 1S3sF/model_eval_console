export type DifyInputValue = string | number | boolean;
export type DifyPurpose = 'training' | 'evaluation';
export interface DifyField {
  variable: string; label: string; type: 'text-input' | 'paragraph' | 'number' | 'select' | 'checkbox' | 'unsupported';
  originalType: string; required: boolean; options: string[]; defaultValue?: DifyInputValue;
  maxLength?: number; min?: number; max?: number;
}
export interface DifySchema { name: string; mode: 'completion' | 'workflow'; fields: DifyField[]; revision: string; baseUrl: string; purpose?:DifyPurpose }
export interface DifyFormConfig {
  inputs: Record<string, DifyInputValue>; revision: string; instructionField: string; countField: string; outputField: string;
}
