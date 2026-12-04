import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';
import { storage } from '../../shared/utils/storage';

type Mode = 'light' | 'dark' | 'system';

/** Light/dark mode + tenant brand hue. Applies classes/vars on <html>. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  private readonly media =
    typeof this.doc.defaultView?.matchMedia === 'function'
      ? this.doc.defaultView.matchMedia('(prefers-color-scheme: dark)')
      : null;

  readonly mode = signal<Mode>((storage.get('theme') as Mode) ?? 'system');
  readonly isDark = signal(false);

  constructor() {
    this.media?.addEventListener('change', () => this.apply());
    effect(() => {
      storage.set('theme', this.mode());
      this.apply();
    });
  }

  toggle(): void {
    this.mode.set(this.isDark() ? 'light' : 'dark');
  }

  /** Recolour the primary palette for a tenant (hue 0–360). */
  setBrandHue(hue: number | null): void {
    const root = this.doc.documentElement;
    if (hue === null) root.style.removeProperty('--brand-h');
    else root.style.setProperty('--brand-h', String(hue));
  }

  private apply(): void {
    const dark = this.mode() === 'dark' || (this.mode() === 'system' && !!this.media?.matches);
    this.isDark.set(dark);
    this.doc.documentElement.classList.toggle('dark', dark);
  }
}
