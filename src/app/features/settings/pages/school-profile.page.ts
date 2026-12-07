import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { FileUploadService } from '../../../core/files/file-upload.service';
import { toProblem } from '../../../core/http/api.models';
import { ThemeService } from '../../../core/theme/theme.service';
import {
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCardHeader,
  UiEmptyState,
  UiFileUpload,
  UiFormField,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  type UploadItem,
} from '../../../shared/ui';
import { ProfileStore } from '../data-access/profile.store';
import {
  HUE_PRESETS,
  LOCALES,
  timeZones,
  type ProfileUpdate,
  type SchoolProfile,
} from '../data-access/settings.models';
import { problemMessage } from '../../../core/http/problem';

/** Brand hue used when a school hasn't picked one (matches the default token palette). */
const DEFAULT_HUE = 255;

/** /settings/school — identity, logo, brand colour (live preview), contact details and region. */
@Component({
  selector: 'app-school-profile-page',
  imports: [
    ReactiveFormsModule,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiEmptyState,
    UiFileUpload,
    UiFormField,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  providers: [ProfileStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="School profile"
      description="How your school appears on screens, receipts and report cards."
      [breadcrumbs]="[{ label: 'Settings', link: '/settings' }, { label: 'School profile' }]"
    />

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the profile"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!store.profile()) {
      <div class="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <ui-skeleton class="h-96" />
        <ui-skeleton class="h-72" />
      </div>
    } @else {
      @let p = store.profile()!;
      <form
        [formGroup]="form"
        (ngSubmit)="save()"
        novalidate
        class="grid items-start gap-4 lg:grid-cols-[1fr_20rem]"
      >
        <div class="flex flex-col gap-4">
          @if (error(); as err) {
            <div
              role="alert"
              class="flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
            >
              <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
            </div>
          }
          <ui-card>
            <ui-card-header title="Identity" />
            <div class="grid gap-4 md:grid-cols-2">
              <ui-form-field
                label="School name"
                for="sp-name"
                required
                [error]="err('name')"
                class="md:col-span-2"
              >
                <input uiInput id="sp-name" formControlName="name" />
              </ui-form-field>
              <ui-form-field
                label="Legal name"
                for="sp-legal"
                hint="As registered, for receipts and certificates."
              >
                <input uiInput id="sp-legal" formControlName="legal_name" />
              </ui-form-field>
              <ui-form-field label="Motto" for="sp-motto">
                <input uiInput id="sp-motto" formControlName="motto" />
              </ui-form-field>
              <ui-form-field label="Registration number" for="sp-reg">
                <input uiInput id="sp-reg" formControlName="registration_no" />
              </ui-form-field>
              <ui-form-field label="Affiliation / board" for="sp-aff">
                <input uiInput id="sp-aff" formControlName="affiliation" />
              </ui-form-field>
            </div>
          </ui-card>

          <ui-card formGroupName="contact">
            <ui-card-header title="Contact & address" />
            <div class="grid gap-4 md:grid-cols-2">
              <ui-form-field label="Phone" for="sp-phone">
                <input uiInput id="sp-phone" type="tel" formControlName="phone" />
              </ui-form-field>
              <ui-form-field label="Email" for="sp-email" [error]="err('contact.email')">
                <input uiInput id="sp-email" type="email" formControlName="email" />
              </ui-form-field>
              <ui-form-field
                label="Website"
                for="sp-web"
                class="md:col-span-2"
                [error]="err('contact.website')"
                hint="Include https://"
              >
                <input uiInput id="sp-web" type="url" formControlName="website" />
              </ui-form-field>
              <ng-container formGroupName="address">
                <ui-form-field label="Address" for="sp-line1" class="md:col-span-2">
                  <input uiInput id="sp-line1" formControlName="line1" />
                </ui-form-field>
                <ui-form-field label="City" for="sp-city">
                  <input uiInput id="sp-city" formControlName="city" />
                </ui-form-field>
                <ui-form-field label="Province / state" for="sp-state">
                  <input uiInput id="sp-state" formControlName="state" />
                </ui-form-field>
                <ui-form-field label="Postal code" for="sp-postal">
                  <input uiInput id="sp-postal" formControlName="postal_code" />
                </ui-form-field>
              </ng-container>
            </div>
          </ui-card>

          <ui-card>
            <ui-card-header
              title="Region"
              subtitle="Country and currency are fixed after sign-up."
            />
            <div class="grid gap-4 md:grid-cols-2">
              <ui-form-field label="Time zone" for="sp-tz">
                <select uiSelect id="sp-tz" formControlName="timezone">
                  @for (z of zones; track z) {
                    <option [value]="z">{{ z }}</option>
                  }
                </select>
              </ui-form-field>
              <ui-form-field label="Language & formats" for="sp-locale">
                <select uiSelect id="sp-locale" formControlName="locale">
                  @for (l of locales; track l.value) {
                    <option [value]="l.value">{{ l.label }}</option>
                  }
                </select>
              </ui-form-field>
              <div class="text-sm">
                <p class="text-fg-muted">Country</p>
                <p class="mt-1 font-medium text-fg">{{ p.country }}</p>
              </div>
              <div class="text-sm">
                <p class="text-fg-muted">Currency</p>
                <p class="mt-1 font-medium text-fg">{{ p.currency }}</p>
              </div>
            </div>
          </ui-card>
        </div>

        <div class="flex flex-col gap-4 lg:sticky lg:top-4">
          <ui-card>
            <ui-card-header title="Logo" subtitle="PNG, JPG or WebP, up to 1 MB." />
            <div class="mb-3 flex items-center gap-3">
              <span
                class="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-2"
              >
                @if (logoUrl(); as url) {
                  <img [src]="url" alt="School logo" class="size-full object-contain" />
                } @else {
                  <ui-icon name="school" [size]="26" class="text-fg-subtle" />
                }
              </span>
              @if (logoFileId()) {
                <button
                  uiButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  icon="trash"
                  (click)="removeLogo()"
                >
                  Remove
                </button>
              }
            </div>
            <ui-file-upload
              accept="image/png,image/jpeg,image/webp"
              [maxBytes]="1048576"
              [items]="uploads()"
              (selected)="uploadLogo($event[0])"
              (remove)="uploads.set([])"
              (rejected)="toast.error('Can’t use that file', $event[0].reason)"
            />
          </ui-card>

          <ui-card>
            <ui-card-header title="Brand colour" subtitle="Previewed live across the app." />
            <div
              class="mb-4 grid grid-cols-5 gap-2"
              role="radiogroup"
              aria-label="Brand colour presets"
            >
              @for (h of presets; track h.hue) {
                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="hue() === h.hue"
                  [attr.aria-label]="h.label"
                  [title]="h.label"
                  class="flex aspect-square items-center justify-center rounded-lg text-white ring-offset-2 ring-offset-surface transition focus-visible:outline-2 focus-visible:outline-ring"
                  [class.ring-2]="hue() === h.hue"
                  [class.ring-fg]="hue() === h.hue"
                  [style.background]="swatch(h.hue)"
                  (click)="setHue(h.hue)"
                >
                  @if (hue() === h.hue) {
                    <ui-icon name="check" [size]="16" />
                  }
                </button>
              }
            </div>
            <label for="sp-hue" class="mb-1 flex justify-between text-xs text-fg-muted">
              <span>Fine-tune</span><span class="tabular-nums">{{ hue() }}°</span>
            </label>
            <input
              id="sp-hue"
              type="range"
              min="0"
              max="359"
              class="w-full accent-primary-600"
              [value]="hue()"
              (input)="setHue(+$any($event.target).value)"
            />
            <div class="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-border p-3">
              <button uiButton type="button" size="sm">Primary</button>
              <button uiButton type="button" size="sm" variant="outline">Outline</button>
              <ui-badge tone="primary">Badge</ui-badge>
            </div>
          </ui-card>

          <div class="flex items-center justify-end gap-2">
            @if (dirty()) {
              <span class="mr-auto text-xs text-fg-muted">Unsaved changes</span>
              <button uiButton type="button" variant="ghost" (click)="reset(p)">Discard</button>
            }
            <button uiButton type="submit" icon="check" [loading]="saving()" [disabled]="!dirty()">
              Save profile
            </button>
          </div>
        </div>
      </form>
    }
  `,
})
export class SchoolProfilePage {
  protected readonly store = inject(ProfileStore);
  protected readonly toast = inject(ToastService);
  private readonly theme = inject(ThemeService);
  private readonly files = inject(FileUploadService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly zones = timeZones();
  protected readonly locales = LOCALES;
  protected readonly presets = HUE_PRESETS;

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    legal_name: ['', Validators.maxLength(200)],
    motto: ['', Validators.maxLength(200)],
    registration_no: ['', Validators.maxLength(60)],
    affiliation: ['', Validators.maxLength(120)],
    timezone: [''],
    locale: [''],
    contact: this.fb.group({
      phone: ['', Validators.maxLength(30)],
      email: ['', [Validators.email, Validators.maxLength(254)]],
      website: ['', Validators.pattern(/^https?:\/\/\S+$/)],
      address: this.fb.group({
        line1: [''],
        city: [''],
        state: [''],
        postal_code: [''],
      }),
    }),
  });

  protected readonly hue = signal(DEFAULT_HUE);
  protected readonly logoFileId = signal<string | null>(null);
  protected readonly logoUrl = signal<string | null>(null);
  protected readonly uploads = signal<UploadItem[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly formValue = toSignal(this.form.valueChanges);

  protected readonly dirty = computed(() => {
    this.formValue();
    const p = this.store.profile();
    if (!p) return false;
    return (
      this.form.dirty ||
      this.hue() !== (p.brand_hue ?? DEFAULT_HUE) ||
      this.logoFileId() !== p.logo_file_id
    );
  });

  constructor() {
    effect(() => {
      const p = this.store.profile();
      if (p) untracked(() => this.reset(p));
    });
    // Leaving without saving restores the saved colour.
    inject(DestroyRef).onDestroy(() =>
      this.theme.setBrandHue(this.store.profile()?.brand_hue ?? null),
    );
  }

  protected reset(p: SchoolProfile): void {
    const c = p.contact ?? {};
    this.form.reset({
      name: p.name,
      legal_name: p.legal_name ?? '',
      motto: p.motto ?? '',
      registration_no: p.registration_no ?? '',
      affiliation: p.affiliation ?? '',
      timezone: p.timezone,
      locale: p.locale,
      contact: {
        phone: c.phone ?? '',
        email: c.email ?? '',
        website: c.website ?? '',
        address: {
          line1: c.address?.line1 ?? '',
          city: c.address?.city ?? '',
          state: c.address?.state ?? '',
          postal_code: c.address?.postal_code ?? '',
        },
      },
    });
    this.setHue(p.brand_hue ?? DEFAULT_HUE);
    this.logoFileId.set(p.logo_file_id);
    this.uploads.set([]);
    this.error.set(null);
    void this.loadLogo(p.logo_file_id);
  }

  protected err(path: string): string | null {
    const c = this.form.get(path);
    if (!c || !c.touched || c.valid) return null;
    if (c.hasError('server')) return c.getError('server') as string;
    if (c.hasError('required')) return 'Required.';
    if (c.hasError('email')) return 'Enter a valid email address.';
    if (c.hasError('pattern')) return 'Enter a full web address, e.g. https://school.edu.pk';
    if (c.hasError('minlength')) return 'Too short.';
    return 'Too long.';
  }

  protected swatch(h: number): string {
    return `oklch(0.55 0.2 ${h})`;
  }

  protected setHue(h: number): void {
    this.hue.set(h);
    this.theme.setBrandHue(h);
  }

  protected async uploadLogo(file: File | undefined): Promise<void> {
    if (!file) return;
    this.uploads.set([{ name: file.name, size: file.size, status: 'uploading', progress: 0 }]);
    if (this.auth.isDemo()) {
      this.logoFileId.set('demo-logo-' + Date.now());
      this.logoUrl.set(URL.createObjectURL(file));
      this.uploads.set([{ name: file.name, size: file.size, status: 'done' }]);
      return;
    }
    this.files.upload(file, 'school_logo').subscribe({
      next: (ev) => {
        if (ev.kind === 'progress') {
          this.uploads.set([
            { name: file.name, size: file.size, status: 'uploading', progress: ev.percent },
          ]);
        } else {
          this.uploads.set([{ name: file.name, size: file.size, status: 'done' }]);
          this.logoFileId.set(ev.file.id);
          this.logoUrl.set(URL.createObjectURL(file));
        }
      },
      error: (e) =>
        this.uploads.set([
          {
            name: file.name,
            size: file.size,
            status: 'error',
            error: toProblem(e).detail ?? 'Upload failed',
          },
        ]),
    });
  }

  protected removeLogo(): void {
    this.logoFileId.set(null);
    this.logoUrl.set(null);
    this.uploads.set([]);
  }

  protected async save(): Promise<void> {
    this.form.markAllAsTouched();
    const p = this.store.profile();
    if (this.form.invalid || !p) return;
    const v = this.form.getRawValue();
    const update: ProfileUpdate = {
      name: v.name.trim(),
      legal_name: v.legal_name.trim(),
      motto: v.motto.trim(),
      registration_no: v.registration_no.trim(),
      affiliation: v.affiliation.trim(),
      timezone: v.timezone,
      locale: v.locale,
      brand_hue: this.hue(),
      contact: pruneContact(v.contact),
    };
    if (this.logoFileId() !== p.logo_file_id) update.logo_file_id = this.logoFileId() ?? '';

    this.saving.set(true);
    this.error.set(null);
    try {
      await this.store.save(update);
      this.toast.success('Profile saved');
    } catch (e) {
      const prob = toProblem(e);
      let unmapped = !prob.errors?.length;
      for (const fe of prob.errors ?? []) {
        const c = this.form.get(fe.field);
        if (c) {
          c.setErrors({ server: fe.message });
          c.markAsTouched();
        } else unmapped = true;
      }
      if (unmapped) this.error.set(problemMessage(prob, { fallback: 'Could not save.' }));
    } finally {
      this.saving.set(false);
    }
  }

  private async loadLogo(id: string | null): Promise<void> {
    this.logoUrl.set(null);
    if (!id || this.auth.isDemo()) return;
    try {
      this.logoUrl.set(await firstValueFrom(this.files.downloadUrl(id)));
    } catch {
      // A missing preview is not worth an error; the logo id is still kept.
    }
  }
}

/** Drops empty strings so the stored contact JSON stays tidy. */
function pruneContact(c: {
  phone: string;
  email: string;
  website: string;
  address: Record<string, string>;
}): ProfileUpdate['contact'] {
  const clean = <T extends Record<string, string>>(o: T) =>
    Object.fromEntries(
      Object.entries(o)
        .map(([k, v]) => [k, v.trim()])
        .filter(([, v]) => v),
    );
  const address = clean(c.address);
  return {
    ...clean({ phone: c.phone, email: c.email, website: c.website }),
    ...(Object.keys(address).length ? { address } : {}),
  };
}
