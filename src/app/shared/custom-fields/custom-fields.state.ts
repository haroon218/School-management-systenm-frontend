import { DestroyRef, inject, signal, type Signal } from '@angular/core';
import { CustomFieldsApi } from './custom-fields.api';
import {
  customGroup,
  customValue,
  type CustomEntity,
  type CustomField,
  type CustomGroup,
  type CustomValues,
} from './custom-fields.models';

export interface CustomFieldsState {
  fields: Signal<CustomField[]>;
  group: Signal<CustomGroup>;
  /** True once the definitions are in (or failed to load: forms then work without them). */
  ready: Signal<boolean>;
  /** Values to send: all of them (create) or only the changed ones (update). */
  value(onlyChanged?: boolean): CustomValues | undefined;
  /** Marks the controls touched; returns whether they're valid. */
  check(): boolean;
}

/**
 * Loads a record type's active custom fields and keeps a form group for them. Call in an injection context
 * (a field initialiser or constructor).
 */
export function useCustomFields(
  entity: CustomEntity,
  values?: CustomValues | null,
): CustomFieldsState {
  const fields = signal<CustomField[]>([]);
  const group = signal<CustomGroup>(customGroup([], null));
  const ready = signal(false);
  const sub = inject(CustomFieldsApi)
    .active(entity)
    .subscribe({
      next: (defs) => {
        fields.set(defs);
        group.set(customGroup(defs, values));
        ready.set(true);
      },
      error: () => ready.set(true),
    });
  inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  return {
    fields,
    group,
    ready,
    value: (onlyChanged = false) => customValue(group(), fields(), onlyChanged),
    check: () => {
      group().markAllAsTouched();
      return group().valid;
    },
  };
}
