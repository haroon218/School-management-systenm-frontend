import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  calendarOutline,
  chevronBack,
  chevronForward,
  ellipsisHorizontal,
  homeOutline,
  logOutOutline,
  megaphoneOutline,
  personCircleOutline,
  schoolOutline,
  checkmarkCircle,
  walletOutline,
} from 'ionicons/icons';

/** Only the icons the app uses, so the bundle stays small. */
export function registerIcons(): void {
  addIcons({
    alertCircleOutline,
    calendarOutline,
    chevronBack,
    chevronForward,
    ellipsisHorizontal,
    homeOutline,
    logOutOutline,
    megaphoneOutline,
    personCircleOutline,
    schoolOutline,
    checkmarkCircle,
    walletOutline,
  });
}
