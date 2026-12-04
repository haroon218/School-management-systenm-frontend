import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { TenantContext } from '../auth/tenant-context';

/** "<Page> · <School>" browser titles. */
@Injectable({ providedIn: 'root' })
export class AppTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly ctx = inject(TenantContext);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const page = this.buildTitle(snapshot);
    const school = this.ctx.tenant()?.name ?? 'Campus OS';
    this.title.setTitle(page ? `${page} · ${school}` : school);
  }
}
