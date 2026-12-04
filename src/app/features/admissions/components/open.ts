import { firstValueFrom } from 'rxjs';
import type { DrawerService } from '../../../shared/ui';
import type { AdmissionsApi } from '../data-access/admissions.api';
import type { Application, Enquiry } from '../data-access/admissions.models';
import { ApplicationDrawer, type ApplicationDrawerData } from './application.drawer';
import { EnquiryDrawer, type EnquiryDrawerData } from './enquiry.drawer';

interface Deps {
  api: AdmissionsApi;
  drawer: DrawerService;
}

/** Opens the enquiry form; resolves with the saved enquiry (or undefined when cancelled). */
export async function openEnquiry(
  deps: Deps,
  branchId: string,
  enquiry: Enquiry | null,
): Promise<Enquiry | undefined> {
  const lookups = await firstValueFrom(deps.api.lookups(enquiry?.branch_id ?? branchId));
  const data: EnquiryDrawerData = {
    enquiry,
    branchId,
    lookups,
    save: (input) => firstValueFrom(deps.api.saveEnquiry(enquiry?.id ?? null, input)),
  };
  return firstValueFrom(
    deps.drawer.open<Enquiry, EnquiryDrawerData, EnquiryDrawer>(EnquiryDrawer, data, '34rem')
      .closed,
  );
}

/** Opens the application form (new, from an enquiry, or editing); resolves with the saved application. */
export async function openApplication(
  deps: Deps,
  branchId: string,
  application: Application | null,
  enquiry: Enquiry | null = null,
): Promise<Application | undefined> {
  const lookups = await firstValueFrom(deps.api.lookups(application?.branch_id ?? branchId));
  const data: ApplicationDrawerData = {
    application,
    enquiry,
    branchId,
    lookups,
    fields: lookups.fields,
    defaultFeeMinor: lookups.application_fee_minor,
    save: (input) => firstValueFrom(deps.api.saveApplication(application?.id ?? null, input)),
  };
  return firstValueFrom(
    deps.drawer.open<Application, ApplicationDrawerData, ApplicationDrawer>(
      ApplicationDrawer,
      data,
      '38rem',
    ).closed,
  );
}
