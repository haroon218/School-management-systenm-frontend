import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  bookOutline,
  calendarOutline,
  checkmarkCircle,
  chevronBack,
  chevronForward,
  documentTextOutline,
  ellipsisHorizontal,
  homeOutline,
  linkOutline,
  logOutOutline,
  megaphoneOutline,
  personCircleOutline,
  readerOutline,
  ribbonOutline,
  schoolOutline,
  timeOutline,
  walletOutline,
} from 'ionicons/icons';

/** Only the icons the app uses, so the bundle stays small. */
export function registerIcons(): void {
  addIcons({
    alertCircleOutline,
    bookOutline,
    calendarOutline,
    checkmarkCircle,
    chevronBack,
    chevronForward,
    documentTextOutline,
    ellipsisHorizontal,
    homeOutline,
    linkOutline,
    logOutOutline,
    megaphoneOutline,
    personCircleOutline,
    readerOutline,
    ribbonOutline,
    schoolOutline,
    timeOutline,
    walletOutline,
  });
}
