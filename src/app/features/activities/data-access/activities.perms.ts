/** Activities permissions (M15, D067). */
export const VIEW = ['activities.view', 'activities.manage', 'activities.members.manage'];
export const MANAGE = ['activities.manage'];

/** Plan any event (organisers with members.manage may run their own; `can_manage` says so). */
export const EVENTS = ['activities.events.manage'];
/** Who sees events at all. */
export const EVENTS_VIEW = [...VIEW, ...EVENTS];
