import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { type RejectedFile, UiFileUpload } from './file-upload';

@Component({
  imports: [UiFileUpload],
  template: `<ui-file-upload
    accept="application/pdf,image/*,.csv"
    [maxBytes]="1000"
    multiple
    (selected)="ok = $event"
    (rejected)="bad = $event"
  />`,
})
class Host {
  ok: File[] = [];
  bad: RejectedFile[] = [];
}

const file = (name: string, type: string, size: number) =>
  new File([new Uint8Array(size)], name, { type });

describe('UiFileUpload', () => {
  it('splits files by type and size', () => {
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    const cmp = f.debugElement.children[0].componentInstance as UiFileUpload;
    cmp.take([
      file('a.pdf', 'application/pdf', 10),
      file('b.png', 'image/png', 10),
      file('c.csv', '', 10),
      file('d.exe', 'application/x-msdownload', 10),
      file('e.pdf', 'application/pdf', 5000),
    ]);
    expect(f.componentInstance.ok.map((x) => x.name)).toEqual(['a.pdf', 'b.png', 'c.csv']);
    expect(f.componentInstance.bad.map((x) => x.file.name)).toEqual(['d.exe', 'e.pdf']);
  });
});
