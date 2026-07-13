import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FileUpload, type FileSelectEvent } from 'primeng/fileupload';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-image-uploader',
  standalone: true,
  imports: [FormsModule, FileUpload],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppImageUploaderComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-image-uploader.component.scss',
  template: `
    <p-fileupload
      mode="basic"
      accept="image/*"
      [multiple]="multiple()"
      [chooseLabel]="chooseLabel()"
      [disabled]="isInteractionBlocked()"
      [auto]="false"
      [customUpload]="true"
      (onSelect)="onSelect($event)"
      (onClear)="onClear()"
    />
  `,
})
export class AppImageUploaderComponent extends AppFormControlBase<File[]> {
  readonly multiple = input(false);
  readonly chooseLabel = input('Choose');
  readonly filesChange = output<File[]>();

  onSelect(event: FileSelectEvent): void {
    const files = [...(event.files ?? [])];
    this.onValueChange(files);
    this.filesChange.emit(files);
  }

  onClear(): void {
    this.onValueChange([]);
    this.filesChange.emit([]);
  }
}
