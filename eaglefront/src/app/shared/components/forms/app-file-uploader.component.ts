import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FileUpload, type FileRemoveEvent, type FileSelectEvent } from 'primeng/fileupload';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-file-uploader',
  standalone: true,
  imports: [FormsModule, FileUpload],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppFileUploaderComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-file-uploader.component.scss',
  template: `
    <p-fileupload
      mode="basic"
      [accept]="accept() ?? undefined"
      [multiple]="multiple()"
      [chooseLabel]="chooseLabel()"
      [disabled]="isInteractionBlocked()"
      [auto]="false"
      [customUpload]="true"
      (onSelect)="onSelect($event)"
      (onRemove)="onRemove($event)"
      (onClear)="onClear()"
    />
  `,
})
export class AppFileUploaderComponent extends AppFormControlBase<File[]> {
  readonly accept = input<string | null>(null);
  readonly multiple = input(false);
  readonly chooseLabel = input('Choose');
  readonly filesChange = output<File[]>();
  readonly remove = output<File>();

  onSelect(event: FileSelectEvent): void {
    const files = [...(event.files ?? [])];
    this.onValueChange(files);
    this.filesChange.emit(files);
  }

  onRemove(event: FileRemoveEvent): void {
    this.remove.emit(event.file);
    const next = (this.value() ?? []).filter((f) => f !== event.file);
    this.onValueChange(next);
  }

  onClear(): void {
    this.onValueChange([]);
    this.filesChange.emit([]);
  }
}
