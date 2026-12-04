import { Directive, TemplateRef, ViewContainerRef, effect, inject, input } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';

/**
 * Structural directive: renders content only if the user holds ANY of the given permissions.
 *   <button uiButton *hasPermission="'fees.invoice.create'">Generate invoices</button>
 *   <div *hasPermission="['fees.payment.create', 'fees.invoice.view']">…</div>
 * UI hiding is UX only — the backend enforces every permission.
 */
@Directive({ selector: '[hasPermission]' })
export class HasPermissionDirective {
  readonly hasPermission = input.required<string | string[]>();

  private readonly tpl = inject(TemplateRef);
  private readonly vcr = inject(ViewContainerRef);
  private readonly auth = inject(AuthService);
  private shown = false;

  constructor() {
    effect(() => {
      const perms = this.hasPermission();
      const allowed = this.auth.canAny(Array.isArray(perms) ? perms : [perms]);
      if (allowed && !this.shown) {
        this.vcr.createEmbeddedView(this.tpl);
        this.shown = true;
      } else if (!allowed && this.shown) {
        this.vcr.clear();
        this.shown = false;
      }
    });
  }
}
