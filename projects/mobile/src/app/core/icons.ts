import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  chevronForward,
  ellipsisHorizontal,
  homeOutline,
  logOutOutline,
  megaphoneOutline,
  personCircleOutline,
  schoolOutline,
  checkmarkCircle,
} from 'ionicons/icons';

/** Only the icons the app uses, so the bundle stays small. */
export function registerIcons(): void {
  addIcons({
    alertCircleOutline,
    chevronForward,
    ellipsisHorizontal,
    homeOutline,
    logOutOutline,
    megaphoneOutline,
    personCircleOutline,
    schoolOutline,
    checkmarkCircle,
  });
}
