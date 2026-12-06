import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  calendarOutline,
  checkmarkCircle,
  chevronBack,
  chevronForward,
  documentTextOutline,
  ellipsisHorizontal,
  homeOutline,
  logOutOutline,
  megaphoneOutline,
  personCircleOutline,
  ribbonOutline,
  schoolOutline,
  timeOutline,
  walletOutline,
} from 'ionicons/icons';

/** Only the icons the app uses, so the bundle stays small. */
export function registerIcons(): void {
  addIcons({
    alertCircleOutline,
    calendarOutline,
    checkmarkCircle,
    chevronBack,
    chevronForward,
    documentTextOutline,
    ellipsisHorizontal,
    homeOutline,
    logOutOutline,
    megaphoneOutline,
    personCircleOutline,
    ribbonOutline,
    schoolOutline,
    timeOutline,
    walletOutline,
  });
}
