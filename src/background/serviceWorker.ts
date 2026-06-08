import { setupScheduledCleanupListeners } from '../chrome/alarms';
import {
  setupExtensionActionClick,
  setupExtensionActionPopup
} from '../chrome/actionCleanup';

setupScheduledCleanupListeners();
setupExtensionActionClick();
setupExtensionActionPopup();
